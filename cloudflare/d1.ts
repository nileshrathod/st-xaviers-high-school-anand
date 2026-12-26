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
  AuditLogEntry,
  BilingualText,
  BoardGrade,
  BoardResultRecord,
  BoardStream,
  ContactSubmission,
  EventCategory,
  FormCategory,
  MediaAsset,
  NoticeCategory,
  NoticeRecord,
  PhotoAlbum,
  PublicationStatus,
  PublicSitePayload,
  SchoolDayStatus,
  SchoolEvent,
  SchoolFormRecord,
  SchoolSettings,
  StaffProfile,
  VerificationStatus,
  VideoRecord,
} from '../src/types/content';
import { D1Database, D1PreparedStatement } from './types';

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function mergeSettingsWithDefaults(parsed: Partial<SchoolSettings> | null | undefined): SchoolSettings {
  const seed = INITIAL_SCHOOL_SETTINGS;
  if (!parsed) return seed;
  return {
    ...seed,
    ...parsed,
    themePaletteId: parsed.themePaletteId || seed.themePaletteId,
    coordinates: {
      ...seed.coordinates,
      ...(parsed.coordinates ?? {}),
    },
    contact: {
      ...seed.contact,
      ...(parsed.contact ?? {}),
    },
    socialLinks: {
      ...seed.socialLinks,
      ...(parsed.socialLinks ?? {}),
    },
    identity: {
      ...seed.identity,
      ...(parsed.identity ?? {}),
    },
    about: {
      ...seed.about,
      ...(parsed.about ?? {}),
    },
    announcementTicker: {
      ...seed.announcementTicker,
      ...(parsed.announcementTicker ?? {}),
    },
    welcomePopup: {
      ...seed.welcomePopup,
      ...(parsed.welcomePopup ?? {}),
    },
  };
}

