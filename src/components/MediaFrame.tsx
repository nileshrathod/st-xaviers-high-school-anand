import { useState } from 'react';
import { Camera } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { resolvePublicAssetUrl } from '../lib/assets';
import { resolveBilingual } from '../lib/bilingual';
import { MediaAsset } from '../types/content';

interface MediaFrameProps {
  media?: MediaAsset | null;
  aspectClass?: string;
  className?: string;
  priority?: boolean;
  showStorageKey?: boolean;
  fallbackLabel?: string;
}

/**
 * Renders verified uploaded photography when available, or a clearly labeled
 * replaceable archival placeholder frame when official school photos are pending.
 * Never fabricates AI images or displays broken image frames.
 */
export function MediaFrame({
  media,
  aspectClass = 'aspect-[16/10]',
  className = '',
  priority = false,
  showStorageKey = false,
  fallbackLabel,
}: MediaFrameProps) {
  const { language, t } = useLanguage();
  const [imgFailed, setImgFailed] = useState(false);

  const hasRealImage = Boolean(
    media && media.storageDriver !== 'placeholder' && media.publicUrl && !imgFailed,
  );

  const altText = media
    ? resolveBilingual(media.altText, language).text
    : fallbackLabel || t('gallery.placeholderCaption');

  const captionText = media
    ? resolveBilingual(media.caption, language).text
    : fallbackLabel || t('gallery.placeholderCaption');

  if (hasRealImage && media?.publicUrl) {
    return (
      <div className={`relative overflow-hidden bg-surface ${aspectClass} ${className}`}>
        <img
          src={resolvePublicAssetUrl(media.publicUrl)}
          alt={altText}
          loading={priority ? 'eager' : 'lazy'}
          decoding={priority ? 'sync' : 'async'}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      role="img"
      aria-label={altText}
      className={`relative flex flex-col justify-between overflow-hidden border border-line bg-surface p-5 sm:p-6 ${aspectClass} ${className}`}
    >
      {/* Subtle architectural archival grid pattern */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.06] dark:opacity-[0.09]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern id="arch-grid" width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M 32 0 L 0 0 0 32" fill="none" stroke="currentColor" strokeWidth="0.75" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#arch-grid)" />
      </svg>

      <div className="relative z-10 flex items-center justify-between gap-2 text-xs text-ink-subtle">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Camera className="h-3.5 w-3.5 text-heritage" aria-hidden="true" />
          <span>{t('site.pendingVerification')}</span>
        </span>
        {showStorageKey && media?.optimizedKey && (
          <span className="hidden truncate font-mono text-[11px] sm:inline" title={media.optimizedKey}>
            {media.optimizedKey}
          </span>
        )}
      </div>

      <div className="relative z-10 my-auto py-3">
        <p className="max-w-md font-serif text-base font-medium leading-snug text-ink sm:text-lg">
          {captionText}
        </p>
      </div>

      <div className="relative z-10 flex items-center justify-between border-t border-line pt-3 text-xs text-ink-muted">
        <span>{t('gallery.placeholderCaption')}</span>
      </div>
    </div>
  );
}
