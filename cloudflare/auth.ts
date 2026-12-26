import { AdminRole, AdminUserPublic } from '../src/types/content';
import { CloudflareEnv, D1Database } from './types';

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const PBKDF2_ITERATIONS = 100_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export interface VerifiedSession {
  userId: string;
  email: string;
  displayName: string;
  role: AdminRole;
  exp: number;
  authSource?: 'bearer' | 'cf_access';
}

export interface StoredD1AdminUser {
  id: string;
  email: string;
  display_name: string;
  role: AdminRole;
  password_hash: string;
  password_salt: string;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface AuthConfigStatus {
  hasSessionSecret: boolean;
  hasEnvSuperAdmin: boolean;
  hasCfAccess: boolean;
  allowPublicSetup: boolean;
  envSuperEmail: string;
  envSuperPassword: string;
  prodAuthEnabled: boolean;
  disabledReason: string | null;
}

export function getAuthConfigStatus(env: CloudflareEnv): AuthConfigStatus {
  const sessionSecret = (env.SESSION_SECRET || '').trim();
  const envSuperPassword = (env.ADMIN_SUPER_PASSWORD || '').trim();
  const envSuperEmail = (env.ADMIN_SUPER_EMAIL || 'admin@xaviersgamdi.local').trim().toLowerCase();
  const cfTeamDomain = (env.CF_ACCESS_TEAM_DOMAIN || '').trim();
  const cfAud = (env.CF_ACCESS_AUD || '').trim();

  const hasSessionSecret = sessionSecret.length >= 16;
  const hasEnvSuperAdmin = envSuperPassword.length >= 10;
  const hasCfAccess = Boolean(cfTeamDomain && cfAud);
  const allowPublicSetup = (env.ALLOW_INITIAL_ADMIN_SETUP || '').trim().toLowerCase() === 'true';

  // Fail closed unless either Cloudflare Access (domain + AUD) OR SESSION_SECRET is configured.
  const prodAuthEnabled = hasCfAccess || hasSessionSecret;

  let disabledReason: string | null = null;
  if (!prodAuthEnabled) {
    disabledReason =
      'Production administration is disabled until SESSION_SECRET + ADMIN_SUPER_PASSWORD (or Cloudflare Access CF_ACCESS_TEAM_DOMAIN + CF_ACCESS_AUD) are configured as encrypted Secrets in Cloudflare Pages Settings.';
  }

  return {
    hasSessionSecret,
    hasEnvSuperAdmin,
    hasCfAccess,
    allowPublicSetup,
    envSuperEmail,
    envSuperPassword,
    prodAuthEnabled,
    disabledReason,
  };
}

export function toPublicUserFromRow(row: StoredD1AdminUser): AdminUserPublic {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    createdAt: row.created_at,
  };
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> | null {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) return null;
  const bytes = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> | null {
  try {
    const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) {
    let diff = 1;
    for (let i = 0; i < a.length; i += 1) {
      diff |= a[i] ^ a[i];
    }
    return diff === 0 && false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export function timingSafeStringMatch(a: string, b: string): boolean {
  return timingSafeEqualBytes(encoder.encode(a), encoder.encode(b));
}

/**
 * Web Crypto PBKDF2-SHA256 password hashing (100,000 iterations, 16-byte random salt).
 */
export async function hashPasswordWeb(
  password: string,
  existingSaltHex?: string,
): Promise<{ hash: string; salt: string }> {
  let saltBytes: Uint8Array<ArrayBuffer>;
  if (existingSaltHex) {
    const parsed = hexToBytes(existingSaltHex);
    if (!parsed) throw new Error('Invalid password salt');
    saltBytes = parsed;
  } else {
    saltBytes = new Uint8Array(new ArrayBuffer(16));
    crypto.getRandomValues(saltBytes);
  }

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );

  const saltHex = bytesToHex(saltBytes);
  const hashHex = bytesToHex(new Uint8Array(derivedBits));
  return {
    hash: `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${hashHex}`,
    salt: saltHex,
  };
}

export async function verifyPasswordWeb(
  password: string,
  storedHash: string,
  storedSaltHex: string,
): Promise<boolean> {
  try {
    if (!storedHash.startsWith('pbkdf2_sha256$')) {
      return false;
    }
    const parts = storedHash.split('$');
    if (parts.length !== 3) return false;
    const iterations = Number(parts[1]);
    const expectedBytes = hexToBytes(parts[2]);
    const saltBytes = hexToBytes(storedSaltHex);
    if (!expectedBytes || !saltBytes || !Number.isFinite(iterations) || iterations < 10_000 || iterations > 100_000) {
      return false;
    }

    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      encoder.encode(password),
      'PBKDF2',
      false,
      ['deriveBits'],
    );
    const derivedBits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: saltBytes,
        iterations,
        hash: 'SHA-256',
      },
      keyMaterial,
      expectedBytes.length * 8,
    );
    return timingSafeEqualBytes(new Uint8Array(derivedBits), expectedBytes);
  } catch {
    return false;
  }
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export async function signSessionTokenWeb(
  user: { id: string; email: string; displayName: string; role: AdminRole },
  sessionSecret: string,
): Promise<string> {
  const payload: VerifiedSession = {
    userId: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encodedPayload = bytesToBase64Url(encoder.encode(JSON.stringify(payload)));
  const key = await importHmacKey(sessionSecret);
  const sigBuffer = await crypto.subtle.sign('HMAC', key, encoder.encode(encodedPayload));
  const sig = bytesToBase64Url(new Uint8Array(sigBuffer));
  return `${encodedPayload}.${sig}`;
}

export async function verifySessionTokenWeb(
  token: string | null | undefined,
  sessionSecret: string | undefined,
): Promise<VerifiedSession | null> {
  if (!token || !sessionSecret || sessionSecret.trim().length < 16) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;
  const sigBytes = base64UrlToBytes(providedSig);
  if (!sigBytes) return null;

  try {
    const key = await importHmacKey(sessionSecret.trim());
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes,
      encoder.encode(encodedPayload),
    );
    if (!valid) return null;

    const payloadBytes = base64UrlToBytes(encodedPayload);
    if (!payloadBytes) return null;
    const parsed = JSON.parse(decoder.decode(payloadBytes)) as VerifiedSession;
    if (!parsed.userId || !parsed.email || !parsed.role || typeof parsed.exp !== 'number') {
      return null;
    }
    if (Date.now() > parsed.exp) {
      return null;
    }
    return { ...parsed, authSource: 'bearer' };
  } catch {
    return null;
  }
}

