import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  Minimize2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { resolvePublicAssetUrl } from '../lib/assets';
import { resolveBilingual } from '../lib/bilingual';
import type { MediaAsset } from '../types/content';
import { MediaFrame } from './MediaFrame';

interface FullscreenImageViewerProps {
  photos: MediaAsset[];
  activeIndex: number | null;
  onIndexChange: (nextIndex: number | null) => void;
  allowOriginalDownload?: boolean;
  albumTitle?: string;
}

export function FullscreenImageViewer({
  photos,
  activeIndex,
  onIndexChange,
  allowOriginalDownload = false,
  albumTitle,
}: FullscreenImageViewerProps) {
  const { language, t } = useLanguage();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isBrowserFullscreen, setIsBrowserFullscreen] = useState(false);
  const [isZoomed, setIsZoomed] = useState(false);

  const activePhoto = activeIndex !== null ? photos[activeIndex] ?? null : null;

  // Reset zoom when switching images or closing
  useEffect(() => {
    setIsZoomed(false);
  }, [activeIndex]);

  // Sync browser fullscreen state
  useEffect(() => {
    const onFullscreenChange = () => {
      setIsBrowserFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  // Prevent background page scrolling while viewer is open
  useEffect(() => {
    if (activeIndex === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [activeIndex]);

  const handleClose = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {
        // Ignore fullscreen exit errors
      });
    }
    onIndexChange(null);
  };

  const toggleBrowserFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Some sandboxed iframes restrict native Fullscreen API;
      // the viewer already occupies 100vw x 100vh of the browser window.
      setIsZoomed((z) => !z);
    }
  };

  useEffect(() => {
    if (activeIndex === null || photos.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      } else if (e.key === 'ArrowRight') {
        onIndexChange((activeIndex + 1) % photos.length);
      } else if (e.key === 'ArrowLeft') {
        onIndexChange((activeIndex - 1 + photos.length) % photos.length);
      } else if (e.key === 'f' || e.key === 'F') {
        void toggleBrowserFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, photos.length]);

  if (!activePhoto || activeIndex === null) {
    return null;
  }

  const hasRealImage =
    activePhoto.storageDriver !== 'placeholder' && Boolean(activePhoto.publicUrl);
  const imageSrc = activePhoto.publicUrl ? resolvePublicAssetUrl(activePhoto.publicUrl) : null;
  const altText = resolveBilingual(activePhoto.altText, language).text;
  const captionText = resolveBilingual(activePhoto.caption, language).text;

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={altText}
      className="fixed inset-0 z-50 flex h-screen w-screen flex-col bg-black/95 text-white select-none"
    >
      {/* Top Bar */}
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-black/70 px-4 py-3 backdrop-blur-xs sm:px-6">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-semibold tabular-nums text-stone-200">
              {activeIndex + 1} / {photos.length}
            </span>
            {albumTitle && (
              <span className="hidden truncate text-xs text-stone-400 sm:inline">{albumTitle}</span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {hasRealImage && (
            <button
              type="button"
              onClick={() => setIsZoomed((prev) => !prev)}
              aria-label={isZoomed ? t('gallery.zoomOut') : t('gallery.zoomIn')}
              title={isZoomed ? t('gallery.zoomOut') : t('gallery.zoomIn')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-white/20 bg-white/5 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/15"
            >
              {isZoomed ? (
                <ZoomOut className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ZoomIn className="h-4 w-4" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {isZoomed ? t('gallery.zoomOut') : t('gallery.zoomIn')}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void toggleBrowserFullscreen()}
            aria-label={
              isBrowserFullscreen ? t('gallery.exitFullscreen') : t('gallery.viewFullscreen')
            }
            title={
              isBrowserFullscreen ? t('gallery.exitFullscreen') : t('gallery.viewFullscreen')
            }
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-white/20 bg-white/5 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/15"
          >
            {isBrowserFullscreen ? (
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
              {isBrowserFullscreen ? t('gallery.exitFullscreen') : t('gallery.viewFullscreen')}
            </span>
          </button>

          {allowOriginalDownload && hasRealImage && (
            <a
              href={
                activePhoto.storageDriver === 'local' || activePhoto.storageDriver === 'r2'
                  ? `/api/media/${activePhoto.id}?variant=original`
                  : imageSrc || '#'
              }
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-white/20 bg-white/5 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/15"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span className="hidden md:inline">{t('gallery.downloadOriginal')}</span>
            </a>
          )}

          <button
            type="button"
            onClick={handleClose}
            aria-label={t('gallery.lightboxClose')}
            title={t('gallery.lightboxClose')}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-white/20 bg-white/10 text-white transition-colors hover:bg-white/20"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Main Full-Window Image Stage */}
      <div
        className={`relative flex flex-1 items-center justify-center overflow-auto p-3 sm:p-6 ${
          isZoomed ? 'cursor-zoom-out' : ''
        }`}
      >
        {photos.length > 1 && (
          <button
            type="button"
            onClick={() => onIndexChange((activeIndex - 1 + photos.length) % photos.length)}
            aria-label={t('gallery.lightboxPrev')}
            className="fixed left-3 top-1/2 z-20 inline-flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/65 text-white shadow-lg transition-colors hover:bg-black/90 sm:left-6"
          >
            <ChevronLeft className="h-6 w-6" aria-hidden="true" />
          </button>
        )}

        {hasRealImage && imageSrc ? (
          <img
            src={imageSrc}
            alt={altText}
            referrerPolicy="no-referrer"
            onClick={() => setIsZoomed((prev) => !prev)}
            className={
              isZoomed
                ? 'max-h-none max-w-none cursor-zoom-out rounded shadow-2xl'
                : 'max-h-[calc(100vh-190px)] max-w-[94vw] cursor-zoom-in rounded object-contain shadow-2xl'
            }
          />
        ) : (
          <div className="w-full max-w-4xl">
            <MediaFrame media={activePhoto} aspectClass="aspect-video" className="rounded-md" />
          </div>
        )}

        {photos.length > 1 && (
          <button
            type="button"
            onClick={() => onIndexChange((activeIndex + 1) % photos.length)}
            aria-label={t('gallery.lightboxNext')}
            className="fixed right-3 top-1/2 z-20 inline-flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/65 text-white shadow-lg transition-colors hover:bg-black/90 sm:right-6"
          >
            <ChevronRight className="h-6 w-6" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Bottom Caption + Thumbnail Strip */}
      <div className="shrink-0 border-t border-white/10 bg-black/80 px-4 py-3 text-center backdrop-blur-xs">
        <p className="mx-auto max-w-4xl text-sm font-medium text-stone-100">{captionText}</p>
        <p className="mt-0.5 text-xs text-stone-400">
          {activePhoto.sourceAttribution}
          {!allowOriginalDownload ? ` · ${t('gallery.downloadRestricted')}` : ''}
        </p>

        {photos.length > 1 && (
          <div className="mx-auto mt-3 flex max-w-5xl items-center justify-center gap-2 overflow-x-auto pb-1">
            {photos.map((photo, idx) => {
              const thumbSrc = photo.publicUrl ? resolvePublicAssetUrl(photo.publicUrl) : null;
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => onIndexChange(idx)}
                  aria-label={`${idx + 1}: ${resolveBilingual(photo.altText, language).text}`}
                  className={`relative h-12 w-16 shrink-0 overflow-hidden rounded border-2 transition-all ${
                    isSelected
                      ? 'border-white opacity-100 ring-1 ring-white'
                      : 'border-transparent opacity-55 hover:opacity-90'
                  }`}
                >
                  {thumbSrc && photo.storageDriver !== 'placeholder' ? (
                    <img
                      src={thumbSrc}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center bg-stone-800 text-[10px] text-stone-300">
                      {idx + 1}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
