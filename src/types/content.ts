export type Language = 'en' | 'gu';
export type ThemeMode = 'light' | 'dark';
export type ThemePreference = 'system' | 'light' | 'dark';

export type ThemePaletteId =
  | 'xavier-navy'
  | 'heritage-maroon'
  | 'emerald-crest'
  | 'saffron-sandstone'
  | 'sapphire-sky'
  | 'teal-botanical'
  | 'plum-academic'
  | 'charcoal-slate'
  | 'olive-courtyard'
  | 'burgundy-rose'
  | 'ocean-indigo'
  | 'warm-espresso';

export type SchoolDayStatus = 'open' | 'closed' | 'half_day';

export interface BilingualText {
  en: string;
  gu: string;
}

export type PublicationStatus = 'draft' | 'pending_approval' | 'published' | 'archived';
export type VerificationStatus = 'verified' | 'directory_reported' | 'pending_school_confirmation';
export type AdminRole = 'super_admin' | 'content_admin' | 'editor';

export type EventCategory =
  | 'annual_day'
  | 'sports_day'
  | 'cultural'
  | 'festivals'
  | 'science_exhibition'
  | 'book_fair'
  | 'seminar'
  | 'competition'
  | 'school_trip'
  | 'alumni'
  | 'community'
  | 'holiday'
  | 'vacation'
  | 'other';

export type NoticeCategory =
  | 'announcement'
  | 'holiday'
  | 'examination'
  | 'event'
  | 'parent_communication'
  | 'circular'
  | 'deadline';

export interface SchoolSettings {
  id: string;
  name: BilingualText;
  shortName: BilingualText;
  tagline: BilingualText;
  themePaletteId: ThemePaletteId;
  udiseCode: string;
  establishedYear: string;
  establishedNote: BilingualText;
  medium: BilingualText;
  gradesOffered: BilingualText;
  managementType: BilingualText;
  address: BilingualText;
  coordinates: {
    lat: number;
    lng: number;
    googleMapsUrl: string;
  };
  contact: {
    phone: string | null;
    email: string | null;
    officeHours: BilingualText | null;
    phoneStatus: VerificationStatus;
    emailStatus: VerificationStatus;
    officeHoursStatus: VerificationStatus;
  };
  socialLinks: {
    youtubePrimary: string;
    youtubeCommunity: string;
    adjacentChurchReference: string;
  };
  identity: {
    isOfficialLogoVerified: boolean;
    logoDraftNotice: BilingualText;
    officialEndorsementStatus: 'draft_volunteer_portal' | 'officially_endorsed';
    endorsementNotice: BilingualText;
  };
  about: {
    introduction: BilingualText;
    history: BilingualText;
    mission: BilingualText;
    vision: BilingualText;
    values: BilingualText;
    campusFacilities: BilingualText;
    academics: BilingualText;
    coCurricular: BilingualText;
    sportsCultural: BilingualText;
    community: BilingualText;
    leadershipMessageApproved: boolean;
    leadershipMessage: BilingualText;
    leadershipAuthor: BilingualText;
  };
  announcementTicker: AnnouncementTickerConfig;
  welcomePopup: WelcomePopupConfig;
  updatedAt: string;
}

export interface AnnouncementTickerConfig {
  enabled: boolean;
  label: BilingualText;
  message: BilingualText;
  backgroundColor: string; // hex e.g. "#1d3a5f"
  textColor: string; // hex e.g. "#ffffff"
  fontSizePx: number; // 12 - 24
  speedSeconds: number; // 12 - 60
  linkUrl: string | null;
}

export interface WelcomePopupConfig {
  enabled: boolean;
  contentType: 'image' | 'document';
  title: BilingualText;
  description: BilingualText;
  imageUrl: string | null;
  documentUrl: string | null;
  documentLabel: BilingualText;
  documentType: 'pdf' | 'word' | 'other';
  ctaLabel: BilingualText;
  ctaUrl: string | null;
}

export type FormCategory =
  | 'scholarship'
  | 'admission'
  | 'competition'
  | 'certificate'
  | 'examination'
  | 'sports'
  | 'alumni'
  | 'general';

export interface SchoolFormRecord {
  id: string;
  title: BilingualText;
  description: BilingualText;
  category: FormCategory;
  academicYear: string; // e.g. "2026-27", "2025-26"
  formCode: string; // e.g. "SXHS-SCH-2026"
  fileName: string;
  fileUrl: string;
  fileType: 'pdf' | 'word' | 'other';
  fileSizeBytes: number;
  storageDriver: 'static' | 'local' | 'external' | 'r2';
  storageKey?: string | null;
  status: PublicationStatus;
  updatedDate: string; // YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
}