// Cache Cloudflare Access JWKS in isolate memory briefly (5 minutes)
let cachedJwks: { domain: string; keys: JsonWebKey[]; fetchedAt: number } | null = null;

async function fetchCfAccessJwks(teamDomain: string): Promise<JsonWebKey[]> {
  const cleanHost = teamDomain.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  // Restrict strictly to valid Cloudflare Access team domain hostname characters
  if (!/^[a-zA-Z0-9.-]+$/.test(cleanHost)) {
    return [];
  }
  const now = Date.now();
  if (cachedJwks && cachedJwks.domain === cleanHost && now - cachedJwks.fetchedAt < 5 * 60 * 1000) {
    return cachedJwks.keys;
  }
  const res = await fetch(`https://${cleanHost}/cdn-cgi/access/certs`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return [];
  const json = (await res.json()) as { keys?: JsonWebKey[] };
  const keys = Array.isArray(json.keys) ? json.keys : [];
  cachedJwks = { domain: cleanHost, keys, fetchedAt: now };
  return keys;
}

/**
 * Cryptographically verifies a Cloudflare Access RS256 JWT (`Cf-Access-Jwt-Assertion`)
 * and maps the verified email to an active D1 `admin_users` account or configured `ADMIN_SUPER_EMAIL`.
 */
export async function verifyCloudflareAccessJwt(
  request: Request,
  env: CloudflareEnv,
  db?: D1Database,
): Promise<VerifiedSession | null> {
  const teamDomain = (env.CF_ACCESS_TEAM_DOMAIN || '').trim();
  const expectedAud = (env.CF_ACCESS_AUD || '').trim();
  const jwt = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!teamDomain || !expectedAud || !jwt) return null;

  const parts = jwt.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;

  try {
    const headerBytes = base64UrlToBytes(headerB64);
    const payloadBytes = base64UrlToBytes(payloadB64);
    const sigBytes = base64UrlToBytes(sigB64);
    if (!headerBytes || !payloadBytes || !sigBytes) return null;

    const header = JSON.parse(decoder.decode(headerBytes)) as { alg?: string; kid?: string };
    if (header.alg !== 'RS256') return null;

    const payload = JSON.parse(decoder.decode(payloadBytes)) as {
      aud?: string | string[];
      email?: string;
      exp?: number;
      nbf?: number;
      sub?: string;
    };

    const audList = Array.isArray(payload.aud) ? payload.aud : payload.aud ? [payload.aud] : [];
    if (!audList.includes(expectedAud)) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || nowSec >= payload.exp) return null;
    if (typeof payload.nbf === 'number' && nowSec < payload.nbf) return null;

    const email = (payload.email || '').trim().toLowerCase();
    if (!email) return null;

    const keys = await fetchCfAccessJwks(teamDomain);
    const candidateKeys = header.kid
      ? keys.filter((k) => (k as { kid?: string }).kid === header.kid)
      : keys;

    const signedData = encoder.encode(`${headerB64}.${payloadB64}`);
    let signatureVerified = false;
    for (const jwk of candidateKeys) {
      try {
        const pubKey = await crypto.subtle.importKey(
          'jwk',
          jwk,
          { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
          false,
          ['verify'],
        );
        const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', pubKey, sigBytes, signedData);
        if (ok) {
          signatureVerified = true;
          break;
        }
      } catch {
        // try next key
      }
    }

    if (!signatureVerified) return null;

    // Map verified email strictly to an authorized role (D1 admin_users or configured ADMIN_SUPER_EMAIL)
    if (db) {
      const row = await db
        .prepare(
          `SELECT id, email, display_name, role, is_active FROM admin_users WHERE email = ? AND is_active = 1 LIMIT 1`,
        )
        .bind(email)
        .first<{ id: string; email: string; display_name: string; role: AdminRole; is_active: number }>();
      if (row) {
        return {
          userId: row.id,
          email: row.email,
          displayName: row.display_name,
          role: row.role,
          exp: payload.exp * 1000,
          authSource: 'cf_access',
        };
      }
    }

    const configuredSuperEmail = (env.ADMIN_SUPER_EMAIL || '').trim().toLowerCase();
    if (configuredSuperEmail && timingSafeStringMatch(email, configuredSuperEmail)) {
      return {
        userId: payload.sub || 'cf-access-super-admin',
        email,
        displayName: 'Super Administrator (Cloudflare Access)',
        role: 'super_admin',
        exp: payload.exp * 1000,
        authSource: 'cf_access',
      };
    }

    return null;
  } catch {
    return null;
  }
}

