import { BilingualText, Language } from '../types/content';

export interface ResolvedBilingual {
  text: string;
  isFallback: boolean;
}

export function resolveBilingual(
  field: BilingualText | null | undefined,
  lang: Language,
): ResolvedBilingual {
  if (!field) {
    return { text: '', isFallback: false };
  }
  if (lang === 'gu') {
    const gu = (field.gu || '').trim();
    if (gu.length > 0) {
      return { text: gu, isFallback: false };
    }
    return { text: (field.en || '').trim(), isFallback: Boolean(field.en?.trim()) };
  }
  const en = (field.en || '').trim();
  if (en.length > 0) {
    return { text: en, isFallback: false };
  }
  return { text: (field.gu || '').trim(), isFallback: Boolean(field.gu?.trim()) };
}

export function formatSchoolDate(dateStr: string | null | undefined, lang: Language): string {
  if (!dateStr) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  if (!match) return dateStr;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month, day));
  try {
    return new Intl.DateTimeFormat(lang === 'gu' ? 'gu-IN' : 'en-IN', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(dt);
  } catch {
    return dateStr;
  }
}

export function isValidSafeUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url, 'https://example.org');
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
