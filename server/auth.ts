import crypto from 'crypto';
import { AdminRole, AdminUserPublic } from '../src/types/content';
import { StoredAdminUser } from './store';

// Read signing secret from environment with in-memory random fallback for local dev
const SESSION_SECRET =
  (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : null) || crypto.randomBytes(32).toString('hex');

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

export interface VerifiedSession {
  userId: string;
  email: string;
  displayName: string;
  role: AdminRole;
  exp: number;
}

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(password: string, hash: string, salt: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const stored = Buffer.from(hash, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

export function timingSafeStringMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    // Compare against itself to keep timing flat before returning false
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function signSessionToken(user: {
  id: string;
  email: string;
  displayName: string;
  role: AdminRole;
}): string {
  const payload: VerifiedSession = {
    userId: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${sig}`;
}

export function verifySessionToken(token: string | null | undefined): VerifiedSession | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  if (!timingSafeStringMatch(providedSig, expectedSig)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as VerifiedSession;
    if (!parsed.userId || !parsed.email || !parsed.role || typeof parsed.exp !== 'number') {
      return null;
    }
    if (Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function toPublicUser(u: StoredAdminUser): AdminUserPublic {
  return {
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    role: u.role,
    createdAt: u.createdAt,
  };
}

export function getEnvSuperAdminConfig(): { configured: boolean; email: string; password: string } {
  const password = (process.env.ADMIN_SUPER_PASSWORD || '').trim();
  const email = (process.env.ADMIN_SUPER_EMAIL || 'admin@xaviersgamdi.local').trim().toLowerCase();
  return {
    configured: password.length >= 10,
    email,
    password,
  };
}