export function mapEventRow(row: Record<string, unknown>): SchoolEvent {
  return {
    id: String(row.id),
    slug: String(row.slug),
    title: { en: String(row.title_en || ''), gu: String(row.title_gu || '') },
    description: { en: String(row.description_en || ''), gu: String(row.description_gu || '') },
    category: row.category as EventCategory,
    eventDate: String(row.event_date),
    endDate: row.end_date ? String(row.end_date) : null,
    schoolStatus: (row.school_status as SchoolDayStatus) || 'open',
    startTime: row.start_time ? String(row.start_time) : undefined,
    endTime: row.end_time ? String(row.end_time) : undefined,
    venue: { en: String(row.venue_en || ''), gu: String(row.venue_gu || '') },
    coverMediaId: row.cover_media_id ? String(row.cover_media_id) : null,
    albumId: row.album_id ? String(row.album_id) : null,
    videoIds: safeJsonParse<string[]>(row.video_ids_json, []),
    attachmentLabel: safeJsonParse<BilingualText | null>(row.attachment_label_json, null),
    attachmentUrl: row.attachment_url ? String(row.attachment_url) : null,
    status: row.status as PublicationStatus,
    verificationStatus: (row.verification_status as VerificationStatus) || 'pending_school_confirmation',
    isSampleData: Number(row.is_sample_data) === 1,
    publishedAt: row.published_at ? String(row.published_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapAlbumRow(row: Record<string, unknown>): PhotoAlbum {
  return {
    id: String(row.id),
    slug: String(row.slug),
    title: { en: String(row.title_en || ''), gu: String(row.title_gu || '') },
    description: { en: String(row.description_en || ''), gu: String(row.description_gu || '') },
    academicYear: String(row.academic_year),
    calendarYear: Number(row.calendar_year),
    category: row.category as EventCategory,
    schoolSection: safeJsonParse<BilingualText | null>(row.school_section_json, null),
    eventId: row.event_id ? String(row.event_id) : null,
    relatedVideoIds: safeJsonParse<string[]>(row.related_video_ids_json, []),
    coverMediaId: row.cover_media_id ? String(row.cover_media_id) : null,
    allowOriginalDownload: Number(row.allow_original_download) === 1,
    status: row.status as PublicationStatus,
    isSampleData: Number(row.is_sample_data) === 1,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapMediaRow(row: Record<string, unknown>): MediaAsset {
  const driver = row.storage_driver as MediaAsset['storageDriver'];
  const id = String(row.id);
  const rawPublicUrl = row.public_url ? String(row.public_url) : null;
  return {
    id,
    albumId: row.album_id ? String(row.album_id) : null,
    eventId: row.event_id ? String(row.event_id) : null,
    staffId: row.staff_id ? String(row.staff_id) : null,
    originalKey: String(row.original_key || ''),
    optimizedKey: String(row.optimized_key || ''),
    storageDriver: driver,
    publicUrl: driver === 'r2' || driver === 'local' ? `/api/media/${id}` : rawPublicUrl,
    mimeType: String(row.mime_type || 'image/jpeg'),
    width: Number(row.width || 0),
    height: Number(row.height || 0),
    sizeBytes: Number(row.size_bytes || 0),
    altText: { en: String(row.alt_text_en || ''), gu: String(row.alt_text_gu || '') },
    caption: { en: String(row.caption_en || ''), gu: String(row.caption_gu || '') },
    sourceAttribution: String(row.source_attribution || ''),
    exifStripped: Number(row.exif_stripped) === 1,
    containsIdentifiableMinors: Number(row.contains_identifiable_minors) === 1,
    minorConsentVerified: Number(row.minor_consent_verified) === 1,
    approvalStatus: row.approval_status as MediaAsset['approvalStatus'],
    status: row.status as PublicationStatus,
    uploadedBy: row.uploaded_by ? String(row.uploaded_by) : undefined,
    approvedBy: row.approved_by ? String(row.approved_by) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapVideoRow(row: Record<string, unknown>): VideoRecord {
  return {
    id: String(row.id),
    youtubeUrl: String(row.youtube_url),
    youtubeId: String(row.youtube_id || ''),
    videoType: row.video_type as VideoRecord['videoType'],
    title: { en: String(row.title_en || ''), gu: String(row.title_gu || '') },
    description: { en: String(row.description_en || ''), gu: String(row.description_gu || '') },
    eventId: row.event_id ? String(row.event_id) : null,
    albumId: row.album_id ? String(row.album_id) : null,
    publishedDate: row.published_date ? String(row.published_date) : null,
    channelName: String(row.channel_name || ''),
    channelUrl: String(row.channel_url || ''),
    embedAllowed: Number(row.embed_allowed) === 1,
    embedStatusNote: safeJsonParse<BilingualText | null>(row.embed_status_note_json, null),
    status: row.status as PublicationStatus,
    verificationStatus: (row.verification_status as VerificationStatus) || 'pending_school_confirmation',
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapStaffRow(row: Record<string, unknown>): StaffProfile {
  return {
    id: String(row.id),
    slug: String(row.slug),
    fullName: { en: String(row.full_name_en || ''), gu: String(row.full_name_gu || '') },
    designation: { en: String(row.designation_en || ''), gu: String(row.designation_gu || '') },
    department: { en: String(row.department_en || ''), gu: String(row.department_gu || '') },
    subjectsTaught: safeJsonParse<BilingualText[]>(row.subjects_taught_json, []),
    qualifications: safeJsonParse<string[]>(row.qualifications_json, []),
    qualificationsVerified: Number(row.qualifications_verified) === 1,
    certifications: safeJsonParse<string[]>(row.certifications_json, []),
    areasOfExpertise: safeJsonParse<BilingualText[]>(row.areas_of_expertise_json, []),
    yearsOfExperience: row.years_of_experience !== null && row.years_of_experience !== undefined ? Number(row.years_of_experience) : null,
    biography: { en: String(row.biography_en || ''), gu: String(row.biography_gu || '') },
    achievements: safeJsonParse<BilingualText[]>(row.achievements_json, []),
    photoMediaId: row.photo_media_id ? String(row.photo_media_id) : null,
    publicContactEmail: row.public_contact_email ? String(row.public_contact_email) : null,
    contactApprovedForPublic: Number(row.contact_approved_for_public) === 1,
    employmentStatus: (row.employment_status as StaffProfile['employmentStatus']) || 'active',
    displayOrder: Number(row.display_order || 100),
    approvalStatus: row.approval_status as StaffProfile['approvalStatus'],
    status: row.status as PublicationStatus,
    isPlaceholderTemplate: Number(row.is_placeholder_template) === 1,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapNoticeRow(row: Record<string, unknown>): NoticeRecord {
  return {
    id: String(row.id),
    title: { en: String(row.title_en || ''), gu: String(row.title_gu || '') },
    description: { en: String(row.description_en || ''), gu: String(row.description_gu || '') },
    category: row.category as NoticeCategory,
    publishedDate: String(row.published_date),
    expiryDate: row.expiry_date ? String(row.expiry_date) : null,
    isPinned: Number(row.is_pinned) === 1,
    attachmentLabel: safeJsonParse<BilingualText | null>(row.attachment_label_json, null),
    attachmentUrl: row.attachment_url ? String(row.attachment_url) : null,
    approvalStatus: row.approval_status as NoticeRecord['approvalStatus'],
    status: row.status as PublicationStatus,
    verificationStatus: (row.verification_status as VerificationStatus) || 'pending_school_confirmation',
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapResultRow(row: Record<string, unknown>): BoardResultRecord {
  return {
    id: String(row.id),
    academicYear: String(row.academic_year),
    examYear: Number(row.exam_year),
    grade: row.grade as BoardGrade,
    stream: row.stream as BoardStream,
    boardName: String(row.board_name || 'GSEB'),
    medium: { en: String(row.medium_en || 'Gujarati Medium'), gu: String(row.medium_gu || 'ગુજરાતી માધ્યમ') },
    studentsAppeared: Number(row.students_appeared || 0),
    studentsPassed: Number(row.students_passed || 0),
    passPercentage: Number(row.pass_percentage || 0),
    distinctionCount: Number(row.distinction_count || 0),
    firstClassCount: Number(row.first_class_count || 0),
    schoolTopperNote: {
      en: String(row.school_topper_note_en || ''),
      gu: String(row.school_topper_note_gu || ''),
    },
    verificationStatus: (row.verification_status as VerificationStatus) || 'pending_school_confirmation',
    status: row.status as PublicationStatus,
    isSampleData: Number(row.is_sample_data) === 1,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapFormRow(row: Record<string, unknown>): SchoolFormRecord {
  const driver = row.storage_driver as SchoolFormRecord['storageDriver'];
  const id = String(row.id);
  const rawUrl = String(row.file_url || '');
  return {
    id,
    title: { en: String(row.title_en || ''), gu: String(row.title_gu || '') },
    description: { en: String(row.description_en || ''), gu: String(row.description_gu || '') },
    category: row.category as FormCategory,
    academicYear: String(row.academic_year),
    formCode: String(row.form_code),
    fileName: String(row.file_name),
    fileUrl: driver === 'r2' || driver === 'local' ? `/api/documents/${id}` : rawUrl,
    fileType: row.file_type as SchoolFormRecord['fileType'],
    fileSizeBytes: Number(row.file_size_bytes || 0),
    storageDriver: driver,
    storageKey: row.storage_key ? String(row.storage_key) : null,
    status: row.status as PublicationStatus,
    updatedDate: String(row.updated_date),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapAuditRow(row: Record<string, unknown>): AuditLogEntry {
  return {
    id: String(row.id),
    timestamp: String(row.timestamp),
    actorEmail: String(row.actor_email),
    actorRole: row.actor_role as AuditLogEntry['actorRole'],
    action: String(row.action),
    entityType: row.entity_type as AuditLogEntry['entityType'],
    entityId: String(row.entity_id),
    summary: String(row.summary),
  };
}

export function mapContactRow(row: Record<string, unknown>): ContactSubmission {
  return {
    id: String(row.id),
    senderName: String(row.sender_name),
    senderEmail: String(row.sender_email),
    senderPhone: row.sender_phone ? String(row.sender_phone) : undefined,
    subject: String(row.subject),
    message: String(row.message),
    status: row.status === 'reviewed' ? 'reviewed' : 'new',
    createdAt: String(row.created_at),
  };
}

export function isMissingTableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /no such table/i.test(msg);
}

const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS school_settings (
    id TEXT PRIMARY KEY,
    payload_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS admin_users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('super_admin', 'content_admin', 'editor')),
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    title_en TEXT NOT NULL,
    title_gu TEXT NOT NULL DEFAULT '',
    description_en TEXT NOT NULL DEFAULT '',
    description_gu TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL,
    event_date TEXT NOT NULL,
    end_date TEXT,
    school_status TEXT NOT NULL DEFAULT 'open' CHECK (school_status IN ('open', 'closed', 'half_day')),
    start_time TEXT,
    end_time TEXT,
    venue_en TEXT NOT NULL DEFAULT '',
    venue_gu TEXT NOT NULL DEFAULT '',
    cover_media_id TEXT,
    album_id TEXT,
    video_ids_json TEXT NOT NULL DEFAULT '[]',
    attachment_label_json TEXT,
    attachment_url TEXT,
    status TEXT NOT NULL CHECK (status IN ('draft', 'pending_approval', 'published', 'archived')),
    verification_status TEXT NOT NULL DEFAULT 'pending_school_confirmation',
    is_sample_data INTEGER NOT NULL DEFAULT 0,
    published_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_events_date_status ON events (event_date DESC, status)`,
  `CREATE INDEX IF NOT EXISTS idx_events_category ON events (category)`,
  `CREATE TABLE IF NOT EXISTS albums (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    title_en TEXT NOT NULL,
    title_gu TEXT NOT NULL DEFAULT '',
    description_en TEXT NOT NULL DEFAULT '',
    description_gu TEXT NOT NULL DEFAULT '',
    academic_year TEXT NOT NULL,
    calendar_year INTEGER NOT NULL,
    category TEXT NOT NULL,
    school_section_json TEXT,
    event_id TEXT,
    related_video_ids_json TEXT NOT NULL DEFAULT '[]',
    cover_media_id TEXT,
    allow_original_download INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL CHECK (status IN ('draft', 'pending_approval', 'published', 'archived')),
    is_sample_data INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE SET NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_albums_year_status ON albums (calendar_year DESC, status)`,
  `CREATE TABLE IF NOT EXISTS media_assets (
    id TEXT PRIMARY KEY,
    album_id TEXT,
    event_id TEXT,
    staff_id TEXT,
    original_key TEXT NOT NULL,
    optimized_key TEXT NOT NULL,
    storage_driver TEXT NOT NULL CHECK (storage_driver IN ('placeholder', 'static', 'local', 'r2')),
    public_url TEXT,
    mime_type TEXT NOT NULL,
    width INTEGER NOT NULL DEFAULT 0,
    height INTEGER NOT NULL DEFAULT 0,
    size_bytes INTEGER NOT NULL DEFAULT 0,
    alt_text_en TEXT NOT NULL DEFAULT '',
    alt_text_gu TEXT NOT NULL DEFAULT '',
    caption_en TEXT NOT NULL DEFAULT '',
    caption_gu TEXT NOT NULL DEFAULT '',
    source_attribution TEXT NOT NULL DEFAULT '',
    exif_stripped INTEGER NOT NULL DEFAULT 0,
    contains_identifiable_minors INTEGER NOT NULL DEFAULT 0,
    minor_consent_verified INTEGER NOT NULL DEFAULT 0,
    approval_status TEXT NOT NULL CHECK (approval_status IN ('pending', 'approved', 'rejected')),
    status TEXT NOT NULL CHECK (status IN ('draft', 'pending_approval', 'published', 'archived')),
    uploaded_by TEXT,
    approved_by TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (album_id) REFERENCES albums(id) ON DELETE SET NULL,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE SET NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_media_album_status ON media_assets (album_id, approval_status, status)`,
  `CREATE TABLE IF NOT EXISTS videos (
    id TEXT PRIMARY KEY,
    youtube_url TEXT NOT NULL,
    youtube_id TEXT NOT NULL DEFAULT '',
    video_type TEXT NOT NULL CHECK (video_type IN ('video', 'shorts', 'playlist')),
    title_en TEXT NOT NULL,
    title_gu TEXT NOT NULL DEFAULT '',
    description_en TEXT NOT NULL DEFAULT '',
    description_gu TEXT NOT NULL DEFAULT '',
    event_id TEXT,
    album_id TEXT,
    published_date TEXT,
    channel_name TEXT NOT NULL DEFAULT '',
    channel_url TEXT NOT NULL DEFAULT '',
    embed_allowed INTEGER NOT NULL DEFAULT 1,
    embed_status_note_json TEXT,
    status TEXT NOT NULL CHECK (status IN ('draft', 'pending_approval', 'published', 'archived')),
    verification_status TEXT NOT NULL DEFAULT 'pending_school_confirmation',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE SET NULL,
    FOREIGN KEY (album_id) REFERENCES albums(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS staff_profiles (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    full_name_en TEXT NOT NULL,
    full_name_gu TEXT NOT NULL DEFAULT '',
    designation_en TEXT NOT NULL,
    designation_gu TEXT NOT NULL DEFAULT '',
    department_en TEXT NOT NULL,
    department_gu TEXT NOT NULL DEFAULT '',
    subjects_taught_json TEXT NOT NULL DEFAULT '[]',
    qualifications_json TEXT NOT NULL DEFAULT '[]',
    qualifications_verified INTEGER NOT NULL DEFAULT 0,
    certifications_json TEXT NOT NULL DEFAULT '[]',
    areas_of_expertise_json TEXT NOT NULL DEFAULT '[]',
    years_of_experience INTEGER,
    biography_en TEXT NOT NULL DEFAULT '',
    biography_gu TEXT NOT NULL DEFAULT '',
    achievements_json TEXT NOT NULL DEFAULT '[]',
    photo_media_id TEXT,
    public_contact_email TEXT,
    contact_approved_for_public INTEGER NOT NULL DEFAULT 0,
    employment_status TEXT NOT NULL CHECK (employment_status IN ('active', 'retired', 'visiting')),
    display_order INTEGER NOT NULL DEFAULT 100,
    approval_status TEXT NOT NULL CHECK (approval_status IN ('pending', 'approved', 'rejected')),
    status TEXT NOT NULL CHECK (status IN ('draft', 'pending_approval', 'published', 'archived')),
    is_placeholder_template INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS notices (
    id TEXT PRIMARY KEY,
    title_en TEXT NOT NULL,
    title_gu TEXT NOT NULL DEFAULT '',
    description_en TEXT NOT NULL DEFAULT '',
    description_gu TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL,
    published_date TEXT NOT NULL,
    expiry_date TEXT,
    is_pinned INTEGER NOT NULL DEFAULT 0,
    attachment_label_json TEXT,
    attachment_url TEXT,
    approval_status TEXT NOT NULL CHECK (approval_status IN ('pending', 'approved', 'rejected')),
    status TEXT NOT NULL CHECK (status IN ('draft', 'pending_approval', 'published', 'archived')),
    verification_status TEXT NOT NULL DEFAULT 'pending_school_confirmation',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_notices_pinned_date ON notices (is_pinned DESC, published_date DESC)`,
  `CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    timestamp TEXT NOT NULL,
    actor_email TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    summary TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON audit_logs (timestamp DESC)`,
  `CREATE TABLE IF NOT EXISTS contact_submissions (
    id TEXT PRIMARY KEY,
    sender_name TEXT NOT NULL,
    sender_email TEXT NOT NULL,
    sender_phone TEXT,
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewed')),
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS board_results (
    id TEXT PRIMARY KEY,
    academic_year TEXT NOT NULL,
    exam_year INTEGER NOT NULL,
    grade TEXT NOT NULL CHECK (grade IN ('grade_10', 'grade_12')),
    stream TEXT NOT NULL CHECK (stream IN ('general', 'science', 'commerce', 'arts')),
    board_name TEXT NOT NULL DEFAULT 'GSEB',
    medium_en TEXT NOT NULL DEFAULT 'Gujarati Medium',
    medium_gu TEXT NOT NULL DEFAULT 'ગુજરાતી માધ્યમ',
    students_appeared INTEGER NOT NULL DEFAULT 0,
    students_passed INTEGER NOT NULL DEFAULT 0,
    pass_percentage REAL NOT NULL DEFAULT 0,
    distinction_count INTEGER NOT NULL DEFAULT 0,
    first_class_count INTEGER NOT NULL DEFAULT 0,
    school_topper_note_en TEXT NOT NULL DEFAULT '',
    school_topper_note_gu TEXT NOT NULL DEFAULT '',
    verification_status TEXT NOT NULL DEFAULT 'pending_school_confirmation',
    status TEXT NOT NULL CHECK (status IN ('draft', 'pending_approval', 'published', 'archived')),
    is_sample_data INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_board_results_year_grade ON board_results (academic_year DESC, grade, status)`,
  `CREATE TABLE IF NOT EXISTS school_forms (
    id TEXT PRIMARY KEY,
    title_en TEXT NOT NULL,
    title_gu TEXT NOT NULL DEFAULT '',
    description_en TEXT NOT NULL DEFAULT '',
    description_gu TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL,
    academic_year TEXT NOT NULL,
    form_code TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_url TEXT NOT NULL,
    file_type TEXT NOT NULL CHECK (file_type IN ('pdf', 'word', 'other')),
    file_size_bytes INTEGER NOT NULL DEFAULT 0,
    storage_driver TEXT NOT NULL CHECK (storage_driver IN ('static', 'local', 'external', 'r2')),
    storage_key TEXT,
    status TEXT NOT NULL CHECK (status IN ('draft', 'pending_approval', 'published', 'archived')),
    updated_date TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_school_forms_category_year ON school_forms (category, academic_year DESC, status)`,
  `CREATE INDEX IF NOT EXISTS idx_videos_status_date ON videos (status, published_date DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_staff_status_order ON staff_profiles (status, approval_status, display_order ASC)`,
  `CREATE INDEX IF NOT EXISTS idx_contact_status_created ON contact_submissions (status, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_admin_users_active ON admin_users (email, is_active)`,
];

const initializedDbs = new WeakSet<D1Database>();

/**
 * Non-destructively ensures all required tables and indexes exist in D1
 * (mirroring migrations/0001_initial_schema.sql and 0002_production_indexes.sql).
 * Never drops tables or modifies existing rows; cached per D1 handle per Worker isolate.
 */
export async function ensureD1Schema(db: D1Database): Promise<void> {
  if (initializedDbs.has(db)) {
    return;
  }
  const statements = SCHEMA_STATEMENTS.map((sql) => db.prepare(sql));
  await db.batch(statements);
  initializedDbs.add(db);
}

/**
 * Idempotently populates an empty, already-migrated D1 database ONCE using the existing
 * verified/transparent records from `src/data/seedData.ts` (never overwriting existing data).
 * Uses `INSERT OR IGNORE` in foreign-key order (events -> albums -> media/videos).
 */
export async function ensureD1Seeded(db: D1Database): Promise<void> {
  await ensureD1Schema(db);
  const existing = await db
    .prepare(`SELECT id FROM school_settings WHERE id = ? LIMIT 1`)
    .bind(INITIAL_SCHOOL_SETTINGS.id)
    .first<{ id: string }>();

  if (existing) {
    return;
  }

  const statements: D1PreparedStatement[] = [];

  // 1. Settings
  statements.push(
    db
      .prepare(`INSERT OR IGNORE INTO school_settings (id, payload_json, updated_at) VALUES (?, ?, ?)`)
      .bind(
        INITIAL_SCHOOL_SETTINGS.id,
        JSON.stringify(INITIAL_SCHOOL_SETTINGS),
        INITIAL_SCHOOL_SETTINGS.updatedAt,
      ),
  );

  // 2. Events (must precede albums/media/videos for foreign keys)
  for (const e of INITIAL_EVENTS) {
    statements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO events (
            id, slug, title_en, title_gu, description_en, description_gu, category,
            event_date, end_date, school_status, start_time, end_time, venue_en, venue_gu,
            cover_media_id, album_id, video_ids_json, attachment_label_json, attachment_url,
            status, verification_status, is_sample_data, published_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          e.id,
          e.slug,
          e.title.en,
          e.title.gu,
          e.description.en,
          e.description.gu,
          e.category,
          e.eventDate,
          e.endDate ?? null,
          e.schoolStatus ?? 'open',
          e.startTime ?? null,
          e.endTime ?? null,
          e.venue.en,
          e.venue.gu,
          e.coverMediaId ?? null,
          e.albumId ?? null,
          JSON.stringify(e.videoIds || []),
          e.attachmentLabel ? JSON.stringify(e.attachmentLabel) : null,
          e.attachmentUrl ?? null,
          e.status,
          e.verificationStatus,
          e.isSampleData ? 1 : 0,
          e.publishedAt ?? null,
          e.createdAt,
          e.updatedAt,
        ),
    );
  }

  // 3. Albums
  for (const a of INITIAL_ALBUMS) {
    statements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO albums (
            id, slug, title_en, title_gu, description_en, description_gu, academic_year,
            calendar_year, category, school_section_json, event_id, related_video_ids_json,
            cover_media_id, allow_original_download, status, is_sample_data, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          a.id,
          a.slug,
          a.title.en,
          a.title.gu,
          a.description.en,
          a.description.gu,
          a.academicYear,
          a.calendarYear,
          a.category,
          a.schoolSection ? JSON.stringify(a.schoolSection) : null,
          a.eventId ?? null,
          JSON.stringify(a.relatedVideoIds || []),
          a.coverMediaId ?? null,
          a.allowOriginalDownload ? 1 : 0,
          a.status,
          a.isSampleData ? 1 : 0,
          a.createdAt,
          a.updatedAt,
        ),
    );
  }

  // 4. Media assets
  for (const m of INITIAL_MEDIA) {
    statements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO media_assets (
            id, album_id, event_id, staff_id, original_key, optimized_key, storage_driver,
            public_url, mime_type, width, height, size_bytes, alt_text_en, alt_text_gu,
            caption_en, caption_gu, source_attribution, exif_stripped,
            contains_identifiable_minors, minor_consent_verified, approval_status, status,
            uploaded_by, approved_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          m.id,
          m.albumId ?? null,
          m.eventId ?? null,
          m.staffId ?? null,
          m.originalKey,
          m.optimizedKey,
          m.storageDriver,
          m.publicUrl ?? null,
          m.mimeType,
          m.width,
          m.height,
          m.sizeBytes,
          m.altText.en,
          m.altText.gu,
          m.caption.en,
          m.caption.gu,
          m.sourceAttribution,
          m.exifStripped ? 1 : 0,
          m.containsIdentifiableMinors ? 1 : 0,
          m.minorConsentVerified ? 1 : 0,
          m.approvalStatus,
          m.status,
          m.uploadedBy ?? null,
          m.approvedBy ?? null,
          m.createdAt,
          m.updatedAt,
        ),
    );
  }

  // 5. Videos
  for (const v of INITIAL_VIDEOS) {
    statements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO videos (
            id, youtube_url, youtube_id, video_type, title_en, title_gu, description_en,
            description_gu, event_id, album_id, published_date, channel_name, channel_url,
            embed_allowed, embed_status_note_json, status, verification_status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          v.id,
          v.youtubeUrl,
          v.youtubeId,
          v.videoType,
          v.title.en,
          v.title.gu,
          v.description.en,
          v.description.gu,
          v.eventId ?? null,
          v.albumId ?? null,
          v.publishedDate ?? null,
          v.channelName,
          v.channelUrl,
          v.embedAllowed ? 1 : 0,
          v.embedStatusNote ? JSON.stringify(v.embedStatusNote) : null,
          v.status,
          v.verificationStatus,
          v.createdAt,
          v.updatedAt,
        ),
    );
  }

  // 6. Staff profiles
  for (const s of INITIAL_STAFF) {
    statements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO staff_profiles (
            id, slug, full_name_en, full_name_gu, designation_en, designation_gu,
            department_en, department_gu, subjects_taught_json, qualifications_json,
            qualifications_verified, certifications_json, areas_of_expertise_json,
            years_of_experience, biography_en, biography_gu, achievements_json,
            photo_media_id, public_contact_email, contact_approved_for_public,
            employment_status, display_order, approval_status, status,
            is_placeholder_template, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          s.id,
          s.slug,
          s.fullName.en,
          s.fullName.gu,
          s.designation.en,
          s.designation.gu,
          s.department.en,
          s.department.gu,
          JSON.stringify(s.subjectsTaught || []),
          JSON.stringify(s.qualifications || []),
          s.qualificationsVerified ? 1 : 0,
          JSON.stringify(s.certifications || []),
          JSON.stringify(s.areasOfExpertise || []),
          s.yearsOfExperience ?? null,
          s.biography.en,
          s.biography.gu,
          JSON.stringify(s.achievements || []),
          s.photoMediaId ?? null,
          s.publicContactEmail ?? null,
          s.contactApprovedForPublic ? 1 : 0,
          s.employmentStatus,
          s.displayOrder,
          s.approvalStatus,
          s.status,
          s.isPlaceholderTemplate ? 1 : 0,
          s.createdAt,
          s.updatedAt,
        ),
    );
  }

  // 7. Notices
  for (const n of INITIAL_NOTICES) {
    statements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO notices (
            id, title_en, title_gu, description_en, description_gu, category,
            published_date, expiry_date, is_pinned, attachment_label_json, attachment_url,
            approval_status, status, verification_status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          n.id,
          n.title.en,
          n.title.gu,
          n.description.en,
          n.description.gu,
          n.category,
          n.publishedDate,
          n.expiryDate ?? null,
          n.isPinned ? 1 : 0,
          n.attachmentLabel ? JSON.stringify(n.attachmentLabel) : null,
          n.attachmentUrl ?? null,
          n.approvalStatus,
          n.status,
          n.verificationStatus,
          n.createdAt,
          n.updatedAt,
        ),
    );
  }

  // 8. Board results
  for (const r of INITIAL_RESULTS) {
    statements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO board_results (
            id, academic_year, exam_year, grade, stream, board_name, medium_en, medium_gu,
            students_appeared, students_passed, pass_percentage, distinction_count,
            first_class_count, school_topper_note_en, school_topper_note_gu,
            verification_status, status, is_sample_data, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          r.id,
          r.academicYear,
          r.examYear,
          r.grade,
          r.stream,
          r.boardName,
          r.medium.en,
          r.medium.gu,
          r.studentsAppeared,
          r.studentsPassed,
          r.passPercentage,
          r.distinctionCount,
          r.firstClassCount,
          r.schoolTopperNote.en,
          r.schoolTopperNote.gu,
          r.verificationStatus,
          r.status,
          r.isSampleData ? 1 : 0,
          r.createdAt,
          r.updatedAt,
        ),
    );
  }

  // 9. School forms
  for (const f of INITIAL_FORMS) {
    statements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO school_forms (
            id, title_en, title_gu, description_en, description_gu, category,
            academic_year, form_code, file_name, file_url, file_type, file_size_bytes,
            storage_driver, storage_key, status, updated_date, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          f.id,
          f.title.en,
          f.title.gu,
          f.description.en,
          f.description.gu,
          f.category,
          f.academicYear,
          f.formCode,
          f.fileName,
          f.fileUrl,
          f.fileType,
          f.fileSizeBytes,
          f.storageDriver,
          f.storageKey ?? null,
          f.status,
          f.updatedDate,
          f.createdAt,
          f.updatedAt,
        ),
    );
  }

  // Execute in safe chunks of 40 statements for D1 batch limits
  const chunkSize = 40;
  for (let i = 0; i < statements.length; i += chunkSize) {
    await db.batch(statements.slice(i, i + chunkSize));
  }
}

export async function getSchoolSettings(db: D1Database): Promise<SchoolSettings> {
  const row = await db
    .prepare(`SELECT payload_json FROM school_settings WHERE id = ? LIMIT 1`)
    .bind(INITIAL_SCHOOL_SETTINGS.id)
    .first<{ payload_json: string }>();
  if (!row) return INITIAL_SCHOOL_SETTINGS;
  return mergeSettingsWithDefaults(safeJsonParse<Partial<SchoolSettings>>(row.payload_json, {}));
}

export async function getPublicSitePayload(db: D1Database): Promise<PublicSitePayload> {
  const today = new Date().toISOString().slice(0, 10);

  const [
    settings,
    eventsRes,
    albumsRes,
    mediaRes,
    videosRes,
    staffRes,
    noticesRes,
    resultsRes,
    formsRes,
  ] = await Promise.all([
    getSchoolSettings(db),
    db
      .prepare(`SELECT * FROM events WHERE status = 'published' ORDER BY event_date DESC, created_at DESC`)
      .all(),
    db
      .prepare(`SELECT * FROM albums WHERE status = 'published' ORDER BY calendar_year DESC, created_at DESC`)
      .all(),
    db
      .prepare(
        `SELECT * FROM media_assets WHERE status = 'published' AND approval_status = 'approved' ORDER BY created_at DESC`,
      )
      .all(),
    db
      .prepare(
        `SELECT * FROM videos WHERE status = 'published' ORDER BY COALESCE(published_date, created_at) DESC`,
      )
      .all(),
    db
      .prepare(
        `SELECT * FROM staff_profiles WHERE status = 'published' AND approval_status = 'approved' ORDER BY display_order ASC, created_at ASC`,
      )
      .all(),
    db
      .prepare(
        `SELECT * FROM notices
         WHERE status = 'published' AND approval_status = 'approved'
           AND (expiry_date IS NULL OR expiry_date = '' OR expiry_date >= ?)
         ORDER BY is_pinned DESC, published_date DESC`,
      )
      .bind(today)
      .all(),
    db
      .prepare(
        `SELECT * FROM board_results WHERE status = 'published' ORDER BY academic_year DESC, grade ASC`,
      )
      .all(),
    db
      .prepare(
        `SELECT * FROM school_forms WHERE status = 'published' ORDER BY updated_date DESC, created_at DESC`,
      )
      .all(),
  ]);

  return {
    settings,
    events: eventsRes.results.map(mapEventRow),
    albums: albumsRes.results.map(mapAlbumRow),
    media: mediaRes.results.map(mapMediaRow),
    videos: videosRes.results.map(mapVideoRow),
    staff: staffRes.results.map(mapStaffRow).map((s) => ({
      ...s,
      qualifications: s.qualificationsVerified ? s.qualifications : [],
      publicContactEmail: s.contactApprovedForPublic ? s.publicContactEmail : null,
    })),
    notices: noticesRes.results.map(mapNoticeRow),
    results: resultsRes.results.map(mapResultRow),
    forms: formsRes.results.map(mapFormRow),
  };
}

export async function appendAuditLog(
  db: D1Database,
  entry: Omit<AuditLogEntry, 'id' | 'timestamp'>,
): Promise<void> {
  const id = `audit-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
  const timestamp = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO audit_logs (id, timestamp, actor_email, actor_role, action, entity_type, entity_id, summary)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      timestamp,
      entry.actorEmail,
      entry.actorRole,
      entry.action,
      entry.entityType,
      entry.entityId,
      entry.summary,
    )
    .run();
}
