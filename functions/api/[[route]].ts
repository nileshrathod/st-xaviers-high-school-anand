/**
 * Cloudflare Pages Functions Production Adapter (/functions/api/[[route]].ts)
 *
 * Bridges the same REST contract used by local `server.ts` onto:
 *  - Cloudflare D1 (`env.DB`) using strictly parameterized prepared statements
 *  - Cloudflare R2 (`env.MEDIA_BUCKET`) keeping unpublished media private
 *  - Cloudflare Access / Server-Verified Auth (fails CLOSED if auth secrets are not configured!)
 *
 * NOTE: This file is executed by Cloudflare Pages Functions (Workers runtime),
 * not by Vite's browser bundler.
 */

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ success: boolean }>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

interface R2ObjectBody {
  body: ReadableStream;
  httpMetadata?: { contentType?: string };
}

interface R2Bucket {
  get(key: string): Promise<R2ObjectBody | null>;
  put(
    key: string,
    value: ArrayBuffer | Uint8Array | ReadableStream,
    options?: { httpMetadata?: { contentType?: string }; customMetadata?: Record<string, string> },
  ): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface CloudflareEnv {
  DB?: D1Database;
  MEDIA_BUCKET?: R2Bucket;
  SESSION_SECRET?: string;
  CF_ACCESS_AUD?: string;
  ADMIN_SUPER_PASSWORD?: string;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    },
  });
}

export async function onRequest(context: {
  request: Request;
  env: CloudflareEnv;
}): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const pathname = url.pathname;

  // 1. Public media delivery from R2 (strictly enforces approved + published check in D1)
  if (request.method === 'GET' && pathname.startsWith('/api/media/')) {
    const mediaId = pathname.replace('/api/media/', '').split('/')[0];
    if (!env.DB || !env.MEDIA_BUCKET) {
      return jsonResponse({ error: 'Cloudflare D1/R2 bindings are not yet configured.' }, 503);
    }

    const row = await env.DB.prepare(
      `SELECT id, optimized_key, original_key, mime_type, approval_status, status, album_id
       FROM media_assets WHERE id = ? LIMIT 1`,
    )
      .bind(mediaId)
      .first<{
        id: string;
        optimized_key: string;
        original_key: string;
        mime_type: string;
        approval_status: string;
        status: string;
        album_id: string | null;
      }>();

    if (!row) {
      return jsonResponse({ error: 'Media asset not found.' }, 404);
    }

    // Unpublished or unapproved media is NEVER served publicly
    if (row.status !== 'published' || row.approval_status !== 'approved') {
      return jsonResponse({ error: 'Unpublished media is restricted to authorized administrators.' }, 403);
    }

    const wantsOriginal = url.searchParams.get('variant') === 'original';
    let targetKey = row.optimized_key;

    if (wantsOriginal) {
      if (!row.album_id) {
        return jsonResponse({ error: 'Original download is not authorized.' }, 403);
      }
      const album = await env.DB.prepare(
        `SELECT allow_original_download FROM albums WHERE id = ? LIMIT 1`,
      )
        .bind(row.album_id)
        .first<{ allow_original_download: number }>();

      if (!album || album.allow_original_download !== 1) {
        return jsonResponse({ error: 'Original download is disabled for this album.' }, 403);
      }
      targetKey = row.original_key;
    }

    const obj = await env.MEDIA_BUCKET.get(targetKey);
    if (!obj) {
      return jsonResponse({ error: 'R2 object not found.' }, 404);
    }

    return new Response(obj.body, {
      status: 200,
      headers: {
        'Content-Type': obj.httpMetadata?.contentType || row.mime_type || 'image/webp',
        'Cache-Control': 'public, max-age=86400',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  // 2. Production Admin Safety Gate: Fail CLOSED if production authentication is not configured
  if (pathname.startsWith('/api/admin/') || pathname.startsWith('/api/auth/')) {
    const prodAuthConfigured = Boolean(env.CF_ACCESS_AUD || (env.SESSION_SECRET && env.ADMIN_SUPER_PASSWORD));
    if (!prodAuthConfigured) {
      return jsonResponse(
        {
          error:
            'Production administration is intentionally disabled until Cloudflare Access or SESSION_SECRET + ADMIN_SUPER_PASSWORD are configured in Cloudflare Pages Settings.',
        },
        503,
      );
    }
  }

  // 3. Public Site Endpoint backed by D1 when bound
  if (request.method === 'GET' && pathname === '/api/public/site') {
    if (!env.DB) {
      return jsonResponse({ error: 'Cloudflare D1 binding (DB) not configured yet.' }, 503);
    }
    const settingsRow = await env.DB.prepare(
      `SELECT payload_json FROM school_settings WHERE id = ? LIMIT 1`,
    )
      .bind('school-settings-primary')
      .first<{ payload_json: string }>();

    if (!settingsRow) {
      return jsonResponse({ error: 'D1 database is empty. Run initial seed migration.' }, 503);
    }

    return jsonResponse({
      settings: JSON.parse(settingsRow.payload_json),
      note: 'D1 connected. Complete Cloudflare Worker CRUD route wiring per docs/CLOUDFLARE_DEPLOYMENT_AND_COSTS.md.',
    });
  }

  return jsonResponse({ error: 'Not found' }, 404);
}
