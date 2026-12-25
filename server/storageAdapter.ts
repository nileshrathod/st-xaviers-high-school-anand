import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export interface MediaStorageAdapter {
  readonly driver: 'local' | 'r2';
  saveImage(params: {
    prefix: string;
    buffer: Buffer;
    mimeType: string;
  }): Promise<{
    originalKey: string;
    optimizedKey: string;
    sizeBytes: number;
    exifStripped: boolean;
  }>;
  readImage(key: string): Promise<{ buffer: Buffer; mimeType: string } | null>;
  deleteImage(key: string): Promise<void>;
}

const ALLOWED_MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Validates file buffer using magic bytes rather than trusting client-provided extension/MIME.
 */
export function validateImageBuffer(
  buffer: Buffer,
  declaredMime: string,
): { valid: boolean; mimeType?: string; error?: string } {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { valid: false, error: 'Empty image payload' };
  }
  if (buffer.length > MAX_IMAGE_UPLOAD_BYTES) {
    return { valid: false, error: 'Image exceeds the 5 MB upload limit' };
  }

  // Check JPEG magic bytes: FF D8 FF
  const isJpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  // Check PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;
  // Check WebP magic bytes: RIFF....WEBP
  const isWebp =
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  let detected: string | null = null;
  if (isJpeg) detected = 'image/jpeg';
  else if (isPng) detected = 'image/png';
  else if (isWebp) detected = 'image/webp';

  if (!detected || !(detected in ALLOWED_MIME_EXTENSIONS)) {
    return {
      valid: false,
      error: 'Unsupported image format. Only JPEG, PNG, and WebP files are permitted.',
    };
  }

  if (declaredMime && declaredMime !== detected && !(declaredMime === 'image/jpg' && detected === 'image/jpeg')) {
    return {
      valid: false,
      error: 'File contents do not match the declared image MIME type.',
    };
  }

  return { valid: true, mimeType: detected };
}

/**
 * Strips JPEG APP1 (EXIF / GPS) and APP13 (IPTC) segments from public derivative buffers
 * to protect student and campus location privacy without requiring native C++ dependencies.
 */
export function stripJpegExifMetadata(buffer: Buffer): { cleaned: Buffer; stripped: boolean } {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
    return { cleaned: buffer, stripped: false };
  }

  const chunks: Buffer[] = [buffer.subarray(0, 2)]; // SOI
  let offset = 2;
  let stripped = false;

  while (offset + 4 <= buffer.length) {
    if (buffer[offset] !== 0xff) {
      // Malformed marker, append remainder safely
      chunks.push(buffer.subarray(offset));
      break;
    }
    const marker = buffer[offset + 1];
    // Start of Scan (DA) or End of Image (D9) -> copy rest intact
    if (marker === 0xda || marker === 0xd9) {
      chunks.push(buffer.subarray(offset));
      break;
    }
    // Standalone markers without length
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      chunks.push(buffer.subarray(offset, offset + 2));
      offset += 2;
      continue;
    }

    const segmentLength = buffer.readUInt16BE(offset + 2);
    if (segmentLength < 2 || offset + 2 + segmentLength > buffer.length) {
      chunks.push(buffer.subarray(offset));
      break;
    }

    // APP1 (0xE1 = EXIF/XMP/GPS), APP2 (0xE2), APP13 (0xED = IPTC), COM (0xFE)
    if (marker === 0xe1 || marker === 0xed || marker === 0xfe) {
      stripped = true;
      offset += 2 + segmentLength;
      continue;
    }

    chunks.push(buffer.subarray(offset, offset + 2 + segmentLength));
    offset += 2 + segmentLength;
  }

  return { cleaned: Buffer.concat(chunks), stripped };
}

export function buildSchoolMediaPrefix(categoryFolder: string, year?: number): string {
  const safeFolder = categoryFolder.toLowerCase().replace(/[^a-z0-9-]/g, '') || 'general';
  if (safeFolder === 'staff' || safeFolder === 'campus') {
    return `school-media/${safeFolder}`;
  }
  const safeYear = year && year >= 1948 && year <= 2100 ? year : new Date().getFullYear();
  return `school-media/events/${safeYear}/${safeFolder}`;
}

export class LocalDevStorageAdapter implements MediaStorageAdapter {
  readonly driver = 'local' as const;
  private readonly baseDir: string;

  constructor(baseDir: string) {
    this.baseDir = path.resolve(baseDir);
    fs.mkdirSync(this.baseDir, { recursive: true });
  }

  private resolveSafePath(objectKey: string): string {
    const cleanKey = objectKey.replace(/^\/+/, '').replace(/\\/g, '/');
    if (cleanKey.includes('..') || cleanKey.includes('\0')) {
      throw new Error('Invalid media key');
    }
    const resolved = path.resolve(this.baseDir, cleanKey);
    if (!resolved.startsWith(this.baseDir + path.sep)) {
      throw new Error('Media path escapes storage root');
    }
    return resolved;
  }

  async saveImage(params: {
    prefix: string;
    buffer: Buffer;
    mimeType: string;
  }): Promise<{
    originalKey: string;
    optimizedKey: string;
    sizeBytes: number;
    exifStripped: boolean;
  }> {
    const ext = ALLOWED_MIME_EXTENSIONS[params.mimeType] || 'jpg';
    const mediaUuid = crypto.randomUUID();
    const cleanPrefix = params.prefix.replace(/^\/+|\/+$/g, '');

    const originalKey = `${cleanPrefix}/original/${mediaUuid}.${ext}`;
    const optimizedKey = `${cleanPrefix}/optimized/${mediaUuid}.${ext}`;

    const origPath = this.resolveSafePath(originalKey);
    const optPath = this.resolveSafePath(optimizedKey);

    fs.mkdirSync(path.dirname(origPath), { recursive: true });
    fs.mkdirSync(path.dirname(optPath), { recursive: true });

    // Store original in private original prefix
    await fs.promises.writeFile(origPath, params.buffer);

    // Strip EXIF/GPS metadata for public derivative
    let publicBuffer = params.buffer;
    let exifStripped = params.mimeType !== 'image/jpeg';
    if (params.mimeType === 'image/jpeg') {
      const strippedResult = stripJpegExifMetadata(params.buffer);
      publicBuffer = strippedResult.cleaned;
      exifStripped = true;
    }

    await fs.promises.writeFile(optPath, publicBuffer);

    return {
      originalKey,
      optimizedKey,
      sizeBytes: publicBuffer.length,
      exifStripped,
    };
  }

  async readImage(key: string): Promise<{ buffer: Buffer; mimeType: string } | null> {
    try {
      const filePath = this.resolveSafePath(key);
      const buffer = await fs.promises.readFile(filePath);
      const ext = path.extname(filePath).toLowerCase();
      const mimeType =
        ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      return { buffer, mimeType };
    } catch {
      return null;
    }
  }

  async deleteImage(key: string): Promise<void> {
    try {
      const filePath = this.resolveSafePath(key);
      await fs.promises.unlink(filePath);
    } catch {
      // ignore missing file during cleanup
    }
  }
}
