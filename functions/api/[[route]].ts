/**
 * Cloudflare Pages Functions Production API (/functions/api/[[route]].ts)
 *
 * Bridges the full REST contract used by the React SPA & Admin CMS onto:
 *  - Cloudflare D1 (`env.DB`, database `sxhs-gamdi-db`) using strictly parameterized queries
 *  - Optional Cloudflare R2 (`env.MEDIA_BUCKET`) — app builds and runs without R2 configured
 *  - Server-side Web Crypto auth (HMAC-SHA256 sessions + PBKDF2-SHA256 passwords + Cloudflare Access RS256 JWT)
 *    failing CLOSED when production auth secrets are not configured
 *
 * Executed by Cloudflare Pages Functions (Workers runtime — zero Node.js built-ins).
 */

import {
  getAuthConfigStatus,
  hashPasswordWeb,
  resolveRequestSession,
  signSessionTokenWeb,
  StoredD1AdminUser,
  timingSafeStringMatch,
  toPublicUserFromRow,
  VerifiedSession,
  verifyPasswordWeb,
} from '../../cloudflare/auth';
import {
  appendAuditLog,
  ensureD1Schema,
  ensureD1Seeded,
  getPublicSitePayload,
  getSchoolSettings,
  isMissingTableError,
  mapAlbumRow,
  mapAuditRow,
  mapContactRow,
  mapEventRow,
  mapFormRow,
  mapMediaRow,
  mapNoticeRow,
  mapResultRow,
  mapStaffRow,
  mapVideoRow,
} from '../../cloudflare/d1';
import {
  buildSchoolMediaPrefix,
  decodeBase64ToBytes,
  estimateBase64Bytes,
  MAX_DOCUMENT_UPLOAD_BYTES,
  MAX_IMAGE_UPLOAD_BYTES,
  stripJpegExifBytes,
  validateDocumentBytes,
  validateImageBytes,
} from '../../cloudflare/media';
import { CloudflareEnv, PagesFunctionContext } from '../../cloudflare/types';
import { isValidPaletteId } from '../../src/lib/palettes';
import { parseYouTubeInput } from '../../src/lib/youtube';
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
  SchoolDayStatus,
  SchoolEvent,
  SchoolFormRecord,
  StaffProfile,
  VerificationStatus,
  VideoRecord,
} from '../../src/types/content';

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

const R2_OPTIONAL_UPLOAD_MSG =
  'Direct binary file uploads require an optional Cloudflare R2 bucket (MEDIA_BUCKET). You can continue managing events, notices, albums, YouTube videos, board results, settings, staff, and URL-linked forms in D1 without R2.';

function jsonResponse(body: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Cache-Control': 'no-store',
      ...(extraHeaders || {}),
    },
  });
}

