import fs from 'fs';
import path from 'path';
import {
  INITIAL_ALBUMS,
  INITIAL_EVENTS,
  INITIAL_FORMS,
  INITIAL_MEDIA,
  INITIAL_NOTICES,
  INITIAL_RESULTS,
  INITIAL_SCHOOL_SETTINGS,
  INITIAL_STAFF,
  INITIAL_VIDEOS,
} from '../src/data/seedData';
import {
  AdminRole,
  AuditLogEntry,
  BoardResultRecord,
  ContactSubmission,
  MediaAsset,
  NoticeRecord,
  PhotoAlbum,
  SchoolEvent,
  SchoolFormRecord,
  SchoolSettings,
  StaffProfile,
  VideoRecord,
} from '../src/types/content';

export interface StoredAdminUser {
  id: string;
  email: string;
  displayName: string;
  role: AdminRole;
  passwordHash: string;
  passwordSalt: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LocalDatabaseSchema {
  settings: SchoolSettings;
  events: SchoolEvent[];
  albums: PhotoAlbum[];
  media: MediaAsset[];
  videos: VideoRecord[];
  staff: StaffProfile[];
  notices: NoticeRecord[];
  results: BoardResultRecord[];
  forms: SchoolFormRecord[];
  users: StoredAdminUser[];
  auditLogs: AuditLogEntry[];
  contactSubmissions: ContactSubmission[];
}

const DATA_DIR = path.resolve(process.cwd(), '.local-dev-data');
const DB_FILE = path.join(DATA_DIR, 'school-db.json');

function createInitialDb(): LocalDatabaseSchema {
  return {
    settings: structuredClone(INITIAL_SCHOOL_SETTINGS),
    events: structuredClone(INITIAL_EVENTS),
    albums: structuredClone(INITIAL_ALBUMS),
    media: structuredClone(INITIAL_MEDIA),
    videos: structuredClone(INITIAL_VIDEOS),
    staff: structuredClone(INITIAL_STAFF),
    notices: structuredClone(INITIAL_NOTICES),
    results: structuredClone(INITIAL_RESULTS),
    forms: structuredClone(INITIAL_FORMS),
    users: [],
    auditLogs: [],
    contactSubmissions: [],
  };
}

class LocalSchoolStore {
  private data: LocalDatabaseSchema;

  constructor() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(DB_FILE)) {
      try {
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<LocalDatabaseSchema>;
        const seed = createInitialDb();
        const mergedSettings: SchoolSettings = {
          ...seed.settings,
          ...(parsed.settings ?? {}),
          themePaletteId: parsed.settings?.themePaletteId || seed.settings.themePaletteId,
          coordinates: {
            ...seed.settings.coordinates,
            ...(parsed.settings?.coordinates ?? {}),
          },
          announcementTicker: {
            ...seed.settings.announcementTicker,
            ...(parsed.settings?.announcementTicker ?? {}),
          },
          welcomePopup: {
            ...seed.settings.welcomePopup,
            ...(parsed.settings?.welcomePopup ?? {}),
          },
        };
        this.data = {
          settings: mergedSettings,
          events: Array.isArray(parsed.events) ? parsed.events : seed.events,
          albums: Array.isArray(parsed.albums) ? parsed.albums : seed.albums,
          media: Array.isArray(parsed.media) ? parsed.media : seed.media,
          videos: Array.isArray(parsed.videos) ? parsed.videos : seed.videos,
          staff: Array.isArray(parsed.staff) ? parsed.staff : seed.staff,
          notices: Array.isArray(parsed.notices) ? parsed.notices : seed.notices,
          results: Array.isArray(parsed.results) ? parsed.results : seed.results,
          forms: Array.isArray(parsed.forms) ? parsed.forms : seed.forms,
          users: Array.isArray(parsed.users) ? parsed.users : [],
          auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
          contactSubmissions: Array.isArray(parsed.contactSubmissions) ? parsed.contactSubmissions : [],
        };
      } catch {
        this.data = createInitialDb();
        this.persist();
      }
    } else {
      this.data = createInitialDb();
      this.persist();
    }
  }

  get db(): LocalDatabaseSchema {
    return this.data;
  }

  persist(): void {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmp, DB_FILE);
  }

  appendAudit(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): AuditLogEntry {
    const record: AuditLogEntry = {
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    this.data.auditLogs.unshift(record);
    if (this.data.auditLogs.length > 300) {
      this.data.auditLogs = this.data.auditLogs.slice(0, 300);
    }
    this.persist();
    return record;
  }
}

export const schoolStore = new LocalSchoolStore();
export const LOCAL_UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