export interface SchoolEvent {
  id: string;
  slug: string;
  title: BilingualText;
  description: BilingualText;
  category: EventCategory;
  eventDate: string; // YYYY-MM-DD (start date)
  endDate?: string | null; // YYYY-MM-DD (optional end date for multi-day vacations/holidays)
  schoolStatus?: SchoolDayStatus; // open | closed | half_day
  startTime?: string;
  endTime?: string;
  venue: BilingualText;
  coverMediaId?: string | null;
  albumId?: string | null;
  videoIds: string[];
  attachmentLabel?: BilingualText | null;
  attachmentUrl?: string | null;
  status: PublicationStatus;
  verificationStatus: VerificationStatus;
  isSampleData?: boolean;
  publishedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PhotoAlbum {
  id: string;
  slug: string;
  title: BilingualText;
  description: BilingualText;
  academicYear: string; // e.g. "2025-26"
  calendarYear: number;
  category: EventCategory;
  schoolSection?: BilingualText | null;
  eventId?: string | null;
  relatedVideoIds: string[];
  coverMediaId?: string | null;
  allowOriginalDownload: boolean;
  status: PublicationStatus;
  isSampleData?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MediaAsset {
  id: string;
  albumId?: string | null;
  eventId?: string | null;
  staffId?: string | null;
  originalKey: string; // R2 key e.g. school-media/events/2025/annual-day/orig-xxx.jpg
  optimizedKey: string; // R2 key e.g. school-media/events/2025/annual-day/opt-xxx.webp
  storageDriver: 'placeholder' | 'static' | 'local' | 'r2';
  publicUrl?: string | null;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
  altText: BilingualText;
  caption: BilingualText;
  sourceAttribution: string;
  exifStripped: boolean;
  containsIdentifiableMinors: boolean;
  minorConsentVerified: boolean;
  approvalStatus: 'pending' | 'approved' | 'rejected';
  status: PublicationStatus;
  uploadedBy?: string;
  approvedBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VideoRecord {
  id: string;
  youtubeUrl: string;
  youtubeId: string;
  videoType: 'video' | 'shorts' | 'playlist';
  title: BilingualText;
  description: BilingualText;
  eventId?: string | null;
  albumId?: string | null;
  publishedDate?: string | null;
  channelName: string;
  channelUrl: string;
  embedAllowed: boolean;
  embedStatusNote?: BilingualText | null;
  status: PublicationStatus;
  verificationStatus: VerificationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface StaffProfile {
  id: string;
  slug: string;
  fullName: BilingualText;
  designation: BilingualText;
  department: BilingualText;
  subjectsTaught: BilingualText[];
  qualifications: string[]; // ONLY populated when verified
  qualificationsVerified: boolean;
  certifications: string[];
  areasOfExpertise: BilingualText[];
  yearsOfExperience?: number | null;
  biography: BilingualText;
  achievements: BilingualText[];
  photoMediaId?: string | null;
  publicContactEmail?: string | null;
  contactApprovedForPublic: boolean;
  employmentStatus: 'active' | 'retired' | 'visiting';
  displayOrder: number;
  approvalStatus: 'pending' | 'approved' | 'rejected';
  status: PublicationStatus;
  isPlaceholderTemplate?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NoticeRecord {
  id: string;
  title: BilingualText;
  description: BilingualText;
  category: NoticeCategory;
  publishedDate: string; // YYYY-MM-DD
  expiryDate?: string | null;
  isPinned: boolean;
  attachmentLabel?: BilingualText | null;
  attachmentUrl?: string | null;
  approvalStatus: 'pending' | 'approved' | 'rejected';
  status: PublicationStatus;
  verificationStatus: VerificationStatus;
  createdAt: string;
  updatedAt: string;
}

export type BoardGrade = 'grade_10' | 'grade_12';
export type BoardStream = 'general' | 'science' | 'commerce' | 'arts';

export interface BoardResultRecord {
  id: string;
  academicYear: string; // e.g. "2025-26", "2024-25", "2023-24"
  examYear: number; // 2026, 2025, 2024
  grade: BoardGrade;
  stream: BoardStream;
  boardName: string; // e.g. "GSEB"
  medium: BilingualText;
  studentsAppeared: number;
  studentsPassed: number;
  passPercentage: number;
  distinctionCount: number; // A1 / A2 or >= 70%
  firstClassCount: number;
  schoolTopperNote: BilingualText; // Never publish unconsented student names unless verified
  verificationStatus: VerificationStatus;
  status: PublicationStatus;
  isSampleData?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorEmail: string;
  actorRole: AdminRole;
  action: string;
  entityType: 'event' | 'album' | 'media' | 'video' | 'staff' | 'notice' | 'result' | 'form' | 'settings' | 'auth' | 'contact';
  entityId: string;
  summary: string;
}

export interface ContactSubmission {
  id: string;
  senderName: string;
  senderEmail: string;
  senderPhone?: string;
  subject: string;
  message: string;
  createdAt: string;
  status: 'new' | 'reviewed';
}

export interface AdminUserPublic {
  id: string;
  email: string;
  displayName: string;
  role: AdminRole;
  createdAt: string;
}

export interface AuthSessionState {
  authenticated: boolean;
  user: AdminUserPublic | null;
  setupRequired: boolean;
  envPasscodeConfigured: boolean;
  storageMode: 'local_dev' | 'cloudflare_r2' | 'r2_unconfigured';
  databaseMode: 'local_json_dev' | 'cloudflare_d1';
  authDisabledReason?: string | null;
}

export interface PublicSitePayload {
  settings: SchoolSettings;
  events: SchoolEvent[];
  albums: PhotoAlbum[];
  media: MediaAsset[];
  videos: VideoRecord[];
  staff: StaffProfile[];
  notices: NoticeRecord[];
  results: BoardResultRecord[];
  forms: SchoolFormRecord[];
}