export function extractBearerToken(request: Request): string | null {
  const header = request.headers.get('Authorization');
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

export async function resolveRequestSession(
  request: Request,
  env: CloudflareEnv,
  db?: D1Database,
): Promise<VerifiedSession | null> {
  // 1. Bearer HMAC-SHA256 session token
  const bearer = extractBearerToken(request);
  if (bearer && env.SESSION_SECRET) {
    const verified = await verifySessionTokenWeb(bearer, env.SESSION_SECRET);
    if (verified) {
      if (db && verified.userId.startsWith('usr-')) {
        const activeUser = await db
          .prepare(
            `SELECT id, email, display_name, role, is_active FROM admin_users WHERE id = ? AND is_active = 1 LIMIT 1`,
          )
          .bind(verified.userId)
          .first<{ id: string; email: string; display_name: string; role: AdminRole; is_active: number }>();
        if (!activeUser) {
          return null;
        }
        return {
          ...verified,
          email: activeUser.email,
          displayName: activeUser.display_name,
          role: activeUser.role,
        };
      }
      return verified;
    }
  }

  // 2. Cloudflare Access JWT (when CF_ACCESS_TEAM_DOMAIN & CF_ACCESS_AUD are configured)
  if (env.CF_ACCESS_TEAM_DOMAIN && env.CF_ACCESS_AUD) {
    const cfSession = await verifyCloudflareAccessJwt(request, env, db);
    if (cfSession) return cfSession;
  }

  return null;
}
