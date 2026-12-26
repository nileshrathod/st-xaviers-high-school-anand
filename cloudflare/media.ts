/**
 * Cloudflare Workers-compatible binary validation and EXIF stripping utilities
 * (pure Uint8Array — zero Node.js Buffer/fs dependencies).
 */

export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_DOCUMENT_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_IMAGE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export function decodeBase64ToBytes(rawInput: string): Uint8Array | null {
  try {
    const raw = rawInput.includes(',') ? rawInput.split(',')[1] : rawInput;
    const binary = atob(raw.replace(/\s+/g, ''));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export function estimateBase64Bytes(rawInput: string): number {
  const raw = rawInput.includes(',') ? rawInput.split(',')[1] : rawInput;
  return Math.floor((raw.length * 3) / 4);
}

function asciiSlice(bytes: Uint8Array, start: number, end: number): string {
  let out = '';
  for (let i = start; i < end && i < bytes.length; i += 1) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

export function validateImageBytes(
  bytes: Uint8Array,
  declaredMime: string,
): { valid: boolean; mimeType?: string; ext?: string; error?: string } {
  if (!bytes || bytes.length === 0) {
    return { valid: false, error: 'Empty image payload.' };
  }
  if (bytes.length > MAX_IMAGE_UPLOAD_BYTES) {
    return { valid: false, error: 'Image exceeds the 5 MB upload limit.' };
  }

  const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a;
  const isWebp =
    bytes.length >= 12 &&
    asciiSlice(bytes, 0, 4) === 'RIFF' &&
    asciiSlice(bytes, 8, 12) === 'WEBP';

  let detected: string | null = null;
  if (isJpeg) detected = 'image/jpeg';
  else if (isPng) detected = 'image/png';
  else if (isWebp) detected = 'image/webp';

  if (!detected || !(detected in ALLOWED_IMAGE_EXTENSIONS)) {
    return {
      valid: false,
      error: 'Unsupported image format. Only JPEG, PNG, and WebP files are permitted.',
    };
  }

  if (
    declaredMime &&
    declaredMime !== detected &&
    !(declaredMime === 'image/jpg' && detected === 'image/jpeg')
  ) {
    return {
      valid: false,
      error: 'File contents do not match the declared image MIME type.',
    };
  }

  return { valid: true, mimeType: detected, ext: ALLOWED_IMAGE_EXTENSIONS[detected] };
}

export function validateDocumentBytes(
  bytes: Uint8Array,
  fileName: string,
): { valid: boolean; mimeType?: string; ext?: string; fileType?: 'pdf' | 'word'; error?: string } {
  if (!bytes || bytes.length === 0) {
    return { valid: false, error: 'Empty document payload.' };
  }
  if (bytes.length > MAX_DOCUMENT_UPLOAD_BYTES) {
    return { valid: false, error: 'Document exceeds the 10 MB upload limit.' };
  }

  const lowerName = (fileName || '').toLowerCase();
  const isPdf = bytes.length >= 5 && asciiSlice(bytes, 0, 5) === '%PDF-';
  const isZipDocx =
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04 &&
    (lowerName.endsWith('.docx') || !lowerName);
  const isLegacyDoc =
    bytes.length >= 4 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0;

  if (isPdf) {
    return { valid: true, mimeType: 'application/pdf', ext: 'pdf', fileType: 'pdf' };
  }
  if (isZipDocx) {
    return {
      valid: true,
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ext: 'docx',
      fileType: 'word',
    };
  }
  if (isLegacyDoc) {
    return { valid: true, mimeType: 'application/msword', ext: 'doc', fileType: 'word' };
  }

  return {
    valid: false,
    error: 'Unsupported document format. Please upload a valid PDF (.pdf) or Word (.doc / .docx) file.',
  };
}

/**
 * Strips JPEG APP1 (EXIF / GPS), APP13 (IPTC), and COM segments from public derivative bytes.
 */
export function stripJpegExifBytes(bytes: Uint8Array): { cleaned: Uint8Array; stripped: boolean } {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return { cleaned: bytes, stripped: false };
  }

  const chunks: Uint8Array[] = [bytes.subarray(0, 2)];
  let offset = 2;
  let stripped = false;

  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) {
      chunks.push(bytes.subarray(offset));
      break;
    }
    const marker = bytes[offset + 1];
    if (marker === 0xda || marker === 0xd9) {
      chunks.push(bytes.subarray(offset));
      break;
    }
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      chunks.push(bytes.subarray(offset, offset + 2));
      offset += 2;
      continue;
    }

    const segmentLength = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (segmentLength < 2 || offset + 2 + segmentLength > bytes.length) {
      chunks.push(bytes.subarray(offset));
      break;
    }

    if (marker === 0xe1 || marker === 0xed || marker === 0xfe) {
      stripped = true;
      offset += 2 + segmentLength;
      continue;
    }

    chunks.push(bytes.subarray(offset, offset + 2 + segmentLength));
    offset += 2 + segmentLength;
  }

  const totalLen = chunks.reduce((sum, c) => sum + c.length, 0);
  const cleaned = new Uint8Array(totalLen);
  let pos = 0;
  for (const chunk of chunks) {
    cleaned.set(chunk, pos);
    pos += chunk.length;
  }

  return { cleaned, stripped };
}

export function buildSchoolMediaPrefix(categoryFolder: string, year?: number): string {
  const safeFolder = categoryFolder.toLowerCase().replace(/[^a-z0-9-]/g, '') || 'general';
  if (safeFolder === 'staff' || safeFolder === 'campus') {
    return `school-media/${safeFolder}`;
  }
  const safeYear = year && year >= 1948 && year <= 2100 ? year : new Date().getFullYear();
  return `school-media/events/${safeYear}/${safeFolder}`;
}
