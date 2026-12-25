-- Cloudflare D1 (SQLite) Schema for St. Xavier's High School, Gamdi-Anand
-- Migration: 0001_initial_schema.sql
-- Run locally: npx wrangler d1 migrations apply sxhs-gamdi-db --local
-- Run production: npx wrangler d1 migrations apply sxhs-gamdi-db --remote

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS school_settings (
  id TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('super_admin', 'content_admin', 'editor')),
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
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
);

CREATE INDEX IF NOT EXISTS idx_events_date_status ON events (event_date DESC, status);
CREATE INDEX IF NOT EXISTS idx_events_category ON events (category);

CREATE TABLE IF NOT EXISTS albums (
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
);

CREATE INDEX IF NOT EXISTS idx_albums_year_status ON albums (calendar_year DESC, status);

CREATE TABLE IF NOT EXISTS media_assets (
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
);

CREATE INDEX IF NOT EXISTS idx_media_album_status ON media_assets (album_id, approval_status, status);

CREATE TABLE IF NOT EXISTS videos (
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
);

CREATE TABLE IF NOT EXISTS staff_profiles (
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
);

CREATE TABLE IF NOT EXISTS notices (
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
);

CREATE INDEX IF NOT EXISTS idx_notices_pinned_date ON notices (is_pinned DESC, published_date DESC);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  timestamp TEXT NOT NULL,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  summary TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON audit_logs (timestamp DESC);

CREATE TABLE IF NOT EXISTS contact_submissions (
  id TEXT PRIMARY KEY,
  sender_name TEXT NOT NULL,
  sender_email TEXT NOT NULL,
  sender_phone TEXT,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewed')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS board_results (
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
);

CREATE INDEX IF NOT EXISTS idx_board_results_year_grade ON board_results (academic_year DESC, grade, status);

CREATE TABLE IF NOT EXISTS school_forms (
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
);

CREATE INDEX IF NOT EXISTS idx_school_forms_category_year ON school_forms (category, academic_year DESC, status);

