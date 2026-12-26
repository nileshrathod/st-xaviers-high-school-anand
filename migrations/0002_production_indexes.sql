-- Cloudflare D1 (SQLite) Additive Production Indexes
-- Migration: 0002_production_indexes.sql
-- Non-destructive: adds missing query indexes without altering or dropping existing tables/data.

CREATE INDEX IF NOT EXISTS idx_videos_status_date ON videos (status, published_date DESC);
CREATE INDEX IF NOT EXISTS idx_staff_status_order ON staff_profiles (status, approval_status, display_order ASC);
CREATE INDEX IF NOT EXISTS idx_contact_status_created ON contact_submissions (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_users_active ON admin_users (email, is_active);
