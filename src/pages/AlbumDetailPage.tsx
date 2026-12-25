import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, Download, Link2, X } from 'lucide-react';
import { MediaFrame } from '../components/MediaFrame';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteData } from '../contexts/SiteDataContext';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { resolveBilingual } from '../lib/bilingual';
import { NotFoundPage } from './NotFoundPage';

const PHOTOS_BATCH = 9;

export function AlbumDetailPage() {
  const { albumId } = useParams<{ albumId: string }>();
  const { language, t } = useLanguage();
  const { data } = useSiteData();

  const album = data.albums.find((a) => a.id === albumId || a.slug === albumId);
  const albumPhotos = album ? data.media.filter((m) => m.albumId === album.id) : [];

  const [visibleCount, setVisibleCount] = useState(PHOTOS_BATCH);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  const titleText = album ? resolveBilingual(album.title, language).text : t('notFound.title');
  const descText = album ? resolveBilingual(album.description, language).text : t('notFound.description');

  useDocumentMeta({
    title: titleText,
    description: descText.slice(0, 155),
    language,
  });

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIdx(null);
      } else if (e.key === 'ArrowRight') {
        setLightboxIdx((prev) => (prev === null ? null : (prev + 1) % albumPhotos.length));
      } else if (e.key === 'ArrowLeft') {
        setLightboxIdx((prev) =>
          prev === null ? null : (prev - 1 + albumPhotos.length) % albumPhotos.length,
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIdx, albumPhotos.length]);

  if (!album) {
    return <NotFoundPage />;
  }

  const relatedEvent = album.eventId ? data.events.find((e) => e.id === album.eventId) : null;
  const visiblePhotos = albumPhotos.slice(0, visibleCount);
  const activePhoto = lightboxIdx !== null ? albumPhotos[lightboxIdx] : null;

  const copyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <Link
        to="/gallery"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{t('gallery.backToGallery')}</span>
      </Link>

      <header className="mt-6 flex flex-col justify-between gap-4 border-b border-line pb-8 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs text-ink-subtle tabular-nums">
            {album.academicYear} · {album.calendarYear} · {t(`events.categories.${album.category}`)}{' '}
            · {t('gallery.photosCount', { count: albumPhotos.length })}
          </p>
          <h1 className="mt-2 font-serif text-3xl font-semibold text-ink sm:text-4xl">
            {titleText}
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink-muted">{descText}</p>
          {relatedEvent && (
            <p className="mt-3 text-sm text-ink-muted">
              {t('videos.relatedEvent')}:{' '}
              <Link to={`/events/${relatedEvent.id}`} className="font-medium text-accent hover:underline">
                {resolveBilingual(relatedEvent.title, language).text}
              </Link>
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={copyShareUrl}
          className="inline-flex min-h-[42px] shrink-0 items-center gap-2 self-start rounded-md border border-line-strong bg-surface-elevated px-4 py-2 text-sm font-medium text-ink hover:bg-surface sm:self-auto"
        >
          <Link2 className="h-4 w-4 text-accent" aria-hidden="true" />
          <span>{copied ? t('gallery.linkCopied') : t('gallery.shareAlbum')}</span>
        </button>
      </header>

      {visiblePhotos.length === 0 ? (
        <div className="mt-10 rounded-md border border-line bg-surface-elevated p-10 text-center text-sm text-ink-muted">
          {t('gallery.noPhotos')}
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {visiblePhotos.map((photo, idx) => (
            <figure
              key={photo.id}
              className="flex flex-col overflow-hidden rounded-md border border-line bg-surface-elevated"
            >
              <button
                type="button"
                onClick={() => setLightboxIdx(idx)}
                className="block w-full text-left focus-visible:outline-accent"
                aria-label={resolveBilingual(photo.altText, language).text}
              >
                <MediaFrame media={photo} aspectClass="aspect-video" showStorageKey />
              </button>
              <figcaption className="flex flex-1 flex-col justify-between p-4 text-xs text-ink-muted">
                <p className="leading-relaxed">{resolveBilingual(photo.caption, language).text}</p>
                <p className="mt-2 font-mono text-[11px] text-ink-subtle">
                  {t('gallery.storageTarget')}: {photo.optimizedKey}
                </p>
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      {visibleCount < albumPhotos.length && (
        <div className="mt-10 text-center">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + PHOTOS_BATCH)}
            className="inline-flex min-h-[44px] items-center rounded-md border border-line-strong bg-surface-elevated px-6 py-2.5 text-sm font-medium text-ink hover:bg-surface"
          >
            {t('gallery.loadMorePhotos')}
          </button>
        </div>
      )}

      {/* Accessible Full-Screen Lightbox */}
      {activePhoto && lightboxIdx !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={resolveBilingual(activePhoto.altText, language).text}
          className="fixed inset-0 z-50 flex flex-col bg-black/90 p-4 text-white sm:p-6"
        >
          <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 pb-4">
            <span className="font-mono text-xs tabular-nums text-stone-300">
              {lightboxIdx + 1} / {albumPhotos.length}
            </span>
            <div className="flex items-center gap-2">
              {album.allowOriginalDownload && activePhoto.storageDriver !== 'placeholder' && (
                <a
                  href={`/api/media/${activePhoto.id}?variant=original`}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-white/20 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('gallery.downloadOriginal')}</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => setLightboxIdx(null)}
                aria-label={t('gallery.lightboxClose')}
                className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-white/20 text-white hover:bg-white/10"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="relative mx-auto flex w-full max-w-5xl flex-1 items-center justify-center">
            {albumPhotos.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setLightboxIdx((lightboxIdx - 1 + albumPhotos.length) % albumPhotos.length)
                }
                aria-label={t('gallery.lightboxPrev')}
                className="absolute left-0 z-10 inline-flex h-11 w-11 items-center justify-center rounded-md bg-black/60 text-white hover:bg-black/80"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>
            )}

            <div className="w-full max-w-3xl">
              <MediaFrame media={activePhoto} aspectClass="aspect-video" className="rounded-md" />
            </div>

            {albumPhotos.length > 1 && (
              <button
                type="button"
                onClick={() => setLightboxIdx((lightboxIdx + 1) % albumPhotos.length)}
                aria-label={t('gallery.lightboxNext')}
                className="absolute right-0 z-10 inline-flex h-11 w-11 items-center justify-center rounded-md bg-black/60 text-white hover:bg-black/80"
              >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="mx-auto mt-4 w-full max-w-3xl text-center">
            <p className="text-sm text-stone-100">
              {resolveBilingual(activePhoto.caption, language).text}
            </p>
            <p className="mt-1 text-xs text-stone-400">
              {activePhoto.sourceAttribution}
              {!album.allowOriginalDownload ? ` · ${t('gallery.downloadRestricted')}` : ''}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
