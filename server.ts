import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { isValidPaletteId } from './src/lib/palettes';
import { parseYouTubeInput } from './src/lib/youtube';
import {
  AdminRole,
  AuthSessionState,
  BilingualText,
  BoardGrade,
  BoardResultRecord,
  BoardStream,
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
  StaffProfile,
  VerificationStatus,
  VideoRecord,
} from './src/types/content';
import {
  getEnvSuperAdminConfig,
  hashPassword,
  signSessionToken,
  timingSafeStringMatch,
  toPublicUser,
  VerifiedSession,
  verifyPassword,
  verifySessionToken,
} from './server/auth';
import {
  buildSchoolMediaPrefix,
  LocalDevStorageAdapter,
  MAX_DOCUMENT_UPLOAD_BYTES,
  MAX_IMAGE_UPLOAD_BYTES,
  validateDocumentBuffer,
  validateImageBuffer,
} from './server/storageAdapter';
import { LOCAL_UPLOAD_DIR, schoolStore, StoredAdminUser } from './server/store';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const storage = new LocalDevStorageAdapter(LOCAL_UPLOAD_DIR);

interface AuthenticatedRequest extends Request {
  adminSession?: VerifiedSession;
}

// Simple per-IP sliding-window rate limiter for auth, uploads, and contact forms
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimit(bucketName: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${bucketName}:${ip}`;
    const now = Date.now();
    const existing = rateBuckets.get(key);
    if (!existing || now > existing.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (existing.count >= maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    }
    existing.count += 1;
    return next();
  };
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

function requireAuth(allowedRoles?: AdminRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const token = extractBearerToken(req);
    const session = verifySessionToken(token);
    if (!session) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (allowedRoles && !allowedRoles.includes(session.role)) {
      return res.status(403).json({ error: 'Insufficient permissions for this action.' });
    }
    req.adminSession = session;
    return next();
  };
}

function sanitizeText(val: unknown, maxLen = 2000): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function sanitizeBilingual(val: unknown, maxLen = 2000): BilingualText {
  const obj = (val && typeof val === 'object' ? val : {}) as Partial<BilingualText>;
  return {
    en: sanitizeText(obj.en, maxLen),
    gu: sanitizeText(obj.gu, maxLen),
  };
}

function sanitizeOptionalUrl(val: unknown): string | null {
  if (typeof val !== 'string' || !val.trim()) return null;
  try {
    const parsed = new URL(val.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function sanitizeSafeAssetOrRouteUrl(val: unknown): string | null {
  if (typeof val !== 'string' || !val.trim()) return null;
  const trimmed = val.trim().slice(0, 600);
  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.includes('..') && !trimmed.includes('\0')) {
    return trimmed;
  }
  return sanitizeOptionalUrl(trimmed);
}

function sanitizeHexColor(val: unknown, fallback: string): string {
  if (typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim())) {
    return val.trim().toLowerCase();
  }
  return fallback;
}

function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return base || `item-${Date.now().toString(36)}`;
}

const VALID_EVENT_CATEGORIES: EventCategory[] = [
  'annual_day',
  'sports_day',
  'cultural',
  'festivals',
  'science_exhibition',
  'book_fair',
  'seminar',
  'competition',
  'school_trip',
  'alumni',
  'community',
  'holiday',
  'vacation',
  'other',
];

const VALID_SCHOOL_DAY_STATUSES: SchoolDayStatus[] = ['open', 'closed', 'half_day'];

const VALID_NOTICE_CATEGORIES: NoticeCategory[] = [
  'announcement',
  'holiday',
  'examination',
  'event',
  'parent_communication',
  'circular',
  'deadline',
];

const VALID_FORM_CATEGORIES: FormCategory[] = [
  'scholarship',
  'admission',
  'competition',
  'certificate',
  'examination',
  'sports',
  'alumni',
  'general',
];

const VALID_STATUSES: PublicationStatus[] = ['draft', 'pending_approval', 'published', 'archived'];
const VALID_VERIFICATION: VerificationStatus[] = [
  'verified',
  'directory_reported',
  'pending_school_confirmation',
];

function resolveRequestedStatus(requested: unknown, role: AdminRole, requireApprovalForEditor = false): PublicationStatus {
  const candidate = VALID_STATUSES.includes(requested as PublicationStatus)
    ? (requested as PublicationStatus)
    : 'draft';
  if (role === 'editor' && (requireApprovalForEditor || candidate === 'published')) {
    return candidate === 'draft' ? 'draft' : 'pending_approval';
  }
  return candidate;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Baseline security headers (keeping iframe compatibility in AI Studio preview)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '16mb' }));

  // -------------------------------------------------------------------------
  // PUBLIC API
  // -------------------------------------------------------------------------

  app.get('/api/public/site', (_req, res) => {
    const db = schoolStore.db;
    const today = new Date().toISOString().slice(0, 10);

    const payload: PublicSitePayload = {
      settings: db.settings,
      events: db.events
        .filter((e) => e.status === 'published')
        .sort((a, b) => b.eventDate.localeCompare(a.eventDate)),
      albums: db.albums
        .filter((a) => a.status === 'published')
        .sort((a, b) => b.calendarYear - a.calendarYear || b.createdAt.localeCompare(a.createdAt)),
      // NEVER expose unpublished or unapproved media metadata publicly
      media: db.media
        .filter((m) => m.status === 'published' && m.approvalStatus === 'approved')
        .map((m) => ({
          ...m,
          publicUrl: m.storageDriver === 'local' ? `/api/media/${m.id}` : m.publicUrl,
        })),
      videos: db.videos
        .filter((v) => v.status === 'published')
        .sort((a, b) => (b.publishedDate || b.createdAt).localeCompare(a.publishedDate || a.createdAt)),
      // NEVER expose unapproved or unpublished staff profiles publicly
      staff: db.staff
        .filter((s) => s.status === 'published' && s.approvalStatus === 'approved')
        .map((s) => ({
          ...s,
          qualifications: s.qualificationsVerified ? s.qualifications : [],
          publicContactEmail: s.contactApprovedForPublic ? s.publicContactEmail : null,
        }))
        .sort((a, b) => a.displayOrder - b.displayOrder),
      notices: db.notices
        .filter(
          (n) =>
            n.status === 'published' &&
            n.approvalStatus === 'approved' &&
            (!n.expiryDate || n.expiryDate >= today),
        )
        .sort((a, b) => {
          if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
          return b.publishedDate.localeCompare(a.publishedDate);
        }),
      results: (db.results || [])
        .filter((r) => r.status === 'published')
        .sort((a, b) => b.academicYear.localeCompare(a.academicYear) || a.grade.localeCompare(b.grade)),
      forms: (db.forms || [])
        .filter((f) => f.status === 'published')
        .map((f) => ({
          ...f,
          fileUrl: f.storageDriver === 'local' ? `/api/documents/${f.id}` : f.fileUrl,
        }))
        .sort((a, b) => b.updatedDate.localeCompare(a.updatedDate)),
    };

    res.setHeader('Cache-Control', 'no-cache');
    res.json(payload);
  });

  // Serve uploaded local PDF / Word documents (school forms or popup attachments) safely
  app.get('/api/documents/:id', async (req: AuthenticatedRequest, res) => {
    const docId = sanitizeText(req.params.id, 120);
    const formRecord = (schoolStore.db.forms || []).find((f) => f.id === docId);

    if (formRecord) {
      const token = extractBearerToken(req);
      const session = verifySessionToken(token);
      if (formRecord.status !== 'published' && !session) {
        return res.status(403).json({ error: 'Unpublished form is restricted to authorized administrators.' });
      }
      if (!formRecord.storageKey) {
        return res.status(404).json({ error: 'Document file not found.' });
      }
      const file = await storage.readDocument(formRecord.storageKey);
      if (!file) {
        return res.status(404).json({ error: 'Document binary unavailable.' });
      }
      const safeName = (formRecord.fileName || `${formRecord.id}.pdf`).replace(/[^a-zA-Z0-9._-]/g, '_');
      res.setHeader('Content-Type', file.mimeType);
      res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.send(file.buffer);
    }

    // Also allow serving popup-uploaded documents stored under school-popup/<id>.<ext>
    if (/^pop-[a-zA-Z0-9-]+\.(pdf|docx|doc)$/.test(docId)) {
      const file = await storage.readDocument(`school-popup/${docId}`);
      if (file) {
        res.setHeader('Content-Type', file.mimeType);
        res.setHeader('Content-Disposition', `inline; filename="${docId}"`);
        res.setHeader('Cache-Control', 'public, max-age=3600');
        return res.send(file.buffer);
      }
    }

    if (/^popimg-[a-zA-Z0-9-]+\.(jpg|png|webp)$/.test(docId)) {
      const img = await storage.readImage(`school-popup/optimized/${docId}`);
      if (img) {
        res.setHeader('Content-Type', img.mimeType);
        res.setHeader('Cache-Control', 'public, max-age=3600');
        return res.send(img.buffer);
      }
    }

    return res.status(404).json({ error: 'Document not found.' });
  });

  // Serve media assets with strict safeguarding and unpublished-media access control
  app.get('/api/media/:id', async (req: AuthenticatedRequest, res) => {
    const media = schoolStore.db.media.find((m) => m.id === req.params.id);
    if (!media || media.storageDriver === 'placeholder') {
      return res.status(404).json({ error: 'Media asset not found.' });
    }

    const token = extractBearerToken(req);
    const session = verifySessionToken(token);
    const isPublishedPublic = media.status === 'published' && media.approvalStatus === 'approved';

    if (!isPublishedPublic && !session) {
      return res.status(403).json({ error: 'Unpublished media is restricted to authorized administrators.' });
    }

    const wantsOriginal = req.query.variant === 'original';
    let keyToRead = media.optimizedKey;

    if (wantsOriginal) {
      const parentAlbum = media.albumId
        ? schoolStore.db.albums.find((a) => a.id === media.albumId)
        : null;
      const originalAllowedPublic = Boolean(isPublishedPublic && parentAlbum?.allowOriginalDownload);
      if (!originalAllowedPublic && !session) {
        return res.status(403).json({ error: 'Original image download is not authorized for this album.' });
      }
      keyToRead = media.originalKey;
    }

    const file = await storage.readImage(keyToRead);
    if (!file) {
      return res.status(404).json({ error: 'Media binary unavailable.' });
    }

    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Cache-Control', isPublishedPublic ? 'public, max-age=3600' : 'private, no-store');
    if (wantsOriginal) {
      res.setHeader('Content-Disposition', `attachment; filename="${media.id}.${file.mimeType.split('/')[1] || 'jpg'}"`);
    }
    return res.send(file.buffer);
  });

  // Public contact form submission
  app.post('/api/contact', rateLimit('contact', 10, 15 * 60 * 1000), (req, res) => {
    const senderName = sanitizeText(req.body?.senderName, 120);
    const senderEmail = sanitizeText(req.body?.senderEmail, 160);
    const senderPhone = sanitizeText(req.body?.senderPhone, 30);
    const subject = sanitizeText(req.body?.subject, 160);
    const message = sanitizeText(req.body?.message, 2500);

    if (!senderName || !senderEmail || !subject || !message) {
      return res.status(400).json({ error: 'Please fill in all required fields.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }

    const submission = {
      id: `inq-${crypto.randomUUID().slice(0, 8)}`,
      senderName,
      senderEmail,
      senderPhone: senderPhone || undefined,
      subject,
      message,
      status: 'new' as const,
      createdAt: new Date().toISOString(),
    };

    schoolStore.db.contactSubmissions.unshift(submission);
    schoolStore.persist();

    return res.status(201).json({ ok: true, id: submission.id });
  });

  // -------------------------------------------------------------------------
  // AUTHENTICATION API
  // -------------------------------------------------------------------------

  app.get('/api/auth/session', (req, res) => {
    const envAdmin = getEnvSuperAdminConfig();
    const token = extractBearerToken(req);
    const session = verifySessionToken(token);
    const setupRequired = schoolStore.db.users.length === 0 && !envAdmin.configured;

    const state: AuthSessionState = {
      authenticated: Boolean(session),
      user: session
        ? {
            id: session.userId,
            email: session.email,
            displayName: session.displayName,
            role: session.role,
            createdAt: '',
          }
        : null,
      setupRequired,
      envPasscodeConfigured: envAdmin.configured,
      storageMode: process.env.R2_BUCKET_NAME ? 'cloudflare_r2' : 'local_dev',
      databaseMode: process.env.CLOUDFLARE_D1_DATABASE_ID ? 'cloudflare_d1' : 'local_json_dev',
    };
    res.json(state);
  });

  // One-time first-run Super Administrator bootstrap (locks permanently after claim or when env passcode is set)
  app.post('/api/auth/setup', rateLimit('auth-setup', 10, 15 * 60 * 1000), (req, res) => {
    const envAdmin = getEnvSuperAdminConfig();
    if (envAdmin.configured || schoolStore.db.users.length > 0) {
      return res.status(409).json({
        error: 'Initial administrator setup has already been completed or is managed via environment secrets.',
      });
    }

    const email = sanitizeText(req.body?.email, 160).toLowerCase();
    const displayName = sanitizeText(req.body?.displayName, 120);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'A valid administrator email is required.' });
    }
    if (!displayName || displayName.length < 2) {
      return res.status(400).json({ error: 'Administrator display name is required.' });
    }
    if (password.length < 10) {
      return res.status(400).json({ error: 'Password must be at least 10 characters long.' });
    }

    const { hash, salt } = hashPassword(password);
    const now = new Date().toISOString();
    const newUser: StoredAdminUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      email,
      displayName,
      role: 'super_admin',
      passwordHash: hash,
      passwordSalt: salt,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };

    schoolStore.db.users.push(newUser);
    schoolStore.appendAudit({
      actorEmail: newUser.email,
      actorRole: 'super_admin',
      action: 'BOOTSTRAP_SUPER_ADMIN',
      entityType: 'auth',
      entityId: newUser.id,
      summary: `Initial Super Administrator claimed by ${newUser.email}`,
    });

    const token = signSessionToken(newUser);
    return res.status(201).json({
      token,
      user: toPublicUser(newUser),
    });
  });

  app.post('/api/auth/login', rateLimit('auth-login', 15, 15 * 60 * 1000), (req, res) => {
    const email = sanitizeText(req.body?.email, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    // Check configured server-side environment passcode override first
    const envAdmin = getEnvSuperAdminConfig();
    if (
      envAdmin.configured &&
      timingSafeStringMatch(email, envAdmin.email) &&
      timingSafeStringMatch(password, envAdmin.password)
    ) {
      const envUser = {
        id: 'env-super-admin',
        email: envAdmin.email,
        displayName: 'Super Administrator (Env)',
        role: 'super_admin' as AdminRole,
        createdAt: new Date().toISOString(),
      };
      const token = signSessionToken(envUser);
      schoolStore.appendAudit({
        actorEmail: envUser.email,
        actorRole: 'super_admin',
        action: 'LOGIN',
        entityType: 'auth',
        entityId: envUser.id,
        summary: 'Signed in via configured environment administrator credentials',
      });
      return res.json({ token, user: envUser });
    }

    const stored = schoolStore.db.users.find((u) => u.email === email && u.isActive);
    if (!stored || !verifyPassword(password, stored.passwordHash, stored.passwordSalt)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signSessionToken(stored);
    schoolStore.appendAudit({
      actorEmail: stored.email,
      actorRole: stored.role,
      action: 'LOGIN',
      entityType: 'auth',
      entityId: stored.id,
      summary: `${stored.email} signed in (${stored.role})`,
    });

    return res.json({ token, user: toPublicUser(stored) });
  });

  app.post('/api/auth/logout', requireAuth(), (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    schoolStore.appendAudit({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'LOGOUT',
      entityType: 'auth',
      entityId: session.userId,
      summary: `${session.email} signed out`,
    });
    res.json({ ok: true });
  });

  // -------------------------------------------------------------------------
  // ADMIN API (Authenticated + Role-Based Authorization)
  // -------------------------------------------------------------------------

  app.get('/api/admin/bootstrap', requireAuth(), (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    const db = schoolStore.db;
    res.json({
      settings: db.settings,
      events: db.events,
      albums: db.albums,
      media: db.media.map((m) => ({
        ...m,
        publicUrl: m.storageDriver === 'local' ? `/api/media/${m.id}` : m.publicUrl,
      })),
      videos: db.videos,
      staff: db.staff,
      notices: db.notices,
      results: db.results || [],
      forms: (db.forms || []).map((f) => ({
        ...f,
        fileUrl: f.storageDriver === 'local' ? `/api/documents/${f.id}` : f.fileUrl,
      })),
      auditLogs: db.auditLogs.slice(0, 100),
      contactSubmissions: session.role === 'editor' ? [] : db.contactSubmissions,
      users: session.role === 'super_admin' ? db.users.map(toPublicUser) : [],
    });
  });

  // --- Events CRUD ---
  app.post('/api/admin/events', requireAuth(), (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    const title = sanitizeBilingual(req.body?.title, 200);
    const description = sanitizeBilingual(req.body?.description, 4000);
    const venue = sanitizeBilingual(req.body?.venue, 240);
    const eventDate = sanitizeText(req.body?.eventDate, 20);
    const category = VALID_EVENT_CATEGORIES.includes(req.body?.category)
      ? (req.body.category as EventCategory)
      : 'other';

    if (!title.en || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
      return res.status(400).json({ error: 'English event title and valid YYYY-MM-DD date are required.' });
    }

    const rawEndDate = sanitizeText(req.body?.endDate, 20);
    let endDate: string | null = null;
    if (rawEndDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(rawEndDate) || rawEndDate < eventDate) {
        return res.status(400).json({ error: 'End date must be a valid YYYY-MM-DD date on or after the start date.' });
      }
      endDate = rawEndDate;
    }

    const defaultSchoolStatus: SchoolDayStatus =
      category === 'holiday' || category === 'vacation' ? 'closed' : 'open';
    const schoolStatus: SchoolDayStatus = VALID_SCHOOL_DAY_STATUSES.includes(req.body?.schoolStatus)
      ? (req.body.schoolStatus as SchoolDayStatus)
      : defaultSchoolStatus;

    const status = resolveRequestedStatus(req.body?.status, session.role, false);
    const verificationStatus = VALID_VERIFICATION.includes(req.body?.verificationStatus)
      ? (req.body.verificationStatus as VerificationStatus)
      : 'pending_school_confirmation';

    const now = new Date().toISOString();
    const id = `evt-${crypto.randomUUID().slice(0, 8)}`;
    const record: SchoolEvent = {
      id,
      slug: `${slugify(title.en)}-${id.slice(-4)}`,
      title,
      description,
      category,
      eventDate,
      endDate,
      schoolStatus,
      startTime: sanitizeText(req.body?.startTime, 10) || undefined,
      endTime: sanitizeText(req.body?.endTime, 10) || undefined,
      venue,
      coverMediaId: sanitizeText(req.body?.coverMediaId, 80) || null,
      albumId: sanitizeText(req.body?.albumId, 80) || null,
      videoIds: Array.isArray(req.body?.videoIds)
        ? req.body.videoIds.filter((v: unknown) => typeof v === 'string').slice(0, 12)
        : [],
      attachmentLabel: req.body?.attachmentLabel ? sanitizeBilingual(req.body.attachmentLabel, 140) : null,
      attachmentUrl: sanitizeOptionalUrl(req.body?.attachmentUrl),
      status,
      verificationStatus,
      isSampleData: false,
      publishedAt: status === 'published' ? now : null,
      createdAt: now,
      updatedAt: now,
    };

    schoolStore.db.events.unshift(record);
    schoolStore.appendAudit({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'CREATE_EVENT',
      entityType: 'event',
      entityId: record.id,
      summary: `Created ${record.category} "${record.title.en}" (${record.status})`,
    });

    res.status(201).json(record);
  });

  app.put('/api/admin/events/:id', requireAuth(), (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    const idx = schoolStore.db.events.findIndex((e) => e.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Event not found.' });

    const existing = schoolStore.db.events[idx];
    const title = req.body?.title ? sanitizeBilingual(req.body.title, 200) : existing.title;
    const eventDate = req.body?.eventDate ? sanitizeText(req.body.eventDate, 20) : existing.eventDate;
    if (!title.en || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
      return res.status(400).json({ error: 'Valid English title and YYYY-MM-DD date are required.' });
    }

    let nextEndDate: string | null = existing.endDate ?? null;
    if (req.body?.endDate !== undefined) {
      const rawEnd = sanitizeText(req.body.endDate, 20);
      if (!rawEnd) {
        nextEndDate = null;
      } else if (!/^\d{4}-\d{2}-\d{2}$/.test(rawEnd) || rawEnd < eventDate) {
        return res.status(400).json({ error: 'End date must be on or after the start date.' });
      } else {
        nextEndDate = rawEnd;
      }
    }

    const nextCategory: EventCategory = VALID_EVENT_CATEGORIES.includes(req.body?.category)
      ? req.body.category
      : existing.category;
    const nextSchoolStatus: SchoolDayStatus = VALID_SCHOOL_DAY_STATUSES.includes(req.body?.schoolStatus)
      ? (req.body.schoolStatus as SchoolDayStatus)
      : existing.schoolStatus ?? (nextCategory === 'holiday' || nextCategory === 'vacation' ? 'closed' : 'open');

    const nextStatus =
      req.body?.status !== undefined
        ? resolveRequestedStatus(req.body.status, session.role, false)
        : existing.status;

    const now = new Date().toISOString();
    const updated: SchoolEvent = {
      ...existing,
      title,
      description: req.body?.description ? sanitizeBilingual(req.body.description, 4000) : existing.description,
      venue: req.body?.venue ? sanitizeBilingual(req.body.venue, 240) : existing.venue,
      category: nextCategory,
      eventDate,
      endDate: nextEndDate,
      schoolStatus: nextSchoolStatus,
      startTime: req.body?.startTime !== undefined ? sanitizeText(req.body.startTime, 10) || undefined : existing.startTime,
      endTime: req.body?.endTime !== undefined ? sanitizeText(req.body.endTime, 10) || undefined : existing.endTime,
      coverMediaId: req.body?.coverMediaId !== undefined ? sanitizeText(req.body.coverMediaId, 80) || null : existing.coverMediaId,
      albumId: req.body?.albumId !== undefined ? sanitizeText(req.body.albumId, 80) || null : existing.albumId,
      attachmentUrl: req.body?.attachmentUrl !== undefined ? sanitizeOptionalUrl(req.body.attachmentUrl) : existing.attachmentUrl,
      status: nextStatus,
      verificationStatus: VALID_VERIFICATION.includes(req.body?.verificationStatus)
        ? req.body.verificationStatus
        : existing.verificationStatus,
      isSampleData: false,
      publishedAt: nextStatus === 'published' ? existing.publishedAt || now : existing.publishedAt,
      updatedAt: now,
    };

    schoolStore.db.events[idx] = updated;
    schoolStore.appendAudit({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'UPDATE_EVENT',
      entityType: 'event',
      entityId: updated.id,
      summary: `Updated event "${updated.title.en}" (${updated.status})`,
    });

    res.json(updated);
  });

  app.delete('/api/admin/events/:id', requireAuth(['super_admin', 'content_admin']), (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    const idx = schoolStore.db.events.findIndex((e) => e.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Event not found.' });
    const [removed] = schoolStore.db.events.splice(idx, 1);
    schoolStore.appendAudit({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'DELETE_EVENT',
      entityType: 'event',
      entityId: removed.id,
      summary: `Deleted event "${removed.title.en}"`,
    });
    res.json({ ok: true });
  });

  // --- Notices CRUD ---
  app.post('/api/admin/notices', requireAuth(), (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    const title = sanitizeBilingual(req.body?.title, 200);
    const description = sanitizeBilingual(req.body?.description, 4000);
    const publishedDate = sanitizeText(req.body?.publishedDate, 20) || new Date().toISOString().slice(0, 10);

    if (!title.en) {
      return res.status(400).json({ error: 'English notice title is required.' });
    }

    const canApprove = session.role === 'super_admin' || session.role === 'content_admin';
    const status = resolveRequestedStatus(req.body?.status, session.role, true);
    const approvalStatus = canApprove && status === 'published' ? 'approved' : 'pending';
    const now = new Date().toISOString();

    const notice: NoticeRecord = {
      id: `not-${crypto.randomUUID().slice(0, 8)}`,
      title,
      description,
      category: VALID_NOTICE_CATEGORIES.includes(req.body?.category) ? req.body.category : 'announcement',
      publishedDate,
      expiryDate: sanitizeText(req.body?.expiryDate, 20) || null,
      isPinned: Boolean(req.body?.isPinned),
      attachmentLabel: req.body?.attachmentLabel ? sanitizeBilingual(req.body.attachmentLabel, 120) : null,
      attachmentUrl: sanitizeOptionalUrl(req.body?.attachmentUrl),
      approvalStatus,
      status,
      verificationStatus: VALID_VERIFICATION.includes(req.body?.verificationStatus)
        ? req.body.verificationStatus
        : 'verified',
      createdAt: now,
      updatedAt: now,
    };

    schoolStore.db.notices.unshift(notice);
    schoolStore.appendAudit({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'CREATE_NOTICE',
      entityType: 'notice',
      entityId: notice.id,
      summary: `Created notice "${notice.title.en}" (${notice.status})`,
    });

    res.status(201).json(notice);
  });

  app.put('/api/admin/notices/:id', requireAuth(), (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    const idx = schoolStore.db.notices.findIndex((n) => n.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Notice not found.' });

    const existing = schoolStore.db.notices[idx];
    const canApprove = session.role === 'super_admin' || session.role === 'content_admin';
    const nextStatus =
      req.body?.status !== undefined
        ? resolveRequestedStatus(req.body.status, session.role, true)
        : existing.status;

    let nextApproval = existing.approvalStatus;
    if (canApprove && (req.body?.approvalStatus === 'approved' || nextStatus === 'published')) {
      nextApproval = 'approved';
    } else if (canApprove && req.body?.approvalStatus === 'rejected') {
      nextApproval = 'rejected';
    } else if (!canApprove) {
      nextApproval = 'pending';
    }

    const updated: NoticeRecord = {
      ...existing,
      title: req.body?.title ? sanitizeBilingual(req.body.title, 200) : existing.title,
      description: req.body?.description ? sanitizeBilingual(req.body.description, 4000) : existing.description,
      category: VALID_NOTICE_CATEGORIES.includes(req.body?.category) ? req.body.category : existing.category,
      publishedDate: req.body?.publishedDate ? sanitizeText(req.body.publishedDate, 20) : existing.publishedDate,
      expiryDate: req.body?.expiryDate !== undefined ? sanitizeText(req.body.expiryDate, 20) || null : existing.expiryDate,
      isPinned: req.body?.isPinned !== undefined ? Boolean(req.body.isPinned) : existing.isPinned,
      approvalStatus: nextApproval,
      status: nextStatus,
      verificationStatus: VALID_VERIFICATION.includes(req.body?.verificationStatus)
        ? req.body.verificationStatus
        : existing.verificationStatus,
      updatedAt: new Date().toISOString(),
    };

    schoolStore.db.notices[idx] = updated;
    schoolStore.appendAudit({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'UPDATE_NOTICE',
      entityType: 'notice',
      entityId: updated.id,
      summary: `Updated notice "${updated.title.en}" (${updated.status}/${updated.approvalStatus})`,
    });

    res.json(updated);
  });

  app.delete('/api/admin/notices/:id', requireAuth(['super_admin', 'content_admin']), (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    const idx = schoolStore.db.notices.findIndex((n) => n.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Notice not found.' });
    const [removed] = schoolStore.db.notices.splice(idx, 1);
    schoolStore.appendAudit({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'DELETE_NOTICE',
      entityType: 'notice',
      entityId: removed.id,
      summary: `Deleted notice "${removed.title.en}"`,
    });
    res.json({ ok: true });
  });

  // --- Albums CRUD ---
  app.post('/api/admin/albums', requireAuth(), (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    const title = sanitizeBilingual(req.body?.title, 200);
    if (!title.en) {
      return res.status(400).json({ error: 'English album title is required.' });
    }

    const calendarYear = Number(req.body?.calendarYear) || new Date().getFullYear();
    const academicYear = sanitizeText(req.body?.academicYear, 16) || `${calendarYear}-${String(calendarYear + 1).slice(-2)}`;
    const status = resolveRequestedStatus(req.body?.status, session.role, false);
    const now = new Date().toISOString();
    const id = `alb-${crypto.randomUUID().slice(0, 8)}`;

    const album: PhotoAlbum = {
      id,
      slug: `${slugify(title.en)}-${id.slice(-4)}`,
      title,
      description: sanitizeBilingual(req.body?.description, 2000),
      academicYear,
      calendarYear,
      category: VALID_EVENT_CATEGORIES.includes(req.body?.category) ? req.body.category : 'other',
      schoolSection: req.body?.schoolSection ? sanitizeBilingual(req.body.schoolSection, 120) : null,
      eventId: sanitizeText(req.body?.eventId, 80) || null,
      relatedVideoIds: [],
      coverMediaId: sanitizeText(req.body?.coverMediaId, 80) || null,
      allowOriginalDownload: Boolean(req.body?.allowOriginalDownload),
      status,
      isSampleData: false,
      createdAt: now,
      updatedAt: now,
    };

    schoolStore.db.albums.unshift(album);
    schoolStore.appendAudit({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'CREATE_ALBUM',
      entityType: 'album',
      entityId: album.id,
      summary: `Created photo album "${album.title.en}" (${album.academicYear})`,
    });

    res.status(201).json(album);
  });

  app.put('/api/admin/albums/:id', requireAuth(), (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    const idx = schoolStore.db.albums.findIndex((a) => a.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Album not found.' });

    const existing = schoolStore.db.albums[idx];
    const nextStatus =
      req.body?.status !== undefined
        ? resolveRequestedStatus(req.body.status, session.role, false)
        : existing.status;

    const updated: PhotoAlbum = {
      ...existing,
      title: req.body?.title ? sanitizeBilingual(req.body.title, 200) : existing.title,
      description: req.body?.description ? sanitizeBilingual(req.body.description, 2000) : existing.description,
      academicYear: req.body?.academicYear ? sanitizeText(req.body.academicYear, 16) : existing.academicYear,
      calendarYear: req.body?.calendarYear ? Number(req.body.calendarYear) : existing.calendarYear,
      category: VALID_EVENT_CATEGORIES.includes(req.body?.category) ? req.body.category : existing.category,
      eventId: req.body?.eventId !== undefined ? sanitizeText(req.body.eventId, 80) || null : existing.eventId,
      coverMediaId: req.body?.coverMediaId !== undefined ? sanitizeText(req.body.coverMediaId, 80) || null : existing.coverMediaId,
      allowOriginalDownload:
        req.body?.allowOriginalDownload !== undefined && session.role !== 'editor'
          ? Boolean(req.body.allowOriginalDownload)
          : existing.allowOriginalDownload,
      status: nextStatus,
      isSampleData: false,
      updatedAt: new Date().toISOString(),
    };

    schoolStore.db.albums[idx] = updated;
    schoolStore.appendAudit({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'UPDATE_ALBUM',
      entityType: 'album',
      entityId: updated.id,
      summary: `Updated photo album "${updated.title.en}" (${updated.status})`,
    });
    res.json(updated);
  });

  app.delete('/api/admin/albums/:id', requireAuth(['super_admin', 'content_admin']), (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    const idx = schoolStore.db.albums.findIndex((a) => a.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Album not found.' });
    const [removed] = schoolStore.db.albums.splice(idx, 1);
    schoolStore.appendAudit({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'DELETE_ALBUM',
      entityType: 'album',
      entityId: removed.id,
      summary: `Deleted album "${removed.title.en}"`,
    });
    res.json({ ok: true });
  });

  // --- Media Upload, Approval & Deletion ---
  app.post(
    '/api/admin/media/upload',
    requireAuth(),
    rateLimit('media-upload', 25, 15 * 60 * 1000),
    async (req: AuthenticatedRequest, res) => {
      const session = req.adminSession!;
      const dataBase64 = typeof req.body?.dataBase64 === 'string' ? req.body.dataBase64 : '';
      const declaredMime = sanitizeText(req.body?.mimeType, 40).toLowerCase();
      const altText = sanitizeBilingual(req.body?.altText, 300);
      const caption = sanitizeBilingual(req.body?.caption, 600);
      const sourceAttribution = sanitizeText(req.body?.sourceAttribution, 240);
      const albumId = sanitizeText(req.body?.albumId, 80) || null;
      const eventId = sanitizeText(req.body?.eventId, 80) || null;
      const categoryFolder = sanitizeText(req.body?.categoryFolder, 40) || 'campus';
      const year = Number(req.body?.year) || new Date().getFullYear();

      if (!dataBase64 || !altText.en) {
        return res.status(400).json({ error: 'Image file and descriptive English alt text are required.' });
      }

      const rawBase64 = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
      const estimatedBytes = Math.floor((rawBase64.length * 3) / 4);
      if (estimatedBytes > MAX_IMAGE_UPLOAD_BYTES) {
        return res.status(413).json({ error: 'Image exceeds the 5 MB upload limit.' });
      }

      const buffer = Buffer.from(rawBase64, 'base64');
      const validation = validateImageBuffer(buffer, declaredMime);
      if (!validation.valid || !validation.mimeType) {
        return res.status(400).json({ error: validation.error || 'Invalid image file.' });
      }

      const prefix = buildSchoolMediaPrefix(categoryFolder, year);
      const saved = await storage.saveImage({
        prefix,
        buffer,
        mimeType: validation.mimeType,
      });

      const now = new Date().toISOString();
      const id = `med-${crypto.randomUUID().slice(0, 8)}`;

      // Enforce safeguarding media approval workflow: ALL uploads start unpublished/pending until explicitly approved
      const record: MediaAsset = {
        id,
        albumId,
        eventId,
        staffId: sanitizeText(req.body?.staffId, 80) || null,
        originalKey: saved.originalKey,
        optimizedKey: saved.optimizedKey,
        storageDriver: 'local',
        publicUrl: `/api/media/${id}`,
        mimeType: validation.mimeType,
        width: Number(req.body?.width) || 0,
        height: Number(req.body?.height) || 0,
        sizeBytes: saved.sizeBytes,
        altText,
        caption,
        sourceAttribution: sourceAttribution || `Uploaded by ${session.email}`,
        exifStripped: saved.exifStripped,
        containsIdentifiableMinors: Boolean(req.body?.containsIdentifiableMinors),
        minorConsentVerified: Boolean(req.body?.minorConsentVerified),
        approvalStatus: 'pending',
        status: 'pending_approval',
        uploadedBy: session.email,
        approvedBy: null,
        createdAt: now,
        updatedAt: now,
      };

      schoolStore.db.media.unshift(record);
      schoolStore.appendAudit({
        actorEmail: session.email,
        actorRole: session.role,
        action: 'UPLOAD_MEDIA_PENDING',
        entityType: 'media',
        entityId: record.id,
        summary: `Uploaded image (${record.optimizedKey}) awaiting approval`,
      });

      res.status(201).json(record);
    },
  );

  app.put('/api/admin/media/:id/review', requireAuth(['super_admin', 'content_admin']), (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    const idx = schoolStore.db.media.findIndex((m) => m.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Media record not found.' });

    const decision = req.body?.decision;
    if (decision !== 'approve' && decision !== 'reject' && decision !== 'unpublish') {
      return res.status(400).json({ error: 'Invalid review decision.' });
    }

    const existing = schoolStore.db.media[idx];
    if (decision === 'approve' && existing.containsIdentifiableMinors && !existing.minorConsentVerified && !req.body?.minorConsentVerified) {
      return res.status(400).json({
        error: 'Safeguarding check: confirm parental/school consent before publishing photographs with identifiable minors.',
      });
    }

    const updated: MediaAsset = {
      ...existing,
      altText: req.body?.altText ? sanitizeBilingual(req.body.altText, 300) : existing.altText,
      caption: req.body?.caption ? sanitizeBilingual(req.body.caption, 600) : existing.caption,
      minorConsentVerified:
        req.body?.minorConsentVerified !== undefined
          ? Boolean(req.body.minorConsentVerified)
          : existing.minorConsentVerified,
      approvalStatus:
        decision === 'approve' ? 'approved' : decision === 'reject' ? 'rejected' : 'pending',
      status:
        decision === 'approve' ? 'published' : decision === 'reject' ? 'archived' : 'draft',
      approvedBy: decision === 'approve' ? session.email : existing.approvedBy,
      updatedAt: new Date().toISOString(),
    };

    schoolStore.db.media[idx] = updated;

    // If approved media belongs to an album whose cover is a placeholder or null, allow optional auto-assignment
    if (decision === 'approve' && updated.albumId) {
      const albIdx = schoolStore.db.albums.findIndex((a) => a.id === updated.albumId);
      if (albIdx !== -1) {
        const currentCover = schoolStore.db.media.find((m) => m.id === schoolStore.db.albums[albIdx].coverMediaId);
        if (!currentCover || currentCover.storageDriver === 'placeholder') {
          schoolStore.db.albums[albIdx].coverMediaId = updated.id;
        }
      }
    }

    schoolStore.appendAudit({
      actorEmail: session.email,
      actorRole: session.role,
      action: `MEDIA_${decision.toUpperCase()}`,
      entityType: 'media',
      entityId: updated.id,
      summary: `${decision} media ${updated.id} (${updated.optimizedKey})`,
    });

    res.json(updated);
  });

  app.delete('/api/admin/media/:id', requireAuth(['super_admin', 'content_admin']), async (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    const idx = schoolStore.db.media.findIndex((m) => m.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Media asset not found.' });

    const [removed] = schoolStore.db.media.splice(idx, 1);
    if (removed.storageDriver === 'local') {
      await storage.deleteImage(removed.originalKey);
      await storage.deleteImage(removed.optimizedKey);
    }

    schoolStore.appendAudit({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'DELETE_MEDIA',
      entityType: 'media',
      entityId: removed.id,
      summary: `Removed media asset ${removed.id} (${removed.optimizedKey})`,
    });
    res.json({ ok: true });
  });

  // --- YouTube Videos CRUD ---
  app.post('/api/admin/videos', requireAuth(), (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    const rawUrl = sanitizeText(req.body?.youtubeUrl, 400);
    const title = sanitizeBilingual(req.body?.title, 200);
    const parsed = parseYouTubeInput(rawUrl);

    if (!title.en) {
      return res.status(400).json({ error: 'English video title is required.' });
    }
    if (!parsed.valid) {
      return res.status(400).json({ error: parsed.error || 'Invalid YouTube URL or video ID.' });
    }

    const status = resolveRequestedStatus(req.body?.status, session.role, false);
    const now = new Date().toISOString();
    const record: VideoRecord = {
      id: `vid-${crypto.randomUUID().slice(0, 8)}`,
      youtubeUrl: parsed.canonicalUrl,
      youtubeId: parsed.id,
      videoType: parsed.type,
      title,
      description: sanitizeBilingual(req.body?.description, 2000),
      eventId: sanitizeText(req.body?.eventId, 80) || null,
      albumId: sanitizeText(req.body?.albumId, 80) || null,
      publishedDate: sanitizeText(req.body?.publishedDate, 20) || null,
      channelName: sanitizeText(req.body?.channelName, 120) || "St. Xavier's Gamdi-Anand (@xaviersgamdi-anand)",
      channelUrl: sanitizeOptionalUrl(req.body?.channelUrl) || 'https://www.youtube.com/@xaviersgamdi-anand',
      embedAllowed: req.body?.embedAllowed !== false,
      embedStatusNote: req.body?.embedStatusNote ? sanitizeBilingual(req.body.embedStatusNote, 300) : null,
      status,
      verificationStatus: VALID_VERIFICATION.includes(req.body?.verificationStatus)
        ? req.body.verificationStatus
        : 'verified',
      createdAt: now,
      updatedAt: now,
    };

    schoolStore.db.videos.unshift(record);
    schoolStore.appendAudit({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'CREATE_VIDEO',
      entityType: 'video',
      entityId: record.id,
      summary: `Added YouTube ${record.videoType} "${record.title.en}" (${record.youtubeId})`,
    });

    res.status(201).json(record);
  });

  app.delete('/api/admin/videos/:id', requireAuth(['super_admin', 'content_admin']), (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    const idx = schoolStore.db.videos.findIndex((v) => v.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Video record not found.' });
    const [removed] = schoolStore.db.videos.splice(idx, 1);
    schoolStore.appendAudit({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'DELETE_VIDEO',
      entityType: 'video',
      entityId: removed.id,
      summary: `Removed YouTube video "${removed.title.en}"`,
    });
    res.json({ ok: true });
  });

  // --- Board Examination Results CRUD (Grade 10 & Grade 12) ---
  app.post('/api/admin/results', requireAuth(), (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    const academicYear = sanitizeText(req.body?.academicYear, 16);
    const grade: BoardGrade = req.body?.grade === 'grade_12' ? 'grade_12' : 'grade_10';
    const validStreams: BoardStream[] = ['general', 'science', 'commerce', 'arts'];
    const stream: BoardStream = validStreams.includes(req.body?.stream)
      ? (req.body.stream as BoardStream)
      : grade === 'grade_10'
        ? 'general'
        : 'science';

    const studentsAppeared = Math.max(0, Math.min(5000, Math.round(Number(req.body?.studentsAppeared) || 0)));
    const studentsPassed = Math.max(0, Math.min(studentsAppeared, Math.round(Number(req.body?.studentsPassed) || 0)));
    const distinctionCount = Math.max(0, Math.min(studentsPassed, Math.round(Number(req.body?.distinctionCount) || 0)));
    const firstClassCount = Math.max(0, Math.min(studentsPassed, Math.round(Number(req.body?.firstClassCount) || 0)));

    if (!academicYear || studentsAppeared <= 0) {
      return res.status(400).json({ error: 'Academic year and positive appeared student count are required.' });
    }

    const passPercentage = Number(((studentsPassed / studentsAppeared) * 100).toFixed(2));
    const examYear =
      Number(req.body?.examYear) ||
      (academicYear.includes('-') ? Number(`20${academicYear.split('-')[1].slice(-2)}`) : new Date().getFullYear());
    const status = resolveRequestedStatus(req.body?.status, session.role, false);
    const verificationStatus = VALID_VERIFICATION.includes(req.body?.verificationStatus)
      ? (req.body.verificationStatus as VerificationStatus)
      : session.role === 'editor'
        ? 'pending_school_confirmation'
        : 'verified';
    const now = new Date().toISOString();

    const record: BoardResultRecord = {
      id: `res-${crypto.randomUUID().slice(0, 8)}`,
      academicYear,
      examYear,
      grade,
      stream,
      boardName: sanitizeText(req.body?.boardName, 40) || 'GSEB',
      medium: req.body?.medium
        ? sanitizeBilingual(req.body.medium, 80)
        : { en: 'Gujarati Medium', gu: 'ગુજરાતી માધ્યમ' },
      studentsAppeared,
      studentsPassed,
      passPercentage,
      distinctionCount,
      firstClassCount,
      schoolTopperNote: sanitizeBilingual(req.body?.schoolTopperNote, 400),
      verificationStatus,
      status,
      isSampleData: false,
      createdAt: now,
      updatedAt: now,
    };

    schoolStore.db.results.unshift(record);
    schoolStore.appendAudit({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'CREATE_BOARD_RESULT',
      entityType: 'result',
      entityId: record.id,
      summary: `Added ${record.academicYear} ${record.grade} (${record.stream}) — ${record.passPercentage}% pass`,
    });

    res.status(201).json(record);
  });

  app.put('/api/admin/results/:id', requireAuth(['super_admin', 'content_admin']), (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    const idx = schoolStore.db.results.findIndex((r) => r.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Board result record not found.' });

    const existing = schoolStore.db.results[idx];
    const studentsAppeared =
      req.body?.studentsAppeared !== undefined
        ? Math.max(1, Math.min(5000, Math.round(Number(req.body.studentsAppeared) || existing.studentsAppeared)))
        : existing.studentsAppeared;
    const studentsPassed =
      req.body?.studentsPassed !== undefined
        ? Math.max(0, Math.min(studentsAppeared, Math.round(Number(req.body.studentsPassed) || 0)))
        : Math.min(existing.studentsPassed, studentsAppeared);
    const passPercentage = Number(((studentsPassed / studentsAppeared) * 100).toFixed(2));

    const nextStatus =
      req.body?.status !== undefined
        ? resolveRequestedStatus(req.body.status, session.role, false)
        : existing.status;

    const updated: BoardResultRecord = {
      ...existing,
      studentsAppeared,
      studentsPassed,
      passPercentage,
      distinctionCount:
        req.body?.distinctionCount !== undefined
          ? Math.max(0, Math.min(studentsPassed, Math.round(Number(req.body.distinctionCount) || 0)))
          : existing.distinctionCount,
      firstClassCount:
        req.body?.firstClassCount !== undefined
          ? Math.max(0, Math.min(studentsPassed, Math.round(Number(req.body.firstClassCount) || 0)))
          : existing.firstClassCount,
      schoolTopperNote: req.body?.schoolTopperNote
        ? sanitizeBilingual(req.body.schoolTopperNote, 400)
        : existing.schoolTopperNote,
      verificationStatus: VALID_VERIFICATION.includes(req.body?.verificationStatus)
        ? (req.body.verificationStatus as VerificationStatus)
        : existing.verificationStatus,
      status: nextStatus,
      isSampleData: req.body?.verificationStatus === 'verified' ? false : existing.isSampleData,
      updatedAt: new Date().toISOString(),
    };

    schoolStore.db.results[idx] = updated;
    schoolStore.appendAudit({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'UPDATE_BOARD_RESULT',
      entityType: 'result',
      entityId: updated.id,
      summary: `Updated ${updated.academicYear} ${updated.grade} (${updated.stream}) — ${updated.verificationStatus}/${updated.status}`,
    });

    res.json(updated);
  });

  app.delete('/api/admin/results/:id', requireAuth(['super_admin', 'content_admin']), (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    const idx = schoolStore.db.results.findIndex((r) => r.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Board result record not found.' });
    const [removed] = schoolStore.db.results.splice(idx, 1);
    schoolStore.appendAudit({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'DELETE_BOARD_RESULT',
      entityType: 'result',
      entityId: removed.id,
      summary: `Deleted board result ${removed.academicYear} ${removed.grade} (${removed.stream})`,
    });
    res.json({ ok: true });
  });

  // --- Downloadable School Forms CRUD (PDF & Word) ---
  app.post(
    '/api/admin/forms',
    requireAuth(),
    rateLimit('forms-upload', 25, 15 * 60 * 1000),
    async (req: AuthenticatedRequest, res) => {
      const session = req.adminSession!;
      const title = sanitizeBilingual(req.body?.title, 200);
      const description = sanitizeBilingual(req.body?.description, 1200);
      const category: FormCategory = VALID_FORM_CATEGORIES.includes(req.body?.category)
        ? (req.body.category as FormCategory)
        : 'general';
      const academicYear = sanitizeText(req.body?.academicYear, 20) || '2026-27';
      const formCode = sanitizeText(req.body?.formCode, 40) || `SXHS-FRM-${Date.now().toString().slice(-4)}`;
      const fileBase64 = typeof req.body?.fileBase64 === 'string' ? req.body.fileBase64 : '';
      const rawFileName = sanitizeText(req.body?.fileName, 160);
      const externalUrl = sanitizeSafeAssetOrRouteUrl(req.body?.fileUrl);

      if (!title.en) {
        return res.status(400).json({ error: 'English form title is required.' });
      }
      if (!fileBase64 && !externalUrl) {
        return res.status(400).json({ error: 'Please upload a PDF/Word file or provide a valid document URL.' });
      }

      const id = `frm-${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();
      const today = now.slice(0, 10);
      const status = resolveRequestedStatus(req.body?.status, session.role, false);

      let storageDriver: 'static' | 'local' | 'external' | 'r2' = 'external';
      let storageKey: string | null = null;
      let fileUrl = externalUrl || '';
      let fileType: 'pdf' | 'word' | 'other' = 'pdf';
      let fileSizeBytes = 0;
      let fileName = rawFileName || `${slugify(title.en)}.pdf`;

      if (fileBase64) {
        const rawB64 = fileBase64.includes(',') ? fileBase64.split(',')[1] : fileBase64;
        const estimatedBytes = Math.floor((rawB64.length * 3) / 4);
        if (estimatedBytes > MAX_DOCUMENT_UPLOAD_BYTES) {
          return res.status(413).json({ error: 'Document exceeds the 10 MB upload limit.' });
        }
        const buffer = Buffer.from(rawB64, 'base64');
        const check = validateDocumentBuffer(buffer, rawFileName);
        if (!check.valid || !check.mimeType || !check.fileType) {
          return res.status(400).json({ error: check.error || 'Invalid document file.' });
        }

        const saved = await storage.saveDocument({
          prefix: 'school-forms',
          buffer,
          mimeType: check.mimeType,
        });
        storageDriver = 'local';
        storageKey = saved.storageKey;
        fileUrl = `/api/documents/${id}`;
        fileType = check.fileType;
        fileSizeBytes = saved.sizeBytes;
        fileName = rawFileName || `${slugify(title.en)}.${check.ext || 'pdf'}`;
      } else if (externalUrl) {
        const lower = externalUrl.toLowerCase();
        if (lower.endsWith('.doc') || lower.endsWith('.docx')) fileType = 'word';
        else if (lower.endsWith('.pdf')) fileType = 'pdf';
        else fileType = req.body?.fileType === 'word' ? 'word' : 'pdf';
        storageDriver = externalUrl.startsWith('/assets/') ? 'static' : 'external';
        fileName = rawFileName || externalUrl.split('/').pop() || `${slugify(title.en)}.pdf`;
      }

      const record: SchoolFormRecord = {
        id,
        title,
        description,
        category,
        academicYear,
        formCode,
        fileName,
        fileUrl,
        fileType,
        fileSizeBytes,
        storageDriver,
        storageKey,
        status,
        updatedDate: today,
        createdAt: now,
        updatedAt: now,
      };

      if (!Array.isArray(schoolStore.db.forms)) {
        schoolStore.db.forms = [];
      }
      schoolStore.db.forms.unshift(record);
      schoolStore.appendAudit({
        actorEmail: session.email,
        actorRole: session.role,
        action: 'CREATE_FORM',
        entityType: 'form',
        entityId: record.id,
        summary: `Added downloadable form "${record.title.en}" (${record.formCode})`,
      });

      res.status(201).json(record);
    },
  );

  app.put('/api/admin/forms/:id', requireAuth(['super_admin', 'content_admin']), (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    const idx = (schoolStore.db.forms || []).findIndex((f) => f.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Form record not found.' });

    const existing = schoolStore.db.forms[idx];
    const nextStatus =
      req.body?.status !== undefined
        ? resolveRequestedStatus(req.body.status, session.role, false)
        : existing.status;

    const updated: SchoolFormRecord = {
      ...existing,
      title: req.body?.title ? sanitizeBilingual(req.body.title, 200) : existing.title,
      description: req.body?.description ? sanitizeBilingual(req.body.description, 1200) : existing.description,
      category: VALID_FORM_CATEGORIES.includes(req.body?.category) ? req.body.category : existing.category,
      academicYear: req.body?.academicYear ? sanitizeText(req.body.academicYear, 20) : existing.academicYear,
      formCode: req.body?.formCode ? sanitizeText(req.body.formCode, 40) : existing.formCode,
      status: nextStatus,
      updatedDate: new Date().toISOString().slice(0, 10),
      updatedAt: new Date().toISOString(),
    };

    schoolStore.db.forms[idx] = updated;
    schoolStore.appendAudit({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'UPDATE_FORM',
      entityType: 'form',
      entityId: updated.id,
      summary: `Updated form "${updated.title.en}" (${updated.status})`,
    });
    res.json(updated);
  });

  app.delete('/api/admin/forms/:id', requireAuth(['super_admin', 'content_admin']), async (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    const idx = (schoolStore.db.forms || []).findIndex((f) => f.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Form record not found.' });
    const [removed] = schoolStore.db.forms.splice(idx, 1);
    if (removed.storageDriver === 'local' && removed.storageKey) {
      await storage.deleteDocument(removed.storageKey);
    }
    schoolStore.appendAudit({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'DELETE_FORM',
      entityType: 'form',
      entityId: removed.id,
      summary: `Deleted form "${removed.title.en}" (${removed.formCode})`,
    });
    res.json({ ok: true });
  });

  // Upload image or PDF/Word document specifically for the Welcome Popup modal
  app.post(
    '/api/admin/popup/upload',
    requireAuth(['super_admin', 'content_admin']),
    rateLimit('popup-upload', 20, 15 * 60 * 1000),
    async (req: AuthenticatedRequest, res) => {
      const session = req.adminSession!;
      const kind = req.body?.kind === 'document' ? 'document' : 'image';
      const dataBase64 = typeof req.body?.dataBase64 === 'string' ? req.body.dataBase64 : '';
      const fileName = sanitizeText(req.body?.fileName, 160);
      const declaredMime = sanitizeText(req.body?.mimeType, 80).toLowerCase();

      if (!dataBase64) {
        return res.status(400).json({ error: 'File payload is required.' });
      }
      const rawB64 = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
      const buffer = Buffer.from(rawB64, 'base64');

      if (kind === 'image') {
        const check = validateImageBuffer(buffer, declaredMime);
        if (!check.valid || !check.mimeType) {
          return res.status(400).json({ error: check.error || 'Invalid popup image.' });
        }
        const saved = await storage.saveImage({
          prefix: 'school-popup',
          buffer,
          mimeType: check.mimeType,
        });
        // Copy/rename key or serve via dedicated /api/media route? Let's serve via /api/documents/popimg-...
        const ext = check.mimeType === 'image/png' ? 'png' : check.mimeType === 'image/webp' ? 'webp' : 'jpg';
        const imgId = `popimg-${crypto.randomUUID().slice(0, 8)}.${ext}`;
        const readBack = await storage.readImage(saved.optimizedKey);
        if (!readBack) {
          return res.status(500).json({ error: 'Could not read saved popup image.' });
        }
        await storage.deleteImage(saved.originalKey);
        await storage.deleteImage(saved.optimizedKey);
        // Save under school-popup/optimized/<imgId>
        const targetPath = path.resolve(LOCAL_UPLOAD_DIR, 'school-popup', 'optimized', imgId);
        const fsMod = await import('fs');
        fsMod.mkdirSync(path.dirname(targetPath), { recursive: true });
        await fsMod.promises.writeFile(targetPath, readBack.buffer);

        schoolStore.appendAudit({
          actorEmail: session.email,
          actorRole: session.role,
          action: 'UPLOAD_POPUP_IMAGE',
          entityType: 'settings',
          entityId: imgId,
          summary: `Uploaded welcome popup banner image (${imgId})`,
        });
        return res.status(201).json({ url: `/api/documents/${imgId}`, fileType: 'image', fileName });
      }

      const check = validateDocumentBuffer(buffer, fileName);
      if (!check.valid || !check.mimeType || !check.fileType || !check.ext) {
        return res.status(400).json({ error: check.error || 'Invalid PDF or Word file.' });
      }
      const docId = `pop-${crypto.randomUUID().slice(0, 8)}.${check.ext}`;
      const targetPath = path.resolve(LOCAL_UPLOAD_DIR, 'school-popup', docId);
      const fsMod = await import('fs');
      fsMod.mkdirSync(path.dirname(targetPath), { recursive: true });
      await fsMod.promises.writeFile(targetPath, buffer);

      schoolStore.appendAudit({
        actorEmail: session.email,
        actorRole: session.role,
        action: 'UPLOAD_POPUP_DOCUMENT',
        entityType: 'settings',
        entityId: docId,
        summary: `Uploaded welcome popup ${check.fileType.toUpperCase()} document (${docId})`,
      });
      return res.status(201).json({
        url: `/api/documents/${docId}`,
        fileType: check.fileType,
        fileName: fileName || docId,
      });
    },
  );

  // --- Staff Directory CRUD & Approval ---
  app.post('/api/admin/staff', requireAuth(), (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    const fullName = sanitizeBilingual(req.body?.fullName, 160);
    const designation = sanitizeBilingual(req.body?.designation, 160);
    const department = sanitizeBilingual(req.body?.department, 160);

    if (!fullName.en || !designation.en) {
      return res.status(400).json({ error: 'Staff English name and designation are required.' });
    }

    const canApprove = session.role === 'super_admin' || session.role === 'content_admin';
    const status = resolveRequestedStatus(req.body?.status, session.role, true);
    const approvalStatus = canApprove && status === 'published' ? 'approved' : 'pending';
    const qualifications = Array.isArray(req.body?.qualifications)
      ? req.body.qualifications.map((q: unknown) => sanitizeText(q, 120)).filter(Boolean)
      : [];
    const qualificationsVerified = canApprove && Boolean(req.body?.qualificationsVerified) && qualifications.length > 0;

    const now = new Date().toISOString();
    const id = `stf-${crypto.randomUUID().slice(0, 8)}`;

    const profile: StaffProfile = {
      id,
      slug: `${slugify(fullName.en)}-${id.slice(-4)}`,
      fullName,
      designation,
      department: department.en ? department : { en: 'Faculty', gu: 'શિક્ષકગણ' },
      subjectsTaught: Array.isArray(req.body?.subjectsTaught)
        ? req.body.subjectsTaught.map((s: unknown) => sanitizeBilingual(s, 80)).filter((s: BilingualText) => s.en)
        : [],
      qualifications,
      qualificationsVerified,
      certifications: Array.isArray(req.body?.certifications)
        ? req.body.certifications.map((c: unknown) => sanitizeText(c, 120)).filter(Boolean)
        : [],
      areasOfExpertise: Array.isArray(req.body?.areasOfExpertise)
        ? req.body.areasOfExpertise.map((e: unknown) => sanitizeBilingual(e, 100)).filter((e: BilingualText) => e.en)
        : [],
      yearsOfExperience:
        typeof req.body?.yearsOfExperience === 'number' && req.body.yearsOfExperience >= 0 && req.body.yearsOfExperience <= 60
          ? req.body.yearsOfExperience
          : null,
      biography: sanitizeBilingual(req.body?.biography, 2500),
      achievements: Array.isArray(req.body?.achievements)
        ? req.body.achievements.map((a: unknown) => sanitizeBilingual(a, 240)).filter((a: BilingualText) => a.en)
        : [],
      photoMediaId: sanitizeText(req.body?.photoMediaId, 80) || null,
      publicContactEmail: sanitizeText(req.body?.publicContactEmail, 160) || null,
      contactApprovedForPublic: canApprove && Boolean(req.body?.contactApprovedForPublic),
      employmentStatus:
        req.body?.employmentStatus === 'retired' || req.body?.employmentStatus === 'visiting'
          ? req.body.employmentStatus
          : 'active',
      displayOrder: Number(req.body?.displayOrder) || 50,
      approvalStatus,
      status,
      isPlaceholderTemplate: false,
      createdAt: now,
      updatedAt: now,
    };

    schoolStore.db.staff.push(profile);
    schoolStore.appendAudit({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'CREATE_STAFF',
      entityType: 'staff',
      entityId: profile.id,
      summary: `Created staff profile "${profile.fullName.en}" (${profile.status}/${profile.approvalStatus})`,
    });

    res.status(201).json(profile);
  });

  app.put('/api/admin/staff/:id', requireAuth(), (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    const idx = schoolStore.db.staff.findIndex((s) => s.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Staff profile not found.' });

    const existing = schoolStore.db.staff[idx];
    const canApprove = session.role === 'super_admin' || session.role === 'content_admin';
    const nextStatus =
      req.body?.status !== undefined
        ? resolveRequestedStatus(req.body.status, session.role, true)
        : existing.status;

    let nextApproval = existing.approvalStatus;
    if (canApprove && (req.body?.approvalStatus === 'approved' || nextStatus === 'published')) {
      nextApproval = 'approved';
    } else if (canApprove && req.body?.approvalStatus === 'rejected') {
      nextApproval = 'rejected';
    } else if (!canApprove) {
      nextApproval = 'pending';
    }

    const updated: StaffProfile = {
      ...existing,
      fullName: req.body?.fullName ? sanitizeBilingual(req.body.fullName, 160) : existing.fullName,
      designation: req.body?.designation ? sanitizeBilingual(req.body.designation, 160) : existing.designation,
      department: req.body?.department ? sanitizeBilingual(req.body.department, 160) : existing.department,
      biography: req.body?.biography ? sanitizeBilingual(req.body.biography, 2500) : existing.biography,
      qualifications: Array.isArray(req.body?.qualifications)
        ? req.body.qualifications.map((q: unknown) => sanitizeText(q, 120)).filter(Boolean)
        : existing.qualifications,
      qualificationsVerified:
        canApprove && req.body?.qualificationsVerified !== undefined
          ? Boolean(req.body.qualificationsVerified)
          : existing.qualificationsVerified,
      yearsOfExperience:
        req.body?.yearsOfExperience !== undefined
          ? typeof req.body.yearsOfExperience === 'number'
            ? req.body.yearsOfExperience
            : null
          : existing.yearsOfExperience,
      contactApprovedForPublic:
        canApprove && req.body?.contactApprovedForPublic !== undefined
          ? Boolean(req.body.contactApprovedForPublic)
          : existing.contactApprovedForPublic,
      publicContactEmail:
        req.body?.publicContactEmail !== undefined
          ? sanitizeText(req.body.publicContactEmail, 160) || null
          : existing.publicContactEmail,
      approvalStatus: nextApproval,
      status: nextStatus,
      isPlaceholderTemplate: false,
      updatedAt: new Date().toISOString(),
    };

    schoolStore.db.staff[idx] = updated;
    schoolStore.appendAudit({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'UPDATE_STAFF',
      entityType: 'staff',
      entityId: updated.id,
      summary: `Updated staff profile "${updated.fullName.en}" (${updated.status}/${updated.approvalStatus})`,
    });

    res.json(updated);
  });

  app.delete('/api/admin/staff/:id', requireAuth(['super_admin', 'content_admin']), (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    const idx = schoolStore.db.staff.findIndex((s) => s.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Staff profile not found.' });
    const [removed] = schoolStore.db.staff.splice(idx, 1);
    schoolStore.appendAudit({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'DELETE_STAFF',
      entityType: 'staff',
      entityId: removed.id,
      summary: `Removed staff profile "${removed.fullName.en}"`,
    });
    res.json({ ok: true });
  });

  // --- School Settings (super_admin & content_admin only) ---
  app.put('/api/admin/settings', requireAuth(['super_admin', 'content_admin']), (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    const current = schoolStore.db.settings;
    const body = req.body || {};

    const nextLat = Number(body.coordinates?.lat);
    const nextLng = Number(body.coordinates?.lng);
    const nextGoogleMapsUrl =
      body.coordinates?.googleMapsUrl !== undefined
        ? sanitizeOptionalUrl(body.coordinates.googleMapsUrl) || current.coordinates.googleMapsUrl
        : current.coordinates.googleMapsUrl;

    const nextSettings = {
      ...current,
      name: body.name ? sanitizeBilingual(body.name, 160) : current.name,
      shortName: body.shortName ? sanitizeBilingual(body.shortName, 120) : current.shortName,
      tagline: body.tagline ? sanitizeBilingual(body.tagline, 300) : current.tagline,
      themePaletteId: isValidPaletteId(body.themePaletteId)
        ? body.themePaletteId
        : current.themePaletteId,
      address: body.address ? sanitizeBilingual(body.address, 360) : current.address,
      coordinates: {
        lat: Number.isFinite(nextLat) && nextLat >= -90 && nextLat <= 90 ? nextLat : current.coordinates.lat,
        lng: Number.isFinite(nextLng) && nextLng >= -180 && nextLng <= 180 ? nextLng : current.coordinates.lng,
        googleMapsUrl: nextGoogleMapsUrl,
      },
      contact: {
        ...current.contact,
        phone: body.contact?.phone !== undefined ? sanitizeText(body.contact.phone, 40) || null : current.contact.phone,
        email: body.contact?.email !== undefined ? sanitizeText(body.contact.email, 160) || null : current.contact.email,
        officeHours:
          body.contact?.officeHours !== undefined
            ? body.contact.officeHours && (body.contact.officeHours.en || body.contact.officeHours.gu)
              ? sanitizeBilingual(body.contact.officeHours, 200)
              : null
            : current.contact.officeHours,
        phoneStatus: body.contact?.phone ? ('verified' as VerificationStatus) : 'pending_school_confirmation',
        emailStatus: body.contact?.email ? ('verified' as VerificationStatus) : 'pending_school_confirmation',
        officeHoursStatus:
          body.contact?.officeHours?.en ? ('verified' as VerificationStatus) : 'pending_school_confirmation',
      },
      identity: {
        ...current.identity,
        officialEndorsementStatus:
          session.role === 'super_admin' && body.identity?.officialEndorsementStatus === 'officially_endorsed'
            ? ('officially_endorsed' as const)
            : body.identity?.officialEndorsementStatus === 'draft_volunteer_portal'
              ? ('draft_volunteer_portal' as const)
              : current.identity.officialEndorsementStatus,
      },
      about: {
        ...current.about,
        introduction: body.about?.introduction ? sanitizeBilingual(body.about.introduction, 3000) : current.about.introduction,
        history: body.about?.history ? sanitizeBilingual(body.about.history, 4000) : current.about.history,
        mission: body.about?.mission ? sanitizeBilingual(body.about.mission, 2000) : current.about.mission,
        vision: body.about?.vision ? sanitizeBilingual(body.about.vision, 2000) : current.about.vision,
        leadershipMessageApproved:
          body.about?.leadershipMessageApproved !== undefined
            ? Boolean(body.about.leadershipMessageApproved)
            : current.about.leadershipMessageApproved,
        leadershipMessage: body.about?.leadershipMessage
          ? sanitizeBilingual(body.about.leadershipMessage, 3000)
          : current.about.leadershipMessage,
        leadershipAuthor: body.about?.leadershipAuthor
          ? sanitizeBilingual(body.about.leadershipAuthor, 200)
          : current.about.leadershipAuthor,
      },
      announcementTicker: body.announcementTicker
        ? {
            enabled: Boolean(body.announcementTicker.enabled),
            label: sanitizeBilingual(body.announcementTicker.label, 80),
            message: sanitizeBilingual(body.announcementTicker.message, 500),
            backgroundColor: sanitizeHexColor(
              body.announcementTicker.backgroundColor,
              current.announcementTicker.backgroundColor,
            ),
            textColor: sanitizeHexColor(
              body.announcementTicker.textColor,
              current.announcementTicker.textColor,
            ),
            fontSizePx: Math.min(
              24,
              Math.max(12, Math.round(Number(body.announcementTicker.fontSizePx) || current.announcementTicker.fontSizePx || 15)),
            ),
            speedSeconds: Math.min(
              60,
              Math.max(10, Math.round(Number(body.announcementTicker.speedSeconds) || current.announcementTicker.speedSeconds || 26)),
            ),
            linkUrl: sanitizeSafeAssetOrRouteUrl(body.announcementTicker.linkUrl),
          }
        : current.announcementTicker,
      welcomePopup: body.welcomePopup
        ? {
            enabled: Boolean(body.welcomePopup.enabled),
            contentType: body.welcomePopup.contentType === 'document' ? ('document' as const) : ('image' as const),
            title: sanitizeBilingual(body.welcomePopup.title, 200),
            description: sanitizeBilingual(body.welcomePopup.description, 1200),
            imageUrl: sanitizeSafeAssetOrRouteUrl(body.welcomePopup.imageUrl),
            documentUrl: sanitizeSafeAssetOrRouteUrl(body.welcomePopup.documentUrl),
            documentLabel: sanitizeBilingual(body.welcomePopup.documentLabel, 200),
            documentType:
              body.welcomePopup.documentType === 'word'
                ? ('word' as const)
                : body.welcomePopup.documentType === 'other'
                  ? ('other' as const)
                  : ('pdf' as const),
            ctaLabel: sanitizeBilingual(body.welcomePopup.ctaLabel, 100),
            ctaUrl: sanitizeSafeAssetOrRouteUrl(body.welcomePopup.ctaUrl),
          }
        : current.welcomePopup,
      updatedAt: new Date().toISOString(),
    };

    schoolStore.db.settings = nextSettings;
    schoolStore.appendAudit({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'UPDATE_SETTINGS',
      entityType: 'settings',
      entityId: nextSettings.id,
      summary: 'Updated school settings, homepage news ticker, or welcome popup modal',
    });

    res.json(nextSettings);
  });

  // --- Admin User Management (super_admin ONLY) ---
  app.post('/api/admin/users', requireAuth(['super_admin']), (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    const email = sanitizeText(req.body?.email, 160).toLowerCase();
    const displayName = sanitizeText(req.body?.displayName, 120);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role: AdminRole =
      req.body?.role === 'super_admin' || req.body?.role === 'content_admin' || req.body?.role === 'editor'
        ? req.body.role
        : 'editor';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Valid email is required.' });
    }
    if (!displayName || password.length < 10) {
      return res.status(400).json({ error: 'Display name and a password of at least 10 characters are required.' });
    }
    if (schoolStore.db.users.some((u) => u.email === email)) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const { hash, salt } = hashPassword(password);
    const now = new Date().toISOString();
    const user: StoredAdminUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      email,
      displayName,
      role,
      passwordHash: hash,
      passwordSalt: salt,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };

    schoolStore.db.users.push(user);
    schoolStore.appendAudit({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'CREATE_ADMIN_USER',
      entityType: 'auth',
      entityId: user.id,
      summary: `Added ${user.role} account for ${user.email}`,
    });

    res.status(201).json(toPublicUser(user));
  });

  app.delete('/api/admin/users/:id', requireAuth(['super_admin']), (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    if (req.params.id === session.userId) {
      return res.status(400).json({ error: 'You cannot delete your own active session account.' });
    }
    const idx = schoolStore.db.users.findIndex((u) => u.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Account not found.' });
    const [removed] = schoolStore.db.users.splice(idx, 1);
    schoolStore.appendAudit({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'DELETE_ADMIN_USER',
      entityType: 'auth',
      entityId: removed.id,
      summary: `Removed admin account ${removed.email} (${removed.role})`,
    });
    res.json({ ok: true });
  });

  // --- Contact Inquiries ---
  app.put('/api/admin/inquiries/:id', requireAuth(['super_admin', 'content_admin']), (req: AuthenticatedRequest, res) => {
    const session = req.adminSession!;
    const item = schoolStore.db.contactSubmissions.find((c) => c.id === req.params.id);
    if (!item) return res.status(404).json({ error: 'Inquiry not found.' });
    item.status = req.body?.status === 'reviewed' ? 'reviewed' : 'new';
    schoolStore.appendAudit({
      actorEmail: session.email,
      actorRole: session.role,
      action: 'REVIEW_INQUIRY',
      entityType: 'contact',
      entityId: item.id,
      summary: `Marked contact inquiry from ${item.senderName} as ${item.status}`,
    });
    res.json(item);
  });

  // -------------------------------------------------------------------------
  // VITE DEV MIDDLEWARE / STATIC PRODUCTION DIST
  // -------------------------------------------------------------------------
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`St. Xavier's High School Gamdi-Anand server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
