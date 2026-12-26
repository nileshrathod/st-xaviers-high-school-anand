/**
 * Cloudflare Pages Functions runtime types (Web/Workers standard — no Node.js globals).
 * Kept outside `/functions` so Cloudflare Pages does not expose helper modules as routes.
 */

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: boolean }>;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  run(): Promise<{ success: boolean; meta?: Record<string, unknown> }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<Array<{ results: T[]; success: boolean }>>;
}

export interface R2ObjectBody {
  body: ReadableStream;
  httpMetadata?: { contentType?: string };
  size?: number;
}

export interface R2Bucket {
  get(key: string): Promise<R2ObjectBody | null>;
  put(
    key: string,
    value: ArrayBuffer | Uint8Array | ReadableStream,
    options?: { httpMetadata?: { contentType?: string }; customMetadata?: Record<string, string> },
  ): Promise<unknown>;
  delete(key: string | string[]): Promise<void>;
}

export interface CloudflareEnv {
  /** Bound to Cloudflare D1 database `sxhs-gamdi-db` */
  DB?: D1Database;
  /** Optional R2 bucket for direct binary image/document uploads */
  MEDIA_BUCKET?: R2Bucket;
  /** Encrypted Pages Secret (>= 16 chars; recommend 32-byte hex via `openssl rand -hex 32`) */
  SESSION_SECRET?: string;
  /** Optional Super Administrator email (defaults to admin@xaviersgamdi.local if ADMIN_SUPER_PASSWORD is set) */
  ADMIN_SUPER_EMAIL?: string;
  /** Encrypted Pages Secret (>= 10 chars) for server-side Super Admin sign-in */
  ADMIN_SUPER_PASSWORD?: string;
  /** Optional Cloudflare Access Zero Trust team domain (e.g. yourteam.cloudflareaccess.com) */
  CF_ACCESS_TEAM_DOMAIN?: string;
  /** Optional Cloudflare Access Application Audience (AUD) tag */
  CF_ACCESS_AUD?: string;
  /** Set to "true" temporarily only if you intentionally want one-time /admin first-run claim without ADMIN_SUPER_PASSWORD */
  ALLOW_INITIAL_ADMIN_SETUP?: string;
  APP_ENV?: string;
  PUBLIC_MEDIA_BASE_URL?: string;
}

export interface PagesFunctionContext {
  request: Request;
  env: CloudflareEnv;
  params: Record<string, string | string[]>;
}