async function readJsonBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const parsed = await request.json();
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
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
  if (
    trimmed.startsWith('/') &&
    !trimmed.startsWith('//') &&
    !trimmed.includes('..') &&
    !trimmed.includes('\0')
  ) {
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

function resolveRequestedStatus(
  requested: unknown,
  role: AdminRole,
  requireApprovalForEditor = false,
): PublicationStatus {
  const candidate = VALID_STATUSES.includes(requested as PublicationStatus)
    ? (requested as PublicationStatus)
    : 'draft';
  if (role === 'editor' && (requireApprovalForEditor || candidate === 'published')) {
    return candidate === 'draft' ? 'draft' : 'pending_approval';
  }
  return candidate;
}

async function requireRole(
  request: Request,
  env: CloudflareEnv,
  allowedRoles?: AdminRole[],
): Promise<{ session: VerifiedSession } | { response: Response }> {
  const authCfg = getAuthConfigStatus(env);
  if (!authCfg.prodAuthEnabled) {
    return { response: jsonResponse({ error: authCfg.disabledReason }, 503) };
  }
  const session = await resolveRequestSession(request, env, env.DB);
  if (!session) {
    return { response: jsonResponse({ error: 'Authentication required.' }, 401) };
  }
  if (allowedRoles && !allowedRoles.includes(session.role)) {
    return { response: jsonResponse({ error: 'Insufficient permissions for this action.' }, 403) };
  }
  return { session };
}

export async function onRequest(context: PagesFunctionContext): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const pathname = url.pathname;
  const method = request.method.toUpperCase();

  try {
    // Reject cross-origin mutating requests (no wildcard CORS on API endpoints)
    if (method === 'OPTIONS') {
      return jsonResponse({ error: 'Cross-origin preflight requests are not permitted.' }, 405);
    }
    if (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') {
      const originHeader = request.headers.get('Origin');
      if (originHeader) {
        let parsedOrigin: URL | null = null;
        try {
          parsedOrigin = new URL(originHeader);
        } catch {
          parsedOrigin = null;
        }
        if (!parsedOrigin || parsedOrigin.origin !== url.origin) {
          return jsonResponse({ error: 'Cross-origin write requests are forbidden.' }, 403);
        }
      }
    }

    // Non-destructively ensure all required D1 tables and indexes exist (cached per isolate)
    if (env.DB) {
      await ensureD1Schema(env.DB);
    }

    // -----------------------------------------------------------------------
    // 1. PUBLIC API
    // -----------------------------------------------------------------------

    if (method === 'GET' && pathname === '/api/public/site') {
      if (!env.DB) {
        return jsonResponse({ error: 'Cloudflare D1 binding (DB) is not configured.' }, 503);
      }
      await ensureD1Seeded(env.DB);
      const payload = await getPublicSitePayload(env.DB);
      return jsonResponse(payload, 200, { 'Cache-Control': 'no-store' });
    }

    if (method === 'POST' && pathname === '/api/contact') {
      if (!env.DB) {
        return jsonResponse({ error: 'Cloudflare D1 binding (DB) is not configured.' }, 503);
      }
      const body = await readJsonBody(request);
      if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

      const senderName = sanitizeText(body.senderName, 120);
      const senderEmail = sanitizeText(body.senderEmail, 160);
      const senderPhone = sanitizeText(body.senderPhone, 30);
      const subject = sanitizeText(body.subject, 160);
      const message = sanitizeText(body.message, 2500);

      if (!senderName || !senderEmail || !subject || !message) {
        return jsonResponse({ error: 'Please fill in all required fields.' }, 400);
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail)) {
        return jsonResponse({ error: 'Please provide a valid email address.' }, 400);
      }

      const id = `inq-${crypto.randomUUID().slice(0, 8)}`;
      const createdAt = new Date().toISOString();
      await env.DB.prepare(
        `INSERT INTO contact_submissions (id, sender_name, sender_email, sender_phone, subject, message, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'new', ?)`,
      )
        .bind(id, senderName, senderEmail, senderPhone || null, subject, message, createdAt)
        .run();

      return jsonResponse({ ok: true, id }, 201);
    }

    // Serve media assets (R2 optional — static school photos are served directly from /assets/)
    if (method === 'GET' && pathname.startsWith('/api/media/')) {
      if (!env.DB) {
        return jsonResponse({ error: 'Cloudflare D1 binding (DB) is not configured.' }, 503);
      }
      const mediaId = sanitizeText(pathname.slice('/api/media/'.length).split('/')[0], 120);
      if (!mediaId) return jsonResponse({ error: 'Media asset not found.' }, 404);

      const row = await env.DB.prepare(
        `SELECT id, optimized_key, original_key, storage_driver, public_url, mime_type, approval_status, status, album_id
         FROM media_assets WHERE id = ? LIMIT 1`,
      )
        .bind(mediaId)
        .first<{
          id: string;
          optimized_key: string;
          original_key: string;
          storage_driver: string;
          public_url: string | null;
          mime_type: string;
          approval_status: string;
          status: string;
          album_id: string | null;
        }>();

      if (!row || row.storage_driver === 'placeholder') {
        return jsonResponse({ error: 'Media asset not found.' }, 404);
      }

      const session = await resolveRequestSession(request, env, env.DB);
      const isPublishedPublic = row.status === 'published' && row.approval_status === 'approved';
      if (!isPublishedPublic && !session) {
        return jsonResponse(
          { error: 'Unpublished media is restricted to authorized administrators.' },
          403,
        );
      }

      const wantsOriginal = url.searchParams.get('variant') === 'original';
      let targetKey = row.optimized_key;

      if (wantsOriginal) {
        let originalAllowedPublic = false;
        if (isPublishedPublic && row.album_id) {
          const album = await env.DB.prepare(
            `SELECT allow_original_download FROM albums WHERE id = ? LIMIT 1`,
          )
            .bind(row.album_id)
            .first<{ allow_original_download: number }>();
          originalAllowedPublic = Boolean(album && album.allow_original_download === 1);
        }
        if (!originalAllowedPublic && !session) {
          return jsonResponse(
            { error: 'Original image download is not authorized for this album.' },
            403,
          );
        }
        targetKey = row.original_key;
      }

      if (row.storage_driver === 'static' && row.public_url) {
        const redirectTarget = row.public_url.startsWith('/')
          ? new URL(row.public_url, url.origin).toString()
          : row.public_url;
        return Response.redirect(redirectTarget, 302);
      }

      if (!env.MEDIA_BUCKET) {
        return jsonResponse(
          { error: 'R2 media storage (MEDIA_BUCKET) is not configured on this deployment.' },
          503,
        );
      }

      const obj = await env.MEDIA_BUCKET.get(targetKey);
      if (!obj) {
        return jsonResponse({ error: 'Media binary unavailable.' }, 404);
      }

      const contentType = obj.httpMetadata?.contentType || row.mime_type || 'image/jpeg';
      const headers: Record<string, string> = {
        'Content-Type': contentType,
        'Cache-Control': isPublishedPublic ? 'public, max-age=86400' : 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      };
      if (wantsOriginal) {
        headers['Content-Disposition'] = `attachment; filename="${row.id}.${contentType.split('/')[1] || 'jpg'}"`;
      }
      return new Response(obj.body, { status: 200, headers });
    }

    // Serve uploaded PDF/Word documents or popup media from optional R2
    if (method === 'GET' && pathname.startsWith('/api/documents/')) {
      const docId = sanitizeText(pathname.slice('/api/documents/'.length).split('/')[0], 120);
      if (!docId) return jsonResponse({ error: 'Document not found.' }, 404);

      if (env.DB) {
        const formRow = await env.DB.prepare(
          `SELECT id, file_name, file_url, storage_driver, storage_key, status FROM school_forms WHERE id = ? LIMIT 1`,
        )
          .bind(docId)
          .first<{
            id: string;
            file_name: string;
            file_url: string;
            storage_driver: string;
            storage_key: string | null;
            status: string;
          }>();

        if (formRow) {
          const session = await resolveRequestSession(request, env, env.DB);
          if (formRow.status !== 'published' && !session) {
            return jsonResponse(
              { error: 'Unpublished form is restricted to authorized administrators.' },
              403,
            );
          }
          if (formRow.storage_driver === 'static' && formRow.file_url) {
            return Response.redirect(new URL(formRow.file_url, url.origin).toString(), 302);
          }
          if (!env.MEDIA_BUCKET) {
            return jsonResponse(
              { error: 'R2 document storage (MEDIA_BUCKET) is not configured on this deployment.' },
              503,
            );
          }
          if (!formRow.storage_key) {
            return jsonResponse({ error: 'Document file not found.' }, 404);
          }
          const obj = await env.MEDIA_BUCKET.get(formRow.storage_key);
          if (!obj) return jsonResponse({ error: 'Document binary unavailable.' }, 404);
          const safeName = (formRow.file_name || `${formRow.id}.pdf`).replace(/[^a-zA-Z0-9._-]/g, '_');
          return new Response(obj.body, {
            status: 200,
            headers: {
              'Content-Type': obj.httpMetadata?.contentType || 'application/pdf',
              'Content-Disposition': `inline; filename="${safeName}"`,
              'Cache-Control': 'public, max-age=3600',
              'X-Content-Type-Options': 'nosniff',
            },
          });
        }
      }

      if (env.MEDIA_BUCKET && /^pop-[a-zA-Z0-9-]+\.(pdf|docx|doc)$/.test(docId)) {
        const obj = await env.MEDIA_BUCKET.get(`school-popup/${docId}`);
        if (obj) {
          return new Response(obj.body, {
            status: 200,
            headers: {
              'Content-Type': obj.httpMetadata?.contentType || 'application/pdf',
              'Content-Disposition': `inline; filename="${docId}"`,
              'Cache-Control': 'public, max-age=3600',
              'X-Content-Type-Options': 'nosniff',
            },
          });
        }
      }

      if (env.MEDIA_BUCKET && /^popimg-[a-zA-Z0-9-]+\.(jpg|png|webp)$/.test(docId)) {
        const obj = await env.MEDIA_BUCKET.get(`school-popup/optimized/${docId}`);
        if (obj) {
          return new Response(obj.body, {
            status: 200,
            headers: {
              'Content-Type': obj.httpMetadata?.contentType || 'image/jpeg',
              'Cache-Control': 'public, max-age=3600',
              'X-Content-Type-Options': 'nosniff',
            },
          });
        }
      }

      return jsonResponse({ error: 'Document not found.' }, 404);
    }

    // -----------------------------------------------------------------------
    // 2. AUTHENTICATION API
    // -----------------------------------------------------------------------

    if (method === 'GET' && pathname === '/api/auth/session') {
      const authCfg = getAuthConfigStatus(env);
      const storageMode: AuthSessionState['storageMode'] = env.MEDIA_BUCKET
        ? 'cloudflare_r2'
        : 'r2_unconfigured';
      const databaseMode: AuthSessionState['databaseMode'] = env.DB
        ? 'cloudflare_d1'
        : 'local_json_dev';

      if (!env.DB) {
        const state: AuthSessionState = {
          authenticated: false,
          user: null,
          setupRequired: false,
          envPasscodeConfigured: authCfg.hasEnvSuperAdmin,
          storageMode,
          databaseMode,
          authDisabledReason: 'Cloudflare D1 binding (DB) is not configured.',
        };
        return jsonResponse(state);
      }

      let userCount = 0;
      try {
        const countRow = await env.DB.prepare(`SELECT COUNT(*) AS cnt FROM admin_users`).first<{
          cnt: number;
        }>();
        userCount = Number(countRow?.cnt || 0);
      } catch (err) {
        if (isMissingTableError(err)) {
          const state: AuthSessionState = {
            authenticated: false,
            user: null,
            setupRequired: false,
            envPasscodeConfigured: authCfg.hasEnvSuperAdmin,
            storageMode,
            databaseMode,
            authDisabledReason:
              'D1 tables have not been created yet. Apply migrations with: npx wrangler d1 migrations apply sxhs-gamdi-db --remote',
          };
          return jsonResponse(state);
        }
        throw err;
      }

      if (!authCfg.prodAuthEnabled) {
        const state: AuthSessionState = {
          authenticated: false,
          user: null,
          setupRequired: false,
          envPasscodeConfigured: false,
          storageMode,
          databaseMode,
          authDisabledReason: authCfg.disabledReason,
        };
        return jsonResponse(state);
      }

      const session = await resolveRequestSession(request, env, env.DB);
      const setupRequired =
        authCfg.hasSessionSecret &&
        authCfg.allowPublicSetup &&
        !authCfg.hasEnvSuperAdmin &&
        userCount === 0;

      const noCredentialsConfigured =
        !authCfg.hasCfAccess &&
        !authCfg.hasEnvSuperAdmin &&
        userCount === 0 &&
        !authCfg.allowPublicSetup;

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
        envPasscodeConfigured: authCfg.hasEnvSuperAdmin,
        storageMode,
        databaseMode,
        authDisabledReason: noCredentialsConfigured
          ? 'No administrator account exists in D1 yet. Configure ADMIN_SUPER_EMAIL + ADMIN_SUPER_PASSWORD (or Cloudflare Access) in Cloudflare Pages Secrets before signing in.'
          : null,
      };
      return jsonResponse(state);
    }

    if (method === 'POST' && pathname === '/api/auth/setup') {
      const authCfg = getAuthConfigStatus(env);
      if (!env.DB) {
        return jsonResponse({ error: 'Cloudflare D1 binding (DB) is not configured.' }, 503);
      }
      if (!authCfg.hasSessionSecret) {
        return jsonResponse({ error: authCfg.disabledReason }, 503);
      }
      if (!authCfg.allowPublicSetup || authCfg.hasEnvSuperAdmin) {
        return jsonResponse(
          {
            error:
              'Public first-run administrator setup is disabled in production. Configure ADMIN_SUPER_EMAIL + ADMIN_SUPER_PASSWORD (or Cloudflare Access) in Cloudflare Pages Secrets.',
          },
          409,
        );
      }

      const countRow = await env.DB.prepare(`SELECT COUNT(*) AS cnt FROM admin_users`).first<{
        cnt: number;
      }>();
      if (Number(countRow?.cnt || 0) > 0) {
        return jsonResponse(
          { error: 'Initial administrator setup has already been completed.' },
          409,
        );
      }

      const body = await readJsonBody(request);
      if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

      const email = sanitizeText(body.email, 160).toLowerCase();
      const displayName = sanitizeText(body.displayName, 120);
      const password = typeof body.password === 'string' ? body.password : '';

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonResponse({ error: 'A valid administrator email is required.' }, 400);
      }
      if (!displayName || displayName.length < 2) {
        return jsonResponse({ error: 'Administrator display name is required.' }, 400);
      }
      if (password.length < 10) {
        return jsonResponse({ error: 'Password must be at least 10 characters long.' }, 400);
      }

      const { hash, salt } = await hashPasswordWeb(password);
      const now = new Date().toISOString();
      const id = `usr-${crypto.randomUUID().slice(0, 8)}`;

      // Atomic conditional insert: succeeds only while admin_users table has zero rows
      await env.DB.prepare(
        `INSERT INTO admin_users (id, email, display_name, role, password_hash, password_salt, is_active, created_at, updated_at)
         SELECT ?, ?, ?, 'super_admin', ?, ?, 1, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM admin_users)`,
      )
        .bind(id, email, displayName, hash, salt, now, now)
        .run();

      const inserted = await env.DB.prepare(`SELECT * FROM admin_users WHERE id = ? LIMIT 1`)
        .bind(id)
        .first<StoredD1AdminUser>();

      if (!inserted) {
        return jsonResponse(
          { error: 'Initial administrator setup has already been completed.' },
          409,
        );
      }

      await appendAuditLog(env.DB, {
        actorEmail: inserted.email,
        actorRole: 'super_admin',
        action: 'BOOTSTRAP_SUPER_ADMIN',
        entityType: 'auth',
        entityId: inserted.id,
        summary: `Initial Super Administrator claimed by ${inserted.email}`,
      });

      const token = await signSessionTokenWeb(
        {
          id: inserted.id,
          email: inserted.email,
          displayName: inserted.display_name,
          role: inserted.role,
        },
        env.SESSION_SECRET!.trim(),
      );

      return jsonResponse({ token, user: toPublicUserFromRow(inserted) }, 201);
    }

    if (method === 'POST' && pathname === '/api/auth/login') {
      const authCfg = getAuthConfigStatus(env);
      if (!env.DB) {
        return jsonResponse({ error: 'Cloudflare D1 binding (DB) is not configured.' }, 503);
      }
      if (!authCfg.hasSessionSecret) {
        return jsonResponse({ error: authCfg.disabledReason }, 503);
      }

      const body = await readJsonBody(request);
      if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

      const email = sanitizeText(body.email, 160).toLowerCase();
      const password = typeof body.password === 'string' ? body.password : '';
      if (!email || !password) {
        return jsonResponse({ error: 'Email and password are required.' }, 400);
      }

      // 1. Check server-side Cloudflare Pages Secret Super Admin override first
      if (
        authCfg.hasEnvSuperAdmin &&
        timingSafeStringMatch(email, authCfg.envSuperEmail) &&
        timingSafeStringMatch(password, authCfg.envSuperPassword)
      ) {
        const envUser = {
          id: 'env-super-admin',
          email: authCfg.envSuperEmail,
          displayName: 'Super Administrator',
          role: 'super_admin' as AdminRole,
          createdAt: new Date().toISOString(),
        };
        const token = await signSessionTokenWeb(envUser, env.SESSION_SECRET!.trim());
        await appendAuditLog(env.DB, {
          actorEmail: envUser.email,
          actorRole: 'super_admin',
          action: 'LOGIN',
          entityType: 'auth',
          entityId: envUser.id,
          summary: 'Signed in via configured Cloudflare Pages administrator secret',
        });
        return jsonResponse({ token, user: envUser });
      }

      // 2. Check active D1 admin_users record
      const stored = await env.DB.prepare(
        `SELECT * FROM admin_users WHERE email = ? AND is_active = 1 LIMIT 1`,
      )
        .bind(email)
        .first<StoredD1AdminUser>();

      if (!stored || !(await verifyPasswordWeb(password, stored.password_hash, stored.password_salt))) {
        return jsonResponse({ error: 'Invalid email or password.' }, 401);
      }

      const token = await signSessionTokenWeb(
        {
          id: stored.id,
          email: stored.email,
          displayName: stored.display_name,
          role: stored.role,
        },
        env.SESSION_SECRET!.trim(),
      );

      await appendAuditLog(env.DB, {
        actorEmail: stored.email,
        actorRole: stored.role,
        action: 'LOGIN',
        entityType: 'auth',
        entityId: stored.id,
        summary: `${stored.email} signed in (${stored.role})`,
      });

      return jsonResponse({ token, user: toPublicUserFromRow(stored) });
    }

    if (method === 'POST' && pathname === '/api/auth/logout') {
      const authCheck = await requireRole(request, env);
      if ('response' in authCheck) return authCheck.response;
      if (env.DB) {
        await appendAuditLog(env.DB, {
          actorEmail: authCheck.session.email,
          actorRole: authCheck.session.role,
          action: 'LOGOUT',
          entityType: 'auth',
          entityId: authCheck.session.userId,
          summary: `${authCheck.session.email} signed out`,
        });
      }
      return jsonResponse({ ok: true });
    }

    // -----------------------------------------------------------------------
    // 3. ADMIN API (Server-Side Auth + RBAC + D1 Persistence)
    // -----------------------------------------------------------------------

    if (pathname.startsWith('/api/admin/')) {
      if (!env.DB) {
        return jsonResponse({ error: 'Cloudflare D1 binding (DB) is not configured.' }, 503);
      }
      const db = env.DB;

      // Bootstrap
      if (method === 'GET' && pathname === '/api/admin/bootstrap') {
        const authCheck = await requireRole(request, env);
        if ('response' in authCheck) return authCheck.response;
        const { session } = authCheck;

        await ensureD1Seeded(db);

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
          auditRes,
          inquiriesRes,
          usersRes,
        ] = await Promise.all([
          getSchoolSettings(db),
          db.prepare(`SELECT * FROM events ORDER BY event_date DESC, created_at DESC`).all(),
          db.prepare(`SELECT * FROM albums ORDER BY calendar_year DESC, created_at DESC`).all(),
          db.prepare(`SELECT * FROM media_assets ORDER BY created_at DESC`).all(),
          db
            .prepare(`SELECT * FROM videos ORDER BY COALESCE(published_date, created_at) DESC`)
            .all(),
          db.prepare(`SELECT * FROM staff_profiles ORDER BY display_order ASC, created_at ASC`).all(),
          db.prepare(`SELECT * FROM notices ORDER BY is_pinned DESC, published_date DESC`).all(),
          db.prepare(`SELECT * FROM board_results ORDER BY academic_year DESC, grade ASC`).all(),
          db.prepare(`SELECT * FROM school_forms ORDER BY updated_date DESC, created_at DESC`).all(),
          db.prepare(`SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 100`).all(),
          session.role === 'editor'
            ? Promise.resolve({ results: [] as Record<string, unknown>[] })
            : db.prepare(`SELECT * FROM contact_submissions ORDER BY created_at DESC`).all(),
          session.role === 'super_admin'
            ? db.prepare(`SELECT * FROM admin_users ORDER BY created_at ASC`).all<StoredD1AdminUser>()
            : Promise.resolve({ results: [] as StoredD1AdminUser[] }),
        ]);

        return jsonResponse({
          settings,
          events: eventsRes.results.map(mapEventRow),
          albums: albumsRes.results.map(mapAlbumRow),
          media: mediaRes.results.map(mapMediaRow),
          videos: videosRes.results.map(mapVideoRow),
          staff: staffRes.results.map(mapStaffRow),
          notices: noticesRes.results.map(mapNoticeRow),
          results: resultsRes.results.map(mapResultRow),
          forms: formsRes.results.map(mapFormRow),
          auditLogs: auditRes.results.map(mapAuditRow),
          contactSubmissions: inquiriesRes.results.map(mapContactRow),
          users: usersRes.results.map(toPublicUserFromRow),
        });
      }

      // --- Events CRUD ---
      if (method === 'POST' && pathname === '/api/admin/events') {
        const authCheck = await requireRole(request, env);
        if ('response' in authCheck) return authCheck.response;
        const { session } = authCheck;
        const body = await readJsonBody(request);
        if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

        const title = sanitizeBilingual(body.title, 200);
        const description = sanitizeBilingual(body.description, 4000);
        const venue = sanitizeBilingual(body.venue, 240);
        const eventDate = sanitizeText(body.eventDate, 20);
        const category = VALID_EVENT_CATEGORIES.includes(body.category as EventCategory)
          ? (body.category as EventCategory)
          : 'other';

        if (!title.en || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
          return jsonResponse(
            { error: 'English event title and valid YYYY-MM-DD date are required.' },
            400,
          );
        }

        const rawEndDate = sanitizeText(body.endDate, 20);
        let endDate: string | null = null;
        if (rawEndDate) {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(rawEndDate) || rawEndDate < eventDate) {
            return jsonResponse(
              { error: 'End date must be a valid YYYY-MM-DD date on or after the start date.' },
              400,
            );
          }
          endDate = rawEndDate;
        }

        const defaultSchoolStatus: SchoolDayStatus =
          category === 'holiday' || category === 'vacation' ? 'closed' : 'open';
        const schoolStatus: SchoolDayStatus = VALID_SCHOOL_DAY_STATUSES.includes(
          body.schoolStatus as SchoolDayStatus,
        )
          ? (body.schoolStatus as SchoolDayStatus)
          : defaultSchoolStatus;

        const status = resolveRequestedStatus(body.status, session.role, false);
        const verificationStatus = VALID_VERIFICATION.includes(
          body.verificationStatus as VerificationStatus,
        )
          ? (body.verificationStatus as VerificationStatus)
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
          startTime: sanitizeText(body.startTime, 10) || undefined,
          endTime: sanitizeText(body.endTime, 10) || undefined,
          venue,
          coverMediaId: sanitizeText(body.coverMediaId, 80) || null,
          albumId: sanitizeText(body.albumId, 80) || null,
          videoIds: Array.isArray(body.videoIds)
            ? body.videoIds.filter((v): v is string => typeof v === 'string').slice(0, 12)
            : [],
          attachmentLabel: body.attachmentLabel ? sanitizeBilingual(body.attachmentLabel, 140) : null,
          attachmentUrl: sanitizeOptionalUrl(body.attachmentUrl),
          status,
          verificationStatus,
          isSampleData: false,
          publishedAt: status === 'published' ? now : null,
          createdAt: now,
          updatedAt: now,
        };

        await db
          .prepare(
            `INSERT INTO events (
              id, slug, title_en, title_gu, description_en, description_gu, category,
              event_date, end_date, school_status, start_time, end_time, venue_en, venue_gu,
              cover_media_id, album_id, video_ids_json, attachment_label_json, attachment_url,
              status, verification_status, is_sample_data, published_at, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
          )
          .bind(
            record.id,
            record.slug,
            record.title.en,
            record.title.gu,
            record.description.en,
            record.description.gu,
            record.category,
            record.eventDate,
            record.endDate ?? null,
            record.schoolStatus ?? 'open',
            record.startTime ?? null,
            record.endTime ?? null,
            record.venue.en,
            record.venue.gu,
            record.coverMediaId ?? null,
            record.albumId ?? null,
            JSON.stringify(record.videoIds),
            record.attachmentLabel ? JSON.stringify(record.attachmentLabel) : null,
            record.attachmentUrl ?? null,
            record.status,
            record.verificationStatus,
            record.publishedAt ?? null,
            record.createdAt,
            record.updatedAt,
          )
          .run();

        await appendAuditLog(db, {
          actorEmail: session.email,
          actorRole: session.role,
          action: 'CREATE_EVENT',
          entityType: 'event',
          entityId: record.id,
          summary: `Created ${record.category} "${record.title.en}" (${record.status})`,
        });

        return jsonResponse(record, 201);
      }

      const eventMatch = pathname.match(/^\/api\/admin\/events\/([^/]+)$/);
      if (eventMatch) {
        const eventId = decodeURIComponent(eventMatch[1]);
        if (method === 'PUT') {
          const authCheck = await requireRole(request, env);
          if ('response' in authCheck) return authCheck.response;
          const { session } = authCheck;
          const body = await readJsonBody(request);
          if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

          const existingRow = await db
            .prepare(`SELECT * FROM events WHERE id = ? LIMIT 1`)
            .bind(eventId)
            .first();
          if (!existingRow) return jsonResponse({ error: 'Event not found.' }, 404);
          const existing = mapEventRow(existingRow);

          const title = body.title ? sanitizeBilingual(body.title, 200) : existing.title;
          const eventDate = body.eventDate ? sanitizeText(body.eventDate, 20) : existing.eventDate;
          if (!title.en || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
            return jsonResponse({ error: 'Valid English title and YYYY-MM-DD date are required.' }, 400);
          }

          let nextEndDate: string | null = existing.endDate ?? null;
          if (body.endDate !== undefined) {
            const rawEnd = sanitizeText(body.endDate, 20);
            if (!rawEnd) nextEndDate = null;
            else if (!/^\d{4}-\d{2}-\d{2}$/.test(rawEnd) || rawEnd < eventDate) {
              return jsonResponse({ error: 'End date must be on or after the start date.' }, 400);
            } else {
              nextEndDate = rawEnd;
            }
          }

          const nextCategory: EventCategory = VALID_EVENT_CATEGORIES.includes(
            body.category as EventCategory,
          )
            ? (body.category as EventCategory)
            : existing.category;
          const nextSchoolStatus: SchoolDayStatus = VALID_SCHOOL_DAY_STATUSES.includes(
            body.schoolStatus as SchoolDayStatus,
          )
            ? (body.schoolStatus as SchoolDayStatus)
            : existing.schoolStatus ??
              (nextCategory === 'holiday' || nextCategory === 'vacation' ? 'closed' : 'open');
          const nextStatus =
            body.status !== undefined
              ? resolveRequestedStatus(body.status, session.role, false)
              : existing.status;

          const now = new Date().toISOString();
          const updated: SchoolEvent = {
            ...existing,
            title,
            description: body.description ? sanitizeBilingual(body.description, 4000) : existing.description,
            venue: body.venue ? sanitizeBilingual(body.venue, 240) : existing.venue,
            category: nextCategory,
            eventDate,
            endDate: nextEndDate,
            schoolStatus: nextSchoolStatus,
            startTime:
              body.startTime !== undefined
                ? sanitizeText(body.startTime, 10) || undefined
                : existing.startTime,
            endTime:
              body.endTime !== undefined
                ? sanitizeText(body.endTime, 10) || undefined
                : existing.endTime,
            coverMediaId:
              body.coverMediaId !== undefined
                ? sanitizeText(body.coverMediaId, 80) || null
                : existing.coverMediaId,
            albumId:
              body.albumId !== undefined ? sanitizeText(body.albumId, 80) || null : existing.albumId,
            attachmentUrl:
              body.attachmentUrl !== undefined
                ? sanitizeOptionalUrl(body.attachmentUrl)
                : existing.attachmentUrl,
            status: nextStatus,
            verificationStatus: VALID_VERIFICATION.includes(
              body.verificationStatus as VerificationStatus,
            )
              ? (body.verificationStatus as VerificationStatus)
              : existing.verificationStatus,
            isSampleData: false,
            publishedAt: nextStatus === 'published' ? existing.publishedAt || now : existing.publishedAt,
            updatedAt: now,
          };

          await db
            .prepare(
              `UPDATE events SET
                title_en = ?, title_gu = ?, description_en = ?, description_gu = ?,
                category = ?, event_date = ?, end_date = ?, school_status = ?,
                start_time = ?, end_time = ?, venue_en = ?, venue_gu = ?,
                cover_media_id = ?, album_id = ?, attachment_url = ?, status = ?,
                verification_status = ?, is_sample_data = 0, published_at = ?, updated_at = ?
               WHERE id = ?`,
            )
            .bind(
              updated.title.en,
              updated.title.gu,
              updated.description.en,
              updated.description.gu,
              updated.category,
              updated.eventDate,
              updated.endDate ?? null,
              updated.schoolStatus ?? 'open',
              updated.startTime ?? null,
              updated.endTime ?? null,
              updated.venue.en,
              updated.venue.gu,
              updated.coverMediaId ?? null,
              updated.albumId ?? null,
              updated.attachmentUrl ?? null,
              updated.status,
              updated.verificationStatus,
              updated.publishedAt ?? null,
              updated.updatedAt,
              updated.id,
            )
            .run();

          await appendAuditLog(db, {
            actorEmail: session.email,
            actorRole: session.role,
            action: 'UPDATE_EVENT',
            entityType: 'event',
            entityId: updated.id,
            summary: `Updated event "${updated.title.en}" (${updated.status})`,
          });

          return jsonResponse(updated);
        }

        if (method === 'DELETE') {
          const authCheck = await requireRole(request, env, ['super_admin', 'content_admin']);
          if ('response' in authCheck) return authCheck.response;
          const { session } = authCheck;

          const existingRow = await db
            .prepare(`SELECT id, title_en FROM events WHERE id = ? LIMIT 1`)
            .bind(eventId)
            .first<{ id: string; title_en: string }>();
          if (!existingRow) return jsonResponse({ error: 'Event not found.' }, 404);

          await db.batch([
            db.prepare(`UPDATE albums SET event_id = NULL WHERE event_id = ?`).bind(eventId),
            db.prepare(`UPDATE media_assets SET event_id = NULL WHERE event_id = ?`).bind(eventId),
            db.prepare(`UPDATE videos SET event_id = NULL WHERE event_id = ?`).bind(eventId),
            db.prepare(`DELETE FROM events WHERE id = ?`).bind(eventId),
          ]);
          await appendAuditLog(db, {
            actorEmail: session.email,
            actorRole: session.role,
            action: 'DELETE_EVENT',
            entityType: 'event',
            entityId: existingRow.id,
            summary: `Deleted event "${existingRow.title_en}"`,
          });
          return jsonResponse({ ok: true });
        }
      }

      // --- Notices CRUD ---
      if (method === 'POST' && pathname === '/api/admin/notices') {
        const authCheck = await requireRole(request, env);
        if ('response' in authCheck) return authCheck.response;
        const { session } = authCheck;
        const body = await readJsonBody(request);
        if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

        const title = sanitizeBilingual(body.title, 200);
        const description = sanitizeBilingual(body.description, 4000);
        const publishedDate =
          sanitizeText(body.publishedDate, 20) || new Date().toISOString().slice(0, 10);
        if (!title.en) {
          return jsonResponse({ error: 'English notice title is required.' }, 400);
        }

        const canApprove = session.role === 'super_admin' || session.role === 'content_admin';
        const status = resolveRequestedStatus(body.status, session.role, true);
        const approvalStatus = canApprove && status === 'published' ? 'approved' : 'pending';
        const now = new Date().toISOString();

        const notice: NoticeRecord = {
          id: `not-${crypto.randomUUID().slice(0, 8)}`,
          title,
          description,
          category: VALID_NOTICE_CATEGORIES.includes(body.category as NoticeCategory)
            ? (body.category as NoticeCategory)
            : 'announcement',
          publishedDate,
          expiryDate: sanitizeText(body.expiryDate, 20) || null,
          isPinned: Boolean(body.isPinned),
          attachmentLabel: body.attachmentLabel ? sanitizeBilingual(body.attachmentLabel, 120) : null,
          attachmentUrl: sanitizeOptionalUrl(body.attachmentUrl),
          approvalStatus,
          status,
          verificationStatus: VALID_VERIFICATION.includes(
            body.verificationStatus as VerificationStatus,
          )
            ? (body.verificationStatus as VerificationStatus)
            : 'verified',
          createdAt: now,
          updatedAt: now,
        };

        await db
          .prepare(
            `INSERT INTO notices (
              id, title_en, title_gu, description_en, description_gu, category,
              published_date, expiry_date, is_pinned, attachment_label_json, attachment_url,
              approval_status, status, verification_status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            notice.id,
            notice.title.en,
            notice.title.gu,
            notice.description.en,
            notice.description.gu,
            notice.category,
            notice.publishedDate,
            notice.expiryDate ?? null,
            notice.isPinned ? 1 : 0,
            notice.attachmentLabel ? JSON.stringify(notice.attachmentLabel) : null,
            notice.attachmentUrl ?? null,
            notice.approvalStatus,
            notice.status,
            notice.verificationStatus,
            notice.createdAt,
            notice.updatedAt,
          )
          .run();

        await appendAuditLog(db, {
          actorEmail: session.email,
          actorRole: session.role,
          action: 'CREATE_NOTICE',
          entityType: 'notice',
          entityId: notice.id,
          summary: `Created notice "${notice.title.en}" (${notice.status})`,
        });

        return jsonResponse(notice, 201);
      }

      const noticeMatch = pathname.match(/^\/api\/admin\/notices\/([^/]+)$/);
      if (noticeMatch) {
        const noticeId = decodeURIComponent(noticeMatch[1]);
        if (method === 'PUT') {
          const authCheck = await requireRole(request, env);
          if ('response' in authCheck) return authCheck.response;
          const { session } = authCheck;
          const body = await readJsonBody(request);
          if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

          const existingRow = await db
            .prepare(`SELECT * FROM notices WHERE id = ? LIMIT 1`)
            .bind(noticeId)
            .first();
          if (!existingRow) return jsonResponse({ error: 'Notice not found.' }, 404);
          const existing = mapNoticeRow(existingRow);

          const canApprove = session.role === 'super_admin' || session.role === 'content_admin';
          const nextStatus =
            body.status !== undefined
              ? resolveRequestedStatus(body.status, session.role, true)
              : existing.status;

          let nextApproval = existing.approvalStatus;
          if (canApprove && (body.approvalStatus === 'approved' || nextStatus === 'published')) {
            nextApproval = 'approved';
          } else if (canApprove && body.approvalStatus === 'rejected') {
            nextApproval = 'rejected';
          } else if (!canApprove) {
            nextApproval = 'pending';
          }

          const updated: NoticeRecord = {
            ...existing,
            title: body.title ? sanitizeBilingual(body.title, 200) : existing.title,
            description: body.description ? sanitizeBilingual(body.description, 4000) : existing.description,
            category: VALID_NOTICE_CATEGORIES.includes(body.category as NoticeCategory)
              ? (body.category as NoticeCategory)
              : existing.category,
            publishedDate: body.publishedDate
              ? sanitizeText(body.publishedDate, 20)
              : existing.publishedDate,
            expiryDate:
              body.expiryDate !== undefined
                ? sanitizeText(body.expiryDate, 20) || null
                : existing.expiryDate,
            isPinned: body.isPinned !== undefined ? Boolean(body.isPinned) : existing.isPinned,
            approvalStatus: nextApproval,
            status: nextStatus,
            verificationStatus: VALID_VERIFICATION.includes(
              body.verificationStatus as VerificationStatus,
            )
              ? (body.verificationStatus as VerificationStatus)
              : existing.verificationStatus,
            updatedAt: new Date().toISOString(),
          };

          await db
            .prepare(
              `UPDATE notices SET
                title_en = ?, title_gu = ?, description_en = ?, description_gu = ?,
                category = ?, published_date = ?, expiry_date = ?, is_pinned = ?,
                approval_status = ?, status = ?, verification_status = ?, updated_at = ?
               WHERE id = ?`,
            )
            .bind(
              updated.title.en,
              updated.title.gu,
              updated.description.en,
              updated.description.gu,
              updated.category,
              updated.publishedDate,
              updated.expiryDate ?? null,
              updated.isPinned ? 1 : 0,
              updated.approvalStatus,
              updated.status,
              updated.verificationStatus,
              updated.updatedAt,
              updated.id,
            )
            .run();

          await appendAuditLog(db, {
            actorEmail: session.email,
            actorRole: session.role,
            action: 'UPDATE_NOTICE',
            entityType: 'notice',
            entityId: updated.id,
            summary: `Updated notice "${updated.title.en}" (${updated.status}/${updated.approvalStatus})`,
          });

          return jsonResponse(updated);
        }

        if (method === 'DELETE') {
          const authCheck = await requireRole(request, env, ['super_admin', 'content_admin']);
          if ('response' in authCheck) return authCheck.response;
          const { session } = authCheck;

          const existingRow = await db
            .prepare(`SELECT id, title_en FROM notices WHERE id = ? LIMIT 1`)
            .bind(noticeId)
            .first<{ id: string; title_en: string }>();
          if (!existingRow) return jsonResponse({ error: 'Notice not found.' }, 404);

          await db.prepare(`DELETE FROM notices WHERE id = ?`).bind(noticeId).run();
          await appendAuditLog(db, {
            actorEmail: session.email,
            actorRole: session.role,
            action: 'DELETE_NOTICE',
            entityType: 'notice',
            entityId: existingRow.id,
            summary: `Deleted notice "${existingRow.title_en}"`,
          });
          return jsonResponse({ ok: true });
        }
      }

      // --- Albums CRUD ---
      if (method === 'POST' && pathname === '/api/admin/albums') {
        const authCheck = await requireRole(request, env);
        if ('response' in authCheck) return authCheck.response;
        const { session } = authCheck;
        const body = await readJsonBody(request);
        if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

        const title = sanitizeBilingual(body.title, 200);
        if (!title.en) {
          return jsonResponse({ error: 'English album title is required.' }, 400);
        }

        const calendarYear = Number(body.calendarYear) || new Date().getFullYear();
        const academicYear =
          sanitizeText(body.academicYear, 16) ||
          `${calendarYear}-${String(calendarYear + 1).slice(-2)}`;
        const status = resolveRequestedStatus(body.status, session.role, false);
        const now = new Date().toISOString();
        const id = `alb-${crypto.randomUUID().slice(0, 8)}`;

        const album: PhotoAlbum = {
          id,
          slug: `${slugify(title.en)}-${id.slice(-4)}`,
          title,
          description: sanitizeBilingual(body.description, 2000),
          academicYear,
          calendarYear,
          category: VALID_EVENT_CATEGORIES.includes(body.category as EventCategory)
            ? (body.category as EventCategory)
            : 'other',
          schoolSection: body.schoolSection ? sanitizeBilingual(body.schoolSection, 120) : null,
          eventId: sanitizeText(body.eventId, 80) || null,
          relatedVideoIds: [],
          coverMediaId: sanitizeText(body.coverMediaId, 80) || null,
          allowOriginalDownload: session.role !== 'editor' && Boolean(body.allowOriginalDownload),
          status,
          isSampleData: false,
          createdAt: now,
          updatedAt: now,
        };

        await db
          .prepare(
            `INSERT INTO albums (
              id, slug, title_en, title_gu, description_en, description_gu, academic_year,
              calendar_year, category, school_section_json, event_id, related_video_ids_json,
              cover_media_id, allow_original_download, status, is_sample_data, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, 0, ?, ?)`,
          )
          .bind(
            album.id,
            album.slug,
            album.title.en,
            album.title.gu,
            album.description.en,
            album.description.gu,
            album.academicYear,
            album.calendarYear,
            album.category,
            album.schoolSection ? JSON.stringify(album.schoolSection) : null,
            album.eventId ?? null,
            album.coverMediaId ?? null,
            album.allowOriginalDownload ? 1 : 0,
            album.status,
            album.createdAt,
            album.updatedAt,
          )
          .run();

        await appendAuditLog(db, {
          actorEmail: session.email,
          actorRole: session.role,
          action: 'CREATE_ALBUM',
          entityType: 'album',
          entityId: album.id,
          summary: `Created photo album "${album.title.en}" (${album.academicYear})`,
        });

        return jsonResponse(album, 201);
      }

      const albumMatch = pathname.match(/^\/api\/admin\/albums\/([^/]+)$/);
      if (albumMatch) {
        const albumId = decodeURIComponent(albumMatch[1]);
        if (method === 'PUT') {
          const authCheck = await requireRole(request, env);
          if ('response' in authCheck) return authCheck.response;
          const { session } = authCheck;
          const body = await readJsonBody(request);
          if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

          const existingRow = await db
            .prepare(`SELECT * FROM albums WHERE id = ? LIMIT 1`)
            .bind(albumId)
            .first();
          if (!existingRow) return jsonResponse({ error: 'Album not found.' }, 404);
          const existing = mapAlbumRow(existingRow);

          const nextStatus =
            body.status !== undefined
              ? resolveRequestedStatus(body.status, session.role, false)
              : existing.status;

          const updated: PhotoAlbum = {
            ...existing,
            title: body.title ? sanitizeBilingual(body.title, 200) : existing.title,
            description: body.description
              ? sanitizeBilingual(body.description, 2000)
              : existing.description,
            academicYear: body.academicYear
              ? sanitizeText(body.academicYear, 16)
              : existing.academicYear,
            calendarYear: body.calendarYear ? Number(body.calendarYear) : existing.calendarYear,
            category: VALID_EVENT_CATEGORIES.includes(body.category as EventCategory)
              ? (body.category as EventCategory)
              : existing.category,
            eventId:
              body.eventId !== undefined ? sanitizeText(body.eventId, 80) || null : existing.eventId,
            coverMediaId:
              body.coverMediaId !== undefined
                ? sanitizeText(body.coverMediaId, 80) || null
                : existing.coverMediaId,
            allowOriginalDownload:
              body.allowOriginalDownload !== undefined && session.role !== 'editor'
                ? Boolean(body.allowOriginalDownload)
                : existing.allowOriginalDownload,
            status: nextStatus,
            isSampleData: false,
            updatedAt: new Date().toISOString(),
          };

          await db
            .prepare(
              `UPDATE albums SET
                title_en = ?, title_gu = ?, description_en = ?, description_gu = ?,
                academic_year = ?, calendar_year = ?, category = ?, event_id = ?,
                cover_media_id = ?, allow_original_download = ?, status = ?,
                is_sample_data = 0, updated_at = ?
               WHERE id = ?`,
            )
            .bind(
              updated.title.en,
              updated.title.gu,
              updated.description.en,
              updated.description.gu,
              updated.academicYear,
              updated.calendarYear,
              updated.category,
              updated.eventId ?? null,
              updated.coverMediaId ?? null,
              updated.allowOriginalDownload ? 1 : 0,
              updated.status,
              updated.updatedAt,
              updated.id,
            )
            .run();

          await appendAuditLog(db, {
            actorEmail: session.email,
            actorRole: session.role,
            action: 'UPDATE_ALBUM',
            entityType: 'album',
            entityId: updated.id,
            summary: `Updated photo album "${updated.title.en}" (${updated.status})`,
          });

          return jsonResponse(updated);
        }

        if (method === 'DELETE') {
          const authCheck = await requireRole(request, env, ['super_admin', 'content_admin']);
          if ('response' in authCheck) return authCheck.response;
          const { session } = authCheck;

          const existingRow = await db
            .prepare(`SELECT id, title_en FROM albums WHERE id = ? LIMIT 1`)
            .bind(albumId)
            .first<{ id: string; title_en: string }>();
          if (!existingRow) return jsonResponse({ error: 'Album not found.' }, 404);

          await db.batch([
            db.prepare(`UPDATE events SET album_id = NULL WHERE album_id = ?`).bind(albumId),
            db.prepare(`UPDATE media_assets SET album_id = NULL WHERE album_id = ?`).bind(albumId),
            db.prepare(`UPDATE videos SET album_id = NULL WHERE album_id = ?`).bind(albumId),
            db.prepare(`DELETE FROM albums WHERE id = ?`).bind(albumId),
          ]);
          await appendAuditLog(db, {
            actorEmail: session.email,
            actorRole: session.role,
            action: 'DELETE_ALBUM',
            entityType: 'album',
            entityId: existingRow.id,
            summary: `Deleted album "${existingRow.title_en}"`,
          });
          return jsonResponse({ ok: true });
        }
      }

      // --- Media Upload (optional R2), Review & Deletion ---
      if (method === 'POST' && pathname === '/api/admin/media/upload') {
        const authCheck = await requireRole(request, env);
        if ('response' in authCheck) return authCheck.response;
        const { session } = authCheck;

        if (!env.MEDIA_BUCKET) {
          return jsonResponse({ error: R2_OPTIONAL_UPLOAD_MSG }, 501);
        }

        const body = await readJsonBody(request);
        if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

        const dataBase64 = typeof body.dataBase64 === 'string' ? body.dataBase64 : '';
        const declaredMime = sanitizeText(body.mimeType, 40).toLowerCase();
        const altText = sanitizeBilingual(body.altText, 300);
        const caption = sanitizeBilingual(body.caption, 600);
        const sourceAttribution = sanitizeText(body.sourceAttribution, 240);
        const albumId = sanitizeText(body.albumId, 80) || null;
        const eventId = sanitizeText(body.eventId, 80) || null;
        const categoryFolder = sanitizeText(body.categoryFolder, 40) || 'campus';
        const year = Number(body.year) || new Date().getFullYear();

        if (!dataBase64 || !altText.en) {
          return jsonResponse(
            { error: 'Image file and descriptive English alt text are required.' },
            400,
          );
        }
        if (estimateBase64Bytes(dataBase64) > MAX_IMAGE_UPLOAD_BYTES) {
          return jsonResponse({ error: 'Image exceeds the 5 MB upload limit.' }, 413);
        }

        const bytes = decodeBase64ToBytes(dataBase64);
        if (!bytes) return jsonResponse({ error: 'Invalid base64 image payload.' }, 400);

        const validation = validateImageBytes(bytes, declaredMime);
        if (!validation.valid || !validation.mimeType || !validation.ext) {
          return jsonResponse({ error: validation.error || 'Invalid image file.' }, 400);
        }

        const prefix = buildSchoolMediaPrefix(categoryFolder, year);
        const mediaUuid = crypto.randomUUID();
        const originalKey = `${prefix}/original/${mediaUuid}.${validation.ext}`;
        const optimizedKey = `${prefix}/optimized/${mediaUuid}.${validation.ext}`;

        let publicBytes = bytes;
        let exifStripped = validation.mimeType !== 'image/jpeg';
        if (validation.mimeType === 'image/jpeg') {
          const stripped = stripJpegExifBytes(bytes);
          publicBytes = stripped.cleaned;
          exifStripped = true;
        }

        await env.MEDIA_BUCKET.put(originalKey, bytes, {
          httpMetadata: { contentType: validation.mimeType },
        });
        await env.MEDIA_BUCKET.put(optimizedKey, publicBytes, {
          httpMetadata: { contentType: validation.mimeType },
        });

        const now = new Date().toISOString();
        const id = `med-${crypto.randomUUID().slice(0, 8)}`;

        const record: MediaAsset = {
          id,
          albumId,
          eventId,
          staffId: sanitizeText(body.staffId, 80) || null,
          originalKey,
          optimizedKey,
          storageDriver: 'r2',
          publicUrl: `/api/media/${id}`,
          mimeType: validation.mimeType,
          width: Number(body.width) || 0,
          height: Number(body.height) || 0,
          sizeBytes: publicBytes.length,
          altText,
          caption,
          sourceAttribution: sourceAttribution || `Uploaded by ${session.email}`,
          exifStripped,
          containsIdentifiableMinors: Boolean(body.containsIdentifiableMinors),
          minorConsentVerified: Boolean(body.minorConsentVerified),
          approvalStatus: 'pending',
          status: 'pending_approval',
          uploadedBy: session.email,
          approvedBy: null,
          createdAt: now,
          updatedAt: now,
        };

        await db
          .prepare(
            `INSERT INTO media_assets (
              id, album_id, event_id, staff_id, original_key, optimized_key, storage_driver,
              public_url, mime_type, width, height, size_bytes, alt_text_en, alt_text_gu,
              caption_en, caption_gu, source_attribution, exif_stripped,
              contains_identifiable_minors, minor_consent_verified, approval_status, status,
              uploaded_by, approved_by, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'r2', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'pending_approval', ?, NULL, ?, ?)`,
          )
          .bind(
            record.id,
            record.albumId ?? null,
            record.eventId ?? null,
            record.staffId ?? null,
            record.originalKey,
            record.optimizedKey,
            record.publicUrl ?? null,
            record.mimeType,
            record.width,
            record.height,
            record.sizeBytes,
            record.altText.en,
            record.altText.gu,
            record.caption.en,
            record.caption.gu,
            record.sourceAttribution,
            record.exifStripped ? 1 : 0,
            record.containsIdentifiableMinors ? 1 : 0,
            record.minorConsentVerified ? 1 : 0,
            record.uploadedBy ?? null,
            record.createdAt,
            record.updatedAt,
          )
          .run();

        await appendAuditLog(db, {
          actorEmail: session.email,
          actorRole: session.role,
          action: 'UPLOAD_MEDIA_PENDING',
          entityType: 'media',
          entityId: record.id,
          summary: `Uploaded image (${record.optimizedKey}) awaiting approval`,
        });

        return jsonResponse(record, 201);
      }

      const mediaReviewMatch = pathname.match(/^\/api\/admin\/media\/([^/]+)\/review$/);
      if (mediaReviewMatch && method === 'PUT') {
        const authCheck = await requireRole(request, env, ['super_admin', 'content_admin']);
        if ('response' in authCheck) return authCheck.response;
        const { session } = authCheck;
        const body = await readJsonBody(request);
        if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

        const mediaId = decodeURIComponent(mediaReviewMatch[1]);
        const existingRow = await db
          .prepare(`SELECT * FROM media_assets WHERE id = ? LIMIT 1`)
          .bind(mediaId)
          .first();
        if (!existingRow) return jsonResponse({ error: 'Media record not found.' }, 404);
        const existing = mapMediaRow(existingRow);

        const decision = body.decision;
        if (decision !== 'approve' && decision !== 'reject' && decision !== 'unpublish') {
          return jsonResponse({ error: 'Invalid review decision.' }, 400);
        }

        if (
          decision === 'approve' &&
          existing.containsIdentifiableMinors &&
          !existing.minorConsentVerified &&
          !body.minorConsentVerified
        ) {
          return jsonResponse(
            {
              error:
                'Safeguarding check: confirm parental/school consent before publishing photographs with identifiable minors.',
            },
            400,
          );
        }

        const updated: MediaAsset = {
          ...existing,
          altText: body.altText ? sanitizeBilingual(body.altText, 300) : existing.altText,
          caption: body.caption ? sanitizeBilingual(body.caption, 600) : existing.caption,
          minorConsentVerified:
            body.minorConsentVerified !== undefined
              ? Boolean(body.minorConsentVerified)
              : existing.minorConsentVerified,
          approvalStatus:
            decision === 'approve' ? 'approved' : decision === 'reject' ? 'rejected' : 'pending',
          status:
            decision === 'approve' ? 'published' : decision === 'reject' ? 'archived' : 'draft',
          approvedBy: decision === 'approve' ? session.email : existing.approvedBy,
          updatedAt: new Date().toISOString(),
        };

        await db
          .prepare(
            `UPDATE media_assets SET
              alt_text_en = ?, alt_text_gu = ?, caption_en = ?, caption_gu = ?,
              minor_consent_verified = ?, approval_status = ?, status = ?,
              approved_by = ?, updated_at = ?
             WHERE id = ?`,
          )
          .bind(
            updated.altText.en,
            updated.altText.gu,
            updated.caption.en,
            updated.caption.gu,
            updated.minorConsentVerified ? 1 : 0,
            updated.approvalStatus,
            updated.status,
            updated.approvedBy ?? null,
            updated.updatedAt,
            updated.id,
          )
          .run();

        if (decision === 'approve' && updated.albumId) {
          const albRow = await db
            .prepare(`SELECT id, cover_media_id FROM albums WHERE id = ? LIMIT 1`)
            .bind(updated.albumId)
            .first<{ id: string; cover_media_id: string | null }>();
          if (albRow) {
            let needsCover = !albRow.cover_media_id;
            if (albRow.cover_media_id) {
              const coverRow = await db
                .prepare(`SELECT storage_driver FROM media_assets WHERE id = ? LIMIT 1`)
                .bind(albRow.cover_media_id)
                .first<{ storage_driver: string }>();
              if (!coverRow || coverRow.storage_driver === 'placeholder') {
                needsCover = true;
              }
            }
            if (needsCover) {
              await db
                .prepare(`UPDATE albums SET cover_media_id = ?, updated_at = ? WHERE id = ?`)
                .bind(updated.id, updated.updatedAt, albRow.id)
                .run();
            }
          }
        }

        await appendAuditLog(db, {
          actorEmail: session.email,
          actorRole: session.role,
          action: `MEDIA_${String(decision).toUpperCase()}`,
          entityType: 'media',
          entityId: updated.id,
          summary: `${decision} media ${updated.id} (${updated.optimizedKey})`,
        });

        return jsonResponse(updated);
      }

      const mediaDeleteMatch = pathname.match(/^\/api\/admin\/media\/([^/]+)$/);
      if (mediaDeleteMatch && method === 'DELETE') {
        const authCheck = await requireRole(request, env, ['super_admin', 'content_admin']);
        if ('response' in authCheck) return authCheck.response;
        const { session } = authCheck;

        const mediaId = decodeURIComponent(mediaDeleteMatch[1]);
        const existingRow = await db
          .prepare(`SELECT id, storage_driver, original_key, optimized_key FROM media_assets WHERE id = ? LIMIT 1`)
          .bind(mediaId)
          .first<{ id: string; storage_driver: string; original_key: string; optimized_key: string }>();
        if (!existingRow) return jsonResponse({ error: 'Media asset not found.' }, 404);

        await db.batch([
          db.prepare(`UPDATE albums SET cover_media_id = NULL WHERE cover_media_id = ?`).bind(mediaId),
          db.prepare(`UPDATE events SET cover_media_id = NULL WHERE cover_media_id = ?`).bind(mediaId),
          db.prepare(`UPDATE staff_profiles SET photo_media_id = NULL WHERE photo_media_id = ?`).bind(mediaId),
          db.prepare(`DELETE FROM media_assets WHERE id = ?`).bind(mediaId),
        ]);
        if (existingRow.storage_driver === 'r2' && env.MEDIA_BUCKET) {
          await env.MEDIA_BUCKET.delete([existingRow.original_key, existingRow.optimized_key]);
        }

        await appendAuditLog(db, {
          actorEmail: session.email,
          actorRole: session.role,
          action: 'DELETE_MEDIA',
          entityType: 'media',
          entityId: existingRow.id,
          summary: `Removed media asset ${existingRow.id} (${existingRow.optimized_key})`,
        });
        return jsonResponse({ ok: true });
      }

      // --- YouTube Videos CRUD ---
      if (method === 'POST' && pathname === '/api/admin/videos') {
        const authCheck = await requireRole(request, env);
        if ('response' in authCheck) return authCheck.response;
        const { session } = authCheck;
        const body = await readJsonBody(request);
        if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

        const rawUrl = sanitizeText(body.youtubeUrl, 400);
        const title = sanitizeBilingual(body.title, 200);
        const parsed = parseYouTubeInput(rawUrl);

        if (!title.en) return jsonResponse({ error: 'English video title is required.' }, 400);
        if (!parsed.valid) {
          return jsonResponse({ error: parsed.error || 'Invalid YouTube URL or video ID.' }, 400);
        }

        const status = resolveRequestedStatus(body.status, session.role, false);
        const now = new Date().toISOString();
        const record: VideoRecord = {
          id: `vid-${crypto.randomUUID().slice(0, 8)}`,
          youtubeUrl: parsed.canonicalUrl,
          youtubeId: parsed.id,
          videoType: parsed.type,
          title,
          description: sanitizeBilingual(body.description, 2000),
          eventId: sanitizeText(body.eventId, 80) || null,
          albumId: sanitizeText(body.albumId, 80) || null,
          publishedDate: sanitizeText(body.publishedDate, 20) || null,
          channelName:
            sanitizeText(body.channelName, 120) ||
            "St. Xavier's Gamdi-Anand (@xaviersgamdi-anand)",
          channelUrl:
            sanitizeOptionalUrl(body.channelUrl) || 'https://www.youtube.com/@xaviersgamdi-anand',
          embedAllowed: body.embedAllowed !== false,
          embedStatusNote: body.embedStatusNote
            ? sanitizeBilingual(body.embedStatusNote, 300)
            : null,
          status,
          verificationStatus: VALID_VERIFICATION.includes(
            body.verificationStatus as VerificationStatus,
          )
            ? (body.verificationStatus as VerificationStatus)
            : 'verified',
          createdAt: now,
          updatedAt: now,
        };

        await db
          .prepare(
            `INSERT INTO videos (
              id, youtube_url, youtube_id, video_type, title_en, title_gu, description_en,
              description_gu, event_id, album_id, published_date, channel_name, channel_url,
              embed_allowed, embed_status_note_json, status, verification_status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            record.id,
            record.youtubeUrl,
            record.youtubeId,
            record.videoType,
            record.title.en,
            record.title.gu,
            record.description.en,
            record.description.gu,
            record.eventId ?? null,
            record.albumId ?? null,
            record.publishedDate ?? null,
            record.channelName,
            record.channelUrl,
            record.embedAllowed ? 1 : 0,
            record.embedStatusNote ? JSON.stringify(record.embedStatusNote) : null,
            record.status,
            record.verificationStatus,
            record.createdAt,
            record.updatedAt,
          )
          .run();

        await appendAuditLog(db, {
          actorEmail: session.email,
          actorRole: session.role,
          action: 'CREATE_VIDEO',
          entityType: 'video',
          entityId: record.id,
          summary: `Added YouTube ${record.videoType} "${record.title.en}" (${record.youtubeId})`,
        });

        return jsonResponse(record, 201);
      }

      const videoMatch = pathname.match(/^\/api\/admin\/videos\/([^/]+)$/);
      if (videoMatch) {
        const videoId = decodeURIComponent(videoMatch[1]);
        if (method === 'PUT') {
          const authCheck = await requireRole(request, env);
          if ('response' in authCheck) return authCheck.response;
          const { session } = authCheck;
          const body = await readJsonBody(request);
          if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

          const existingRow = await db
            .prepare(`SELECT * FROM videos WHERE id = ? LIMIT 1`)
            .bind(videoId)
            .first();
          if (!existingRow) return jsonResponse({ error: 'Video record not found.' }, 404);
          const existing = mapVideoRow(existingRow);

          let youtubeUrl = existing.youtubeUrl;
          let youtubeId = existing.youtubeId;
          let videoType = existing.videoType;
          if (typeof body.youtubeUrl === 'string' && body.youtubeUrl.trim()) {
            const parsed = parseYouTubeInput(sanitizeText(body.youtubeUrl, 400));
            if (!parsed.valid) {
              return jsonResponse({ error: parsed.error || 'Invalid YouTube URL or video ID.' }, 400);
            }
            youtubeUrl = parsed.canonicalUrl;
            youtubeId = parsed.id;
            videoType = parsed.type;
          }

          const nextStatus =
            body.status !== undefined
              ? resolveRequestedStatus(body.status, session.role, false)
              : existing.status;

          const updated: VideoRecord = {
            ...existing,
            youtubeUrl,
            youtubeId,
            videoType,
            title: body.title ? sanitizeBilingual(body.title, 200) : existing.title,
            description: body.description ? sanitizeBilingual(body.description, 2000) : existing.description,
            eventId: body.eventId !== undefined ? sanitizeText(body.eventId, 80) || null : existing.eventId,
            albumId: body.albumId !== undefined ? sanitizeText(body.albumId, 80) || null : existing.albumId,
            publishedDate:
              body.publishedDate !== undefined
                ? sanitizeText(body.publishedDate, 20) || null
                : existing.publishedDate,
            channelName:
              body.channelName !== undefined
                ? sanitizeText(body.channelName, 120) || existing.channelName
                : existing.channelName,
            channelUrl:
              body.channelUrl !== undefined
                ? sanitizeOptionalUrl(body.channelUrl) || existing.channelUrl
                : existing.channelUrl,
            embedAllowed:
              body.embedAllowed !== undefined ? Boolean(body.embedAllowed) : existing.embedAllowed,
            status: nextStatus,
            updatedAt: new Date().toISOString(),
          };

          await db
            .prepare(
              `UPDATE videos SET
                youtube_url = ?, youtube_id = ?, video_type = ?, title_en = ?, title_gu = ?,
                description_en = ?, description_gu = ?, event_id = ?, album_id = ?, published_date = ?,
                channel_name = ?, channel_url = ?, embed_allowed = ?, status = ?, updated_at = ?
               WHERE id = ?`,
            )
            .bind(
              updated.youtubeUrl,
              updated.youtubeId,
              updated.videoType,
              updated.title.en,
              updated.title.gu,
              updated.description.en,
              updated.description.gu,
              updated.eventId ?? null,
              updated.albumId ?? null,
              updated.publishedDate ?? null,
              updated.channelName,
              updated.channelUrl,
              updated.embedAllowed ? 1 : 0,
              updated.status,
              updated.updatedAt,
              updated.id,
            )
            .run();

          await appendAuditLog(db, {
            actorEmail: session.email,
            actorRole: session.role,
            action: 'UPDATE_VIDEO',
            entityType: 'video',
            entityId: updated.id,
            summary: `Updated YouTube video "${updated.title.en}" (${updated.status})`,
          });

          return jsonResponse(updated);
        }

        if (method === 'DELETE') {
          const authCheck = await requireRole(request, env, ['super_admin', 'content_admin']);
          if ('response' in authCheck) return authCheck.response;
          const { session } = authCheck;

          const existingRow = await db
            .prepare(`SELECT id, title_en FROM videos WHERE id = ? LIMIT 1`)
            .bind(videoId)
            .first<{ id: string; title_en: string }>();
          if (!existingRow) return jsonResponse({ error: 'Video record not found.' }, 404);

          await db.prepare(`DELETE FROM videos WHERE id = ?`).bind(videoId).run();
          await appendAuditLog(db, {
            actorEmail: session.email,
            actorRole: session.role,
            action: 'DELETE_VIDEO',
            entityType: 'video',
            entityId: existingRow.id,
            summary: `Removed YouTube video "${existingRow.title_en}"`,
          });
          return jsonResponse({ ok: true });
        }
      }

      // --- Board Examination Results CRUD ---
      if (method === 'POST' && pathname === '/api/admin/results') {
        const authCheck = await requireRole(request, env);
        if ('response' in authCheck) return authCheck.response;
        const { session } = authCheck;
        const body = await readJsonBody(request);
        if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

        const academicYear = sanitizeText(body.academicYear, 16);
        const grade: BoardGrade = body.grade === 'grade_12' ? 'grade_12' : 'grade_10';
        const validStreams: BoardStream[] = ['general', 'science', 'commerce', 'arts'];
        const stream: BoardStream = validStreams.includes(body.stream as BoardStream)
          ? (body.stream as BoardStream)
          : grade === 'grade_10'
            ? 'general'
            : 'science';

        const studentsAppeared = Math.max(
          0,
          Math.min(5000, Math.round(Number(body.studentsAppeared) || 0)),
        );
        const studentsPassed = Math.max(
          0,
          Math.min(studentsAppeared, Math.round(Number(body.studentsPassed) || 0)),
        );
        const distinctionCount = Math.max(
          0,
          Math.min(studentsPassed, Math.round(Number(body.distinctionCount) || 0)),
        );
        const firstClassCount = Math.max(
          0,
          Math.min(studentsPassed, Math.round(Number(body.firstClassCount) || 0)),
        );

        if (!academicYear || studentsAppeared <= 0) {
          return jsonResponse(
            { error: 'Academic year and positive appeared student count are required.' },
            400,
          );
        }

        const passPercentage = Number(((studentsPassed / studentsAppeared) * 100).toFixed(2));
        const examYear =
          Number(body.examYear) ||
          (academicYear.includes('-')
            ? Number(`20${academicYear.split('-')[1].slice(-2)}`)
            : new Date().getFullYear());
        const status = resolveRequestedStatus(body.status, session.role, false);
        const verificationStatus = VALID_VERIFICATION.includes(
          body.verificationStatus as VerificationStatus,
        )
          ? (body.verificationStatus as VerificationStatus)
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
          boardName: sanitizeText(body.boardName, 40) || 'GSEB',
          medium: body.medium
            ? sanitizeBilingual(body.medium, 80)
            : { en: 'Gujarati Medium', gu: 'ગુજરાતી માધ્યમ' },
          studentsAppeared,
          studentsPassed,
          passPercentage,
          distinctionCount,
          firstClassCount,
          schoolTopperNote: sanitizeBilingual(body.schoolTopperNote, 400),
          verificationStatus,
          status,
          isSampleData: false,
          createdAt: now,
          updatedAt: now,
        };

        await db
          .prepare(
            `INSERT INTO board_results (
              id, academic_year, exam_year, grade, stream, board_name, medium_en, medium_gu,
              students_appeared, students_passed, pass_percentage, distinction_count,
              first_class_count, school_topper_note_en, school_topper_note_gu,
              verification_status, status, is_sample_data, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
          )
          .bind(
            record.id,
            record.academicYear,
            record.examYear,
            record.grade,
            record.stream,
            record.boardName,
            record.medium.en,
            record.medium.gu,
            record.studentsAppeared,
            record.studentsPassed,
            record.passPercentage,
            record.distinctionCount,
            record.firstClassCount,
            record.schoolTopperNote.en,
            record.schoolTopperNote.gu,
            record.verificationStatus,
            record.status,
            record.createdAt,
            record.updatedAt,
          )
          .run();

        await appendAuditLog(db, {
          actorEmail: session.email,
          actorRole: session.role,
          action: 'CREATE_BOARD_RESULT',
          entityType: 'result',
          entityId: record.id,
          summary: `Added ${record.academicYear} ${record.grade} (${record.stream}) — ${record.passPercentage}% pass`,
        });

        return jsonResponse(record, 201);
      }

      const resultMatch = pathname.match(/^\/api\/admin\/results\/([^/]+)$/);
      if (resultMatch) {
        const resultId = decodeURIComponent(resultMatch[1]);
        if (method === 'PUT') {
          const authCheck = await requireRole(request, env, ['super_admin', 'content_admin']);
          if ('response' in authCheck) return authCheck.response;
          const { session } = authCheck;
          const body = await readJsonBody(request);
          if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

          const existingRow = await db
            .prepare(`SELECT * FROM board_results WHERE id = ? LIMIT 1`)
            .bind(resultId)
            .first();
          if (!existingRow) return jsonResponse({ error: 'Board result record not found.' }, 404);
          const existing = mapResultRow(existingRow);

          const studentsAppeared =
            body.studentsAppeared !== undefined
              ? Math.max(
                  1,
                  Math.min(5000, Math.round(Number(body.studentsAppeared) || existing.studentsAppeared)),
                )
              : existing.studentsAppeared;
          const studentsPassed =
            body.studentsPassed !== undefined
              ? Math.max(0, Math.min(studentsAppeared, Math.round(Number(body.studentsPassed) || 0)))
              : Math.min(existing.studentsPassed, studentsAppeared);
          const passPercentage = Number(((studentsPassed / studentsAppeared) * 100).toFixed(2));
          const nextStatus =
            body.status !== undefined
              ? resolveRequestedStatus(body.status, session.role, false)
              : existing.status;

          const updated: BoardResultRecord = {
            ...existing,
            studentsAppeared,
            studentsPassed,
            passPercentage,
            distinctionCount:
              body.distinctionCount !== undefined
                ? Math.max(0, Math.min(studentsPassed, Math.round(Number(body.distinctionCount) || 0)))
                : existing.distinctionCount,
            firstClassCount:
              body.firstClassCount !== undefined
                ? Math.max(0, Math.min(studentsPassed, Math.round(Number(body.firstClassCount) || 0)))
                : existing.firstClassCount,
            schoolTopperNote: body.schoolTopperNote
              ? sanitizeBilingual(body.schoolTopperNote, 400)
              : existing.schoolTopperNote,
            verificationStatus: VALID_VERIFICATION.includes(
              body.verificationStatus as VerificationStatus,
            )
              ? (body.verificationStatus as VerificationStatus)
              : existing.verificationStatus,
            status: nextStatus,
            isSampleData: body.verificationStatus === 'verified' ? false : existing.isSampleData,
            updatedAt: new Date().toISOString(),
          };

          await db
            .prepare(
              `UPDATE board_results SET
                students_appeared = ?, students_passed = ?, pass_percentage = ?,
                distinction_count = ?, first_class_count = ?, school_topper_note_en = ?,
                school_topper_note_gu = ?, verification_status = ?, status = ?,
                is_sample_data = ?, updated_at = ?
               WHERE id = ?`,
            )
            .bind(
              updated.studentsAppeared,
              updated.studentsPassed,
              updated.passPercentage,
              updated.distinctionCount,
              updated.firstClassCount,
              updated.schoolTopperNote.en,
              updated.schoolTopperNote.gu,
              updated.verificationStatus,
              updated.status,
              updated.isSampleData ? 1 : 0,
              updated.updatedAt,
              updated.id,
            )
            .run();

          await appendAuditLog(db, {
            actorEmail: session.email,
            actorRole: session.role,
            action: 'UPDATE_BOARD_RESULT',
            entityType: 'result',
            entityId: updated.id,
            summary: `Updated ${updated.academicYear} ${updated.grade} (${updated.stream}) — ${updated.verificationStatus}/${updated.status}`,
          });

          return jsonResponse(updated);
        }

        if (method === 'DELETE') {
          const authCheck = await requireRole(request, env, ['super_admin', 'content_admin']);
          if ('response' in authCheck) return authCheck.response;
          const { session } = authCheck;

          const existingRow = await db
            .prepare(`SELECT id, academic_year, grade, stream FROM board_results WHERE id = ? LIMIT 1`)
            .bind(resultId)
            .first<{ id: string; academic_year: string; grade: string; stream: string }>();
          if (!existingRow) return jsonResponse({ error: 'Board result record not found.' }, 404);

          await db.prepare(`DELETE FROM board_results WHERE id = ?`).bind(resultId).run();
          await appendAuditLog(db, {
            actorEmail: session.email,
            actorRole: session.role,
            action: 'DELETE_BOARD_RESULT',
            entityType: 'result',
            entityId: existingRow.id,
            summary: `Deleted board result ${existingRow.academic_year} ${existingRow.grade} (${existingRow.stream})`,
          });
          return jsonResponse({ ok: true });
        }
      }

      // --- Downloadable School Forms CRUD (URL works without R2; binary upload uses optional R2) ---
      if (method === 'POST' && pathname === '/api/admin/forms') {
        const authCheck = await requireRole(request, env);
        if ('response' in authCheck) return authCheck.response;
        const { session } = authCheck;
        const body = await readJsonBody(request);
        if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

        const title = sanitizeBilingual(body.title, 200);
        const description = sanitizeBilingual(body.description, 1200);
        const category: FormCategory = VALID_FORM_CATEGORIES.includes(body.category as FormCategory)
          ? (body.category as FormCategory)
          : 'general';
        const academicYear = sanitizeText(body.academicYear, 20) || '2026-27';
        const formCode =
          sanitizeText(body.formCode, 40) || `SXHS-FRM-${Date.now().toString().slice(-4)}`;
        const fileBase64 = typeof body.fileBase64 === 'string' ? body.fileBase64 : '';
        const rawFileName = sanitizeText(body.fileName, 160);
        const externalUrl = sanitizeSafeAssetOrRouteUrl(body.fileUrl);

        if (!title.en) {
          return jsonResponse({ error: 'English form title is required.' }, 400);
        }
        if (!fileBase64 && !externalUrl) {
          return jsonResponse(
            { error: 'Please upload a PDF/Word file or provide a valid document URL.' },
            400,
          );
        }

        const id = `frm-${crypto.randomUUID().slice(0, 8)}`;
        const now = new Date().toISOString();
        const today = now.slice(0, 10);
        const status = resolveRequestedStatus(body.status, session.role, false);

        let storageDriver: 'static' | 'local' | 'external' | 'r2' = 'external';
        let storageKey: string | null = null;
        let fileUrl = externalUrl || '';
        let fileType: 'pdf' | 'word' | 'other' = 'pdf';
        let fileSizeBytes = 0;
        let fileName = rawFileName || `${slugify(title.en)}.pdf`;

        if (fileBase64) {
          if (!env.MEDIA_BUCKET) {
            return jsonResponse({ error: R2_OPTIONAL_UPLOAD_MSG }, 501);
          }
          if (estimateBase64Bytes(fileBase64) > MAX_DOCUMENT_UPLOAD_BYTES) {
            return jsonResponse({ error: 'Document exceeds the 10 MB upload limit.' }, 413);
          }
          const bytes = decodeBase64ToBytes(fileBase64);
          if (!bytes) return jsonResponse({ error: 'Invalid base64 document payload.' }, 400);
          const check = validateDocumentBytes(bytes, rawFileName);
          if (!check.valid || !check.mimeType || !check.fileType || !check.ext) {
            return jsonResponse({ error: check.error || 'Invalid document file.' }, 400);
          }
          const key = `school-forms/${crypto.randomUUID()}.${check.ext}`;
          await env.MEDIA_BUCKET.put(key, bytes, {
            httpMetadata: { contentType: check.mimeType },
          });
          storageDriver = 'r2';
          storageKey = key;
          fileUrl = `/api/documents/${id}`;
          fileType = check.fileType;
          fileSizeBytes = bytes.length;
          fileName = rawFileName || `${slugify(title.en)}.${check.ext}`;
        } else if (externalUrl) {
          const lower = externalUrl.toLowerCase();
          if (lower.endsWith('.doc') || lower.endsWith('.docx')) fileType = 'word';
          else if (lower.endsWith('.pdf')) fileType = 'pdf';
          else fileType = body.fileType === 'word' ? 'word' : 'pdf';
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

        await db
          .prepare(
            `INSERT INTO school_forms (
              id, title_en, title_gu, description_en, description_gu, category,
              academic_year, form_code, file_name, file_url, file_type, file_size_bytes,
              storage_driver, storage_key, status, updated_date, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            record.id,
            record.title.en,
            record.title.gu,
            record.description.en,
            record.description.gu,
            record.category,
            record.academicYear,
            record.formCode,
            record.fileName,
            record.fileUrl,
            record.fileType,
            record.fileSizeBytes,
            record.storageDriver,
            record.storageKey ?? null,
            record.status,
            record.updatedDate,
            record.createdAt,
            record.updatedAt,
          )
          .run();

        await appendAuditLog(db, {
          actorEmail: session.email,
          actorRole: session.role,
          action: 'CREATE_FORM',
          entityType: 'form',
          entityId: record.id,
          summary: `Added downloadable form "${record.title.en}" (${record.formCode})`,
        });

        return jsonResponse(record, 201);
      }

      const formMatch = pathname.match(/^\/api\/admin\/forms\/([^/]+)$/);
      if (formMatch) {
        const formId = decodeURIComponent(formMatch[1]);
        if (method === 'PUT') {
          const authCheck = await requireRole(request, env, ['super_admin', 'content_admin']);
          if ('response' in authCheck) return authCheck.response;
          const { session } = authCheck;
          const body = await readJsonBody(request);
          if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

          const existingRow = await db
            .prepare(`SELECT * FROM school_forms WHERE id = ? LIMIT 1`)
            .bind(formId)
            .first();
          if (!existingRow) return jsonResponse({ error: 'Form record not found.' }, 404);
          const existing = mapFormRow(existingRow);

          const nextStatus =
            body.status !== undefined
              ? resolveRequestedStatus(body.status, session.role, false)
              : existing.status;

          const updated: SchoolFormRecord = {
            ...existing,
            title: body.title ? sanitizeBilingual(body.title, 200) : existing.title,
            description: body.description
              ? sanitizeBilingual(body.description, 1200)
              : existing.description,
            category: VALID_FORM_CATEGORIES.includes(body.category as FormCategory)
              ? (body.category as FormCategory)
              : existing.category,
            academicYear: body.academicYear
              ? sanitizeText(body.academicYear, 20)
              : existing.academicYear,
            formCode: body.formCode ? sanitizeText(body.formCode, 40) : existing.formCode,
            status: nextStatus,
            updatedDate: new Date().toISOString().slice(0, 10),
            updatedAt: new Date().toISOString(),
          };

          await db
            .prepare(
              `UPDATE school_forms SET
                title_en = ?, title_gu = ?, description_en = ?, description_gu = ?,
                category = ?, academic_year = ?, form_code = ?, status = ?,
                updated_date = ?, updated_at = ?
               WHERE id = ?`,
            )
            .bind(
              updated.title.en,
              updated.title.gu,
              updated.description.en,
              updated.description.gu,
              updated.category,
              updated.academicYear,
              updated.formCode,
              updated.status,
              updated.updatedDate,
              updated.updatedAt,
              updated.id,
            )
            .run();

          await appendAuditLog(db, {
            actorEmail: session.email,
            actorRole: session.role,
            action: 'UPDATE_FORM',
            entityType: 'form',
            entityId: updated.id,
            summary: `Updated form "${updated.title.en}" (${updated.status})`,
          });

          return jsonResponse(updated);
        }

        if (method === 'DELETE') {
          const authCheck = await requireRole(request, env, ['super_admin', 'content_admin']);
          if ('response' in authCheck) return authCheck.response;
          const { session } = authCheck;

          const existingRow = await db
            .prepare(
              `SELECT id, title_en, form_code, storage_driver, storage_key FROM school_forms WHERE id = ? LIMIT 1`,
            )
            .bind(formId)
            .first<{
              id: string;
              title_en: string;
              form_code: string;
              storage_driver: string;
              storage_key: string | null;
            }>();
          if (!existingRow) return jsonResponse({ error: 'Form record not found.' }, 404);

          await db.prepare(`DELETE FROM school_forms WHERE id = ?`).bind(formId).run();
          if (existingRow.storage_driver === 'r2' && existingRow.storage_key && env.MEDIA_BUCKET) {
            await env.MEDIA_BUCKET.delete(existingRow.storage_key);
          }

          await appendAuditLog(db, {
            actorEmail: session.email,
            actorRole: session.role,
            action: 'DELETE_FORM',
            entityType: 'form',
            entityId: existingRow.id,
            summary: `Deleted form "${existingRow.title_en}" (${existingRow.form_code})`,
          });
          return jsonResponse({ ok: true });
        }
      }

      // --- Welcome Popup File Upload (optional R2) ---
      if (method === 'POST' && pathname === '/api/admin/popup/upload') {
        const authCheck = await requireRole(request, env, ['super_admin', 'content_admin']);
        if ('response' in authCheck) return authCheck.response;
        const { session } = authCheck;

        if (!env.MEDIA_BUCKET) {
          return jsonResponse({ error: R2_OPTIONAL_UPLOAD_MSG }, 501);
        }

        const body = await readJsonBody(request);
        if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

        const kind = body.kind === 'document' ? 'document' : 'image';
        const dataBase64 = typeof body.dataBase64 === 'string' ? body.dataBase64 : '';
        const fileName = sanitizeText(body.fileName, 160);
        const declaredMime = sanitizeText(body.mimeType, 80).toLowerCase();

        if (!dataBase64) return jsonResponse({ error: 'File payload is required.' }, 400);
        const bytes = decodeBase64ToBytes(dataBase64);
        if (!bytes) return jsonResponse({ error: 'Invalid base64 payload.' }, 400);

        if (kind === 'image') {
          const check = validateImageBytes(bytes, declaredMime);
          if (!check.valid || !check.mimeType || !check.ext) {
            return jsonResponse({ error: check.error || 'Invalid popup image.' }, 400);
          }
          const cleanedBytes =
            check.mimeType === 'image/jpeg' ? stripJpegExifBytes(bytes).cleaned : bytes;
          const imgId = `popimg-${crypto.randomUUID().slice(0, 8)}.${check.ext}`;
          await env.MEDIA_BUCKET.put(`school-popup/optimized/${imgId}`, cleanedBytes, {
            httpMetadata: { contentType: check.mimeType },
          });
          await appendAuditLog(db, {
            actorEmail: session.email,
            actorRole: session.role,
            action: 'UPLOAD_POPUP_IMAGE',
            entityType: 'settings',
            entityId: imgId,
            summary: `Uploaded welcome popup banner image (${imgId})`,
          });
          return jsonResponse({ url: `/api/documents/${imgId}`, fileType: 'image', fileName }, 201);
        }

        const check = validateDocumentBytes(bytes, fileName);
        if (!check.valid || !check.mimeType || !check.fileType || !check.ext) {
          return jsonResponse({ error: check.error || 'Invalid PDF or Word file.' }, 400);
        }
        const docId = `pop-${crypto.randomUUID().slice(0, 8)}.${check.ext}`;
        await env.MEDIA_BUCKET.put(`school-popup/${docId}`, bytes, {
          httpMetadata: { contentType: check.mimeType },
        });
        await appendAuditLog(db, {
          actorEmail: session.email,
          actorRole: session.role,
          action: 'UPLOAD_POPUP_DOCUMENT',
          entityType: 'settings',
          entityId: docId,
          summary: `Uploaded welcome popup ${check.fileType.toUpperCase()} document (${docId})`,
        });
        return jsonResponse(
          { url: `/api/documents/${docId}`, fileType: check.fileType, fileName: fileName || docId },
          201,
        );
      }

      // --- Staff Directory CRUD ---
      if (method === 'POST' && pathname === '/api/admin/staff') {
        const authCheck = await requireRole(request, env);
        if ('response' in authCheck) return authCheck.response;
        const { session } = authCheck;
        const body = await readJsonBody(request);
        if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

        const fullName = sanitizeBilingual(body.fullName, 160);
        const designation = sanitizeBilingual(body.designation, 160);
        const department = sanitizeBilingual(body.department, 160);

        if (!fullName.en || !designation.en) {
          return jsonResponse({ error: 'Staff English name and designation are required.' }, 400);
        }

        const canApprove = session.role === 'super_admin' || session.role === 'content_admin';
        const status = resolveRequestedStatus(body.status, session.role, true);
        const approvalStatus = canApprove && status === 'published' ? 'approved' : 'pending';
        const qualifications = Array.isArray(body.qualifications)
          ? body.qualifications.map((q) => sanitizeText(q, 120)).filter(Boolean)
          : [];
        const qualificationsVerified =
          canApprove && Boolean(body.qualificationsVerified) && qualifications.length > 0;

        const now = new Date().toISOString();
        const id = `stf-${crypto.randomUUID().slice(0, 8)}`;

        const profile: StaffProfile = {
          id,
          slug: `${slugify(fullName.en)}-${id.slice(-4)}`,
          fullName,
          designation,
          department: department.en ? department : { en: 'Faculty', gu: 'શિક્ષકગણ' },
          subjectsTaught: Array.isArray(body.subjectsTaught)
            ? body.subjectsTaught.map((s) => sanitizeBilingual(s, 80)).filter((s) => s.en)
            : [],
          qualifications,
          qualificationsVerified,
          certifications: Array.isArray(body.certifications)
            ? body.certifications.map((c) => sanitizeText(c, 120)).filter(Boolean)
            : [],
          areasOfExpertise: Array.isArray(body.areasOfExpertise)
            ? body.areasOfExpertise.map((e) => sanitizeBilingual(e, 100)).filter((e) => e.en)
            : [],
          yearsOfExperience:
            typeof body.yearsOfExperience === 'number' &&
            body.yearsOfExperience >= 0 &&
            body.yearsOfExperience <= 60
              ? body.yearsOfExperience
              : null,
          biography: sanitizeBilingual(body.biography, 2500),
          achievements: Array.isArray(body.achievements)
            ? body.achievements.map((a) => sanitizeBilingual(a, 240)).filter((a) => a.en)
            : [],
          photoMediaId: sanitizeText(body.photoMediaId, 80) || null,
          publicContactEmail: sanitizeText(body.publicContactEmail, 160) || null,
          contactApprovedForPublic: canApprove && Boolean(body.contactApprovedForPublic),
          employmentStatus:
            body.employmentStatus === 'retired' || body.employmentStatus === 'visiting'
              ? body.employmentStatus
              : 'active',
          displayOrder: Number(body.displayOrder) || 50,
          approvalStatus,
          status,
          isPlaceholderTemplate: false,
          createdAt: now,
          updatedAt: now,
        };

        await db
          .prepare(
            `INSERT INTO staff_profiles (
              id, slug, full_name_en, full_name_gu, designation_en, designation_gu,
              department_en, department_gu, subjects_taught_json, qualifications_json,
              qualifications_verified, certifications_json, areas_of_expertise_json,
              years_of_experience, biography_en, biography_gu, achievements_json,
              photo_media_id, public_contact_email, contact_approved_for_public,
              employment_status, display_order, approval_status, status,
              is_placeholder_template, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
          )
          .bind(
            profile.id,
            profile.slug,
            profile.fullName.en,
            profile.fullName.gu,
            profile.designation.en,
            profile.designation.gu,
            profile.department.en,
            profile.department.gu,
            JSON.stringify(profile.subjectsTaught),
            JSON.stringify(profile.qualifications),
            profile.qualificationsVerified ? 1 : 0,
            JSON.stringify(profile.certifications),
            JSON.stringify(profile.areasOfExpertise),
            profile.yearsOfExperience ?? null,
            profile.biography.en,
            profile.biography.gu,
            JSON.stringify(profile.achievements),
            profile.photoMediaId ?? null,
            profile.publicContactEmail ?? null,
            profile.contactApprovedForPublic ? 1 : 0,
            profile.employmentStatus,
            profile.displayOrder,
            profile.approvalStatus,
            profile.status,
            profile.createdAt,
            profile.updatedAt,
          )
          .run();

        await appendAuditLog(db, {
          actorEmail: session.email,
          actorRole: session.role,
          action: 'CREATE_STAFF',
          entityType: 'staff',
          entityId: profile.id,
          summary: `Created staff profile "${profile.fullName.en}" (${profile.status}/${profile.approvalStatus})`,
        });

        return jsonResponse(profile, 201);
      }

      const staffMatch = pathname.match(/^\/api\/admin\/staff\/([^/]+)$/);
      if (staffMatch) {
        const staffId = decodeURIComponent(staffMatch[1]);
        if (method === 'PUT') {
          const authCheck = await requireRole(request, env);
          if ('response' in authCheck) return authCheck.response;
          const { session } = authCheck;
          const body = await readJsonBody(request);
          if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

          const existingRow = await db
            .prepare(`SELECT * FROM staff_profiles WHERE id = ? LIMIT 1`)
            .bind(staffId)
            .first();
          if (!existingRow) return jsonResponse({ error: 'Staff profile not found.' }, 404);
          const existing = mapStaffRow(existingRow);

          const canApprove = session.role === 'super_admin' || session.role === 'content_admin';
          const nextStatus =
            body.status !== undefined
              ? resolveRequestedStatus(body.status, session.role, true)
              : existing.status;

          let nextApproval = existing.approvalStatus;
          if (canApprove && (body.approvalStatus === 'approved' || nextStatus === 'published')) {
            nextApproval = 'approved';
          } else if (canApprove && body.approvalStatus === 'rejected') {
            nextApproval = 'rejected';
          } else if (!canApprove) {
            nextApproval = 'pending';
          }

          const updated: StaffProfile = {
            ...existing,
            fullName: body.fullName ? sanitizeBilingual(body.fullName, 160) : existing.fullName,
            designation: body.designation
              ? sanitizeBilingual(body.designation, 160)
              : existing.designation,
            department: body.department
              ? sanitizeBilingual(body.department, 160)
              : existing.department,
            biography: body.biography ? sanitizeBilingual(body.biography, 2500) : existing.biography,
            qualifications: Array.isArray(body.qualifications)
              ? body.qualifications.map((q) => sanitizeText(q, 120)).filter(Boolean)
              : existing.qualifications,
            qualificationsVerified:
              canApprove && body.qualificationsVerified !== undefined
                ? Boolean(body.qualificationsVerified)
                : existing.qualificationsVerified,
            yearsOfExperience:
              body.yearsOfExperience !== undefined
                ? typeof body.yearsOfExperience === 'number'
                  ? body.yearsOfExperience
                  : null
                : existing.yearsOfExperience,
            contactApprovedForPublic:
              canApprove && body.contactApprovedForPublic !== undefined
                ? Boolean(body.contactApprovedForPublic)
                : existing.contactApprovedForPublic,
            publicContactEmail:
              body.publicContactEmail !== undefined
                ? sanitizeText(body.publicContactEmail, 160) || null
                : existing.publicContactEmail,
            approvalStatus: nextApproval,
            status: nextStatus,
            isPlaceholderTemplate: false,
            updatedAt: new Date().toISOString(),
          };

          await db
            .prepare(
              `UPDATE staff_profiles SET
                full_name_en = ?, full_name_gu = ?, designation_en = ?, designation_gu = ?,
                department_en = ?, department_gu = ?, biography_en = ?, biography_gu = ?,
                qualifications_json = ?, qualifications_verified = ?, years_of_experience = ?,
                contact_approved_for_public = ?, public_contact_email = ?, approval_status = ?,
                status = ?, is_placeholder_template = 0, updated_at = ?
               WHERE id = ?`,
            )
            .bind(
              updated.fullName.en,
              updated.fullName.gu,
              updated.designation.en,
              updated.designation.gu,
              updated.department.en,
              updated.department.gu,
              updated.biography.en,
              updated.biography.gu,
              JSON.stringify(updated.qualifications),
              updated.qualificationsVerified ? 1 : 0,
              updated.yearsOfExperience ?? null,
              updated.contactApprovedForPublic ? 1 : 0,
              updated.publicContactEmail ?? null,
              updated.approvalStatus,
              updated.status,
              updated.updatedAt,
              updated.id,
            )
            .run();

          await appendAuditLog(db, {
            actorEmail: session.email,
            actorRole: session.role,
            action: 'UPDATE_STAFF',
            entityType: 'staff',
            entityId: updated.id,
            summary: `Updated staff profile "${updated.fullName.en}" (${updated.status}/${updated.approvalStatus})`,
          });

          return jsonResponse(updated);
        }

        if (method === 'DELETE') {
          const authCheck = await requireRole(request, env, ['super_admin', 'content_admin']);
          if ('response' in authCheck) return authCheck.response;
          const { session } = authCheck;

          const existingRow = await db
            .prepare(`SELECT id, full_name_en FROM staff_profiles WHERE id = ? LIMIT 1`)
            .bind(staffId)
            .first<{ id: string; full_name_en: string }>();
          if (!existingRow) return jsonResponse({ error: 'Staff profile not found.' }, 404);

          await db.prepare(`DELETE FROM staff_profiles WHERE id = ?`).bind(staffId).run();
          await appendAuditLog(db, {
            actorEmail: session.email,
            actorRole: session.role,
            action: 'DELETE_STAFF',
            entityType: 'staff',
            entityId: existingRow.id,
            summary: `Removed staff profile "${existingRow.full_name_en}"`,
          });
          return jsonResponse({ ok: true });
        }
      }

      // --- School Settings (super_admin & content_admin only) ---
      if (method === 'PUT' && pathname === '/api/admin/settings') {
        const authCheck = await requireRole(request, env, ['super_admin', 'content_admin']);
        if ('response' in authCheck) return authCheck.response;
        const { session } = authCheck;
        const body = await readJsonBody(request);
        if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

        await ensureD1Seeded(db);
        const current = await getSchoolSettings(db);

        const coords = (body.coordinates || {}) as Record<string, unknown>;
        const contact = (body.contact || {}) as Record<string, unknown>;
        const identity = (body.identity || {}) as Record<string, unknown>;
        const about = (body.about || {}) as Record<string, unknown>;
        const ticker = body.announcementTicker as Record<string, unknown> | undefined;
        const popup = body.welcomePopup as Record<string, unknown> | undefined;

        const nextLat = Number(coords.lat);
        const nextLng = Number(coords.lng);
        const nextGoogleMapsUrl =
          coords.googleMapsUrl !== undefined
            ? sanitizeOptionalUrl(coords.googleMapsUrl) || current.coordinates.googleMapsUrl
            : current.coordinates.googleMapsUrl;

        const officeHoursObj = contact.officeHours as Partial<BilingualText> | null | undefined;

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
            lat:
              Number.isFinite(nextLat) && nextLat >= -90 && nextLat <= 90
                ? nextLat
                : current.coordinates.lat,
            lng:
              Number.isFinite(nextLng) && nextLng >= -180 && nextLng <= 180
                ? nextLng
                : current.coordinates.lng,
            googleMapsUrl: nextGoogleMapsUrl,
          },
          contact: {
            ...current.contact,
            phone:
              contact.phone !== undefined
                ? sanitizeText(contact.phone, 40) || null
                : current.contact.phone,
            email:
              contact.email !== undefined
                ? sanitizeText(contact.email, 160) || null
                : current.contact.email,
            officeHours:
              contact.officeHours !== undefined
                ? officeHoursObj && (officeHoursObj.en || officeHoursObj.gu)
                  ? sanitizeBilingual(officeHoursObj, 200)
                  : null
                : current.contact.officeHours,
            phoneStatus:
              contact.phone !== undefined
                ? contact.phone
                  ? ('verified' as VerificationStatus)
                  : ('pending_school_confirmation' as VerificationStatus)
                : current.contact.phoneStatus,
            emailStatus:
              contact.email !== undefined
                ? contact.email
                  ? ('verified' as VerificationStatus)
                  : ('pending_school_confirmation' as VerificationStatus)
                : current.contact.emailStatus,
            officeHoursStatus:
              contact.officeHours !== undefined
                ? officeHoursObj?.en
                  ? ('verified' as VerificationStatus)
                  : ('pending_school_confirmation' as VerificationStatus)
                : current.contact.officeHoursStatus,
          },
          identity: {
            ...current.identity,
            officialEndorsementStatus:
              session.role === 'super_admin' &&
              identity.officialEndorsementStatus === 'officially_endorsed'
                ? ('officially_endorsed' as const)
                : identity.officialEndorsementStatus === 'draft_volunteer_portal'
                  ? ('draft_volunteer_portal' as const)
                  : current.identity.officialEndorsementStatus,
          },
          about: {
            ...current.about,
            introduction: about.introduction
              ? sanitizeBilingual(about.introduction, 3000)
              : current.about.introduction,
            history: about.history ? sanitizeBilingual(about.history, 4000) : current.about.history,
            mission: about.mission ? sanitizeBilingual(about.mission, 2000) : current.about.mission,
            vision: about.vision ? sanitizeBilingual(about.vision, 2000) : current.about.vision,
            leadershipMessageApproved:
              about.leadershipMessageApproved !== undefined
                ? Boolean(about.leadershipMessageApproved)
                : current.about.leadershipMessageApproved,
            leadershipMessage: about.leadershipMessage
              ? sanitizeBilingual(about.leadershipMessage, 3000)
              : current.about.leadershipMessage,
            leadershipAuthor: about.leadershipAuthor
              ? sanitizeBilingual(about.leadershipAuthor, 200)
              : current.about.leadershipAuthor,
          },
          announcementTicker: ticker
            ? {
                enabled: Boolean(ticker.enabled),
                label: sanitizeBilingual(ticker.label, 80),
                message: sanitizeBilingual(ticker.message, 500),
                backgroundColor: sanitizeHexColor(
                  ticker.backgroundColor,
                  current.announcementTicker.backgroundColor,
                ),
                textColor: sanitizeHexColor(
                  ticker.textColor,
                  current.announcementTicker.textColor,
                ),
                fontSizePx: Math.min(
                  24,
                  Math.max(
                    12,
                    Math.round(
                      Number(ticker.fontSizePx) || current.announcementTicker.fontSizePx || 15,
                    ),
                  ),
                ),
                speedSeconds: Math.min(
                  60,
                  Math.max(
                    10,
                    Math.round(
                      Number(ticker.speedSeconds) || current.announcementTicker.speedSeconds || 26,
                    ),
                  ),
                ),
                linkUrl: sanitizeSafeAssetOrRouteUrl(ticker.linkUrl),
              }
            : current.announcementTicker,
          welcomePopup: popup
            ? {
                enabled: Boolean(popup.enabled),
                contentType:
                  popup.contentType === 'document' ? ('document' as const) : ('image' as const),
                title: sanitizeBilingual(popup.title, 200),
                description: sanitizeBilingual(popup.description, 1200),
                imageUrl: sanitizeSafeAssetOrRouteUrl(popup.imageUrl),
                documentUrl: sanitizeSafeAssetOrRouteUrl(popup.documentUrl),
                documentLabel: sanitizeBilingual(popup.documentLabel, 200),
                documentType:
                  popup.documentType === 'word'
                    ? ('word' as const)
                    : popup.documentType === 'other'
                      ? ('other' as const)
                      : ('pdf' as const),
                ctaLabel: sanitizeBilingual(popup.ctaLabel, 100),
                ctaUrl: sanitizeSafeAssetOrRouteUrl(popup.ctaUrl),
              }
            : current.welcomePopup,
          updatedAt: new Date().toISOString(),
        };

        await db
          .prepare(
            `INSERT INTO school_settings (id, payload_json, updated_at)
             VALUES (?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at`,
          )
          .bind(nextSettings.id, JSON.stringify(nextSettings), nextSettings.updatedAt)
          .run();

        await appendAuditLog(db, {
          actorEmail: session.email,
          actorRole: session.role,
          action: 'UPDATE_SETTINGS',
          entityType: 'settings',
          entityId: nextSettings.id,
          summary: 'Updated school settings, theme palette, ticker, or welcome popup modal',
        });

        return jsonResponse(nextSettings);
      }

      // --- Admin User Management (super_admin ONLY) ---
      if (method === 'POST' && pathname === '/api/admin/users') {
        const authCheck = await requireRole(request, env, ['super_admin']);
        if ('response' in authCheck) return authCheck.response;
        const { session } = authCheck;
        const body = await readJsonBody(request);
        if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

        const email = sanitizeText(body.email, 160).toLowerCase();
        const displayName = sanitizeText(body.displayName, 120);
        const password = typeof body.password === 'string' ? body.password : '';
        const role: AdminRole =
          body.role === 'super_admin' || body.role === 'content_admin' || body.role === 'editor'
            ? body.role
            : 'editor';

        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return jsonResponse({ error: 'Valid email is required.' }, 400);
        }
        if (!displayName || password.length < 10) {
          return jsonResponse(
            { error: 'Display name and a password of at least 10 characters are required.' },
            400,
          );
        }

        const existingUser = await db
          .prepare(`SELECT id FROM admin_users WHERE email = ? LIMIT 1`)
          .bind(email)
          .first<{ id: string }>();
        if (existingUser) {
          return jsonResponse({ error: 'An account with this email already exists.' }, 409);
        }

        const { hash, salt } = await hashPasswordWeb(password);
        const now = new Date().toISOString();
        const id = `usr-${crypto.randomUUID().slice(0, 8)}`;

        await db
          .prepare(
            `INSERT INTO admin_users (id, email, display_name, role, password_hash, password_salt, is_active, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
          )
          .bind(id, email, displayName, role, hash, salt, now, now)
          .run();

        await appendAuditLog(db, {
          actorEmail: session.email,
          actorRole: session.role,
          action: 'CREATE_ADMIN_USER',
          entityType: 'auth',
          entityId: id,
          summary: `Added ${role} account for ${email}`,
        });

        return jsonResponse({ id, email, displayName, role, createdAt: now }, 201);
      }

      const userDeleteMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
      if (userDeleteMatch && method === 'DELETE') {
        const authCheck = await requireRole(request, env, ['super_admin']);
        if ('response' in authCheck) return authCheck.response;
        const { session } = authCheck;

        const targetId = decodeURIComponent(userDeleteMatch[1]);
        if (targetId === session.userId) {
          return jsonResponse(
            { error: 'You cannot delete your own active session account.' },
            400,
          );
        }

        const existingRow = await db
          .prepare(`SELECT id, email, role FROM admin_users WHERE id = ? LIMIT 1`)
          .bind(targetId)
          .first<{ id: string; email: string; role: string }>();
        if (!existingRow) return jsonResponse({ error: 'Account not found.' }, 404);

        await db.prepare(`DELETE FROM admin_users WHERE id = ?`).bind(targetId).run();
        await appendAuditLog(db, {
          actorEmail: session.email,
          actorRole: session.role,
          action: 'DELETE_ADMIN_USER',
          entityType: 'auth',
          entityId: existingRow.id,
          summary: `Removed admin account ${existingRow.email} (${existingRow.role})`,
        });
        return jsonResponse({ ok: true });
      }

      // --- Contact Inquiries ---
      const inquiryMatch = pathname.match(/^\/api\/admin\/inquiries\/([^/]+)$/);
      if (inquiryMatch) {
        const inquiryId = decodeURIComponent(inquiryMatch[1]);
        if (method === 'PUT') {
          const authCheck = await requireRole(request, env, ['super_admin', 'content_admin']);
          if ('response' in authCheck) return authCheck.response;
          const { session } = authCheck;
          const body = await readJsonBody(request);
          if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

          const existingRow = await db
            .prepare(`SELECT * FROM contact_submissions WHERE id = ? LIMIT 1`)
            .bind(inquiryId)
            .first();
          if (!existingRow) return jsonResponse({ error: 'Inquiry not found.' }, 404);
          const existing = mapContactRow(existingRow);

          const nextStatus = body.status === 'reviewed' ? 'reviewed' : 'new';
          await db
            .prepare(`UPDATE contact_submissions SET status = ? WHERE id = ?`)
            .bind(nextStatus, inquiryId)
            .run();

          await appendAuditLog(db, {
            actorEmail: session.email,
            actorRole: session.role,
            action: 'REVIEW_INQUIRY',
            entityType: 'contact',
            entityId: inquiryId,
            summary: `Marked contact inquiry from ${existing.senderName} as ${nextStatus}`,
          });

          return jsonResponse({ ...existing, status: nextStatus });
        }

        if (method === 'DELETE') {
          const authCheck = await requireRole(request, env, ['super_admin', 'content_admin']);
          if ('response' in authCheck) return authCheck.response;
          const { session } = authCheck;

          const existingRow = await db
            .prepare(`SELECT id, sender_name FROM contact_submissions WHERE id = ? LIMIT 1`)
            .bind(inquiryId)
            .first<{ id: string; sender_name: string }>();
          if (!existingRow) return jsonResponse({ error: 'Inquiry not found.' }, 404);

          await db.prepare(`DELETE FROM contact_submissions WHERE id = ?`).bind(inquiryId).run();
          await appendAuditLog(db, {
            actorEmail: session.email,
            actorRole: session.role,
            action: 'DELETE_INQUIRY',
            entityType: 'contact',
            entityId: existingRow.id,
            summary: `Deleted contact inquiry from ${existingRow.sender_name}`,
          });
          return jsonResponse({ ok: true });
        }
      }
    }

    return jsonResponse({ error: 'Not found' }, 404);
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse(
        {
          error:
            'D1 database tables have not been created yet. Apply the schema migration with: npx wrangler d1 migrations apply sxhs-gamdi-db --remote',
        },
        503,
      );
    }
    return jsonResponse({ error: 'Internal server error.' }, 500);
  }
}
