import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Link2, Maximize2, Search, X } from 'lucide-react';
import { FullscreenImageViewer } from '../components/FullscreenImageViewer';
import { MediaFrame } from '../components/MediaFrame';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteData } from '../contexts/SiteDataContext';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { resolveBilingual } from '../lib/bilingual';
import { NotFoundPage } from './NotFoundPage';

const PHOTOS_BATCH = 12;

export function AlbumDetailPage() {
  const { albumId } = useParams<{ albumId: string }>();
  const { language, t } = useLanguage();
  const { data } = useSiteData();

  const album = data.albums.find((a) => a.id === albumId || a.slug === albumId);
  const albumPhotos = useMemo(
    () => (album ? data.media.filter((m) => m.albumId === album.id) : []),
    [album, data.media],
  );

  const [photoSearch, setPhotoSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(PHOTOS_BATCH);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  const titleText = album ? resolveBilingual(album.title, language).text : t('notFound.title');
  const descText = album
    ? resolveBilingual(album.description, language).text
    : t('notFound.description');

  useDocumentMeta({
    title: titleText,
    description: descText.slice(0, 155),
    language,
  });

  const filteredPhotos = useMemo(() => {
    const q = photoSearch.trim().toLowerCase();
    if (!q) return albumPhotos;
    return albumPhotos.filter((photo) => {
      const hay = [
        photo.caption.en,
        photo.caption.gu,
        photo.altText.en,
        photo.altText.gu,
        photo.sourceAttribution,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [albumPhotos, photoSearch]);

  if (!album) {
    return <NotFoundPage />;
  }

  const relatedEvent = album.eventId ? data.events.find((e) => e.id === album.eventId) : null;
  const visiblePhotos = filteredPhotos.slice(0, visibleCount);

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
            {album.academicYear} · {album.calendarYear} ·{' '}
            {t(`events.categories.${album.category}`)} ·{' '}
            {t('gallery.photosCount', { count: albumPhotos.length })}
          </p>
          <h1 className="mt-2 font-serif text-3xl font-semibold text-ink sm:text-4xl">
            {titleText}
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink-muted">{descText}</p>
          {relatedEvent && (
            <p className="mt-3 text-sm text-ink-muted">
              {t('videos.relatedEvent')}:{' '}
              <Link
                to={`/events/${relatedEvent.id}`}
                className="font-medium text-accent hover:underline"
              >
                {resolveBilingual(relatedEvent.title, language).text}
              </Link>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {filteredPhotos.length > 0 && (
            <button
              type="button"
              onClick={() => setLightboxIdx(0)}
              className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-contrast transition-colors hover:bg-accent-hover"
            >
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
              <span>{t('gallery.viewFullscreen')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={copyShareUrl}
            className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-md border border-line-strong bg-surface-elevated px-4 py-2 text-sm font-medium text-ink hover:bg-surface"
          >
            <Link2 className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>{copied ? t('gallery.linkCopied') : t('gallery.shareAlbum')}</span>
          </button>
        </div>
      </header>

      {/* Instant Photo Filter + Full-Screen Tip */}
      {albumPhotos.length > 0 && (
        <div className="mt-6 flex flex-col justify-between gap-3 rounded-md border border-line bg-surface-elevated p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-md">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle"
              aria-hidden="true"
            />
            <input
              type="search"
              value={photoSearch}
              onChange={(e) => {
                setPhotoSearch(e.target.value);
                setVisibleCount(PHOTOS_BATCH);
              }}
              placeholder={t('gallery.searchPlaceholder')}
              aria-label={t('gallery.searchPlaceholder')}
              className="min-h-[40px] w-full rounded-md border border-line-strong bg-canvas py-1.5 pr-9 pl-9 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
            {photoSearch && (
              <button
                type="button"
                onClick={() => setPhotoSearch('')}
                aria-label={t('gallery.clearFilters')}
                className="absolute top-1/2 right-2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-ink-subtle hover:bg-surface hover:text-ink"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
          <p className="text-xs text-ink-subtle">{t('gallery.clickToFullscreen')}</p>
        </div>
      )}

      {visiblePhotos.length === 0 ? (
        <div className="mt-10 rounded-md border border-line bg-surface-elevated p-10 text-center text-sm text-ink-muted">
          {t('gallery.noPhotos')}
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {visiblePhotos.map((photo, idx) => (
            <figure
              key={photo.id}
              className="group flex flex-col overflow-hidden rounded-md border border-line bg-surface-elevated"
            >
              <button
                type="button"
                onClick={() => setLightboxIdx(idx)}
                className="relative block w-full text-left focus-visible:outline-accent"
                aria-label={`${resolveBilingual(photo.altText, language).text} — ${t('gallery.viewFullscreen')}`}
              >
                <MediaFrame media={photo} aspectClass="aspect-video" showStorageKey />
                <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1.5 rounded-md bg-black/75 px-2.5 py-1.5 text-xs font-medium text-white opacity-90 shadow-sm backdrop-blur-xs transition-opacity group-hover:opacity-100">
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('gallery.viewFullscreen')}</span>
                </span>
              </button>
              <figcaption className="flex flex-1 flex-col justify-between p-4 text-xs text-ink-muted">
                <p className="leading-relaxed">{resolveBilingual(photo.caption, language).text}</p>
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2.5">
                  <span className="truncate text-[11px] text-ink-subtle">
                    {photo.sourceAttribution}
                  </span>
                  <button
                    type="button"
                    onClick={() => setLightboxIdx(idx)}
                    className="shrink-0 font-medium text-accent hover:underline"
                  >
                    {t('gallery.viewFullscreen')}
                  </button>
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      {visibleCount < filteredPhotos.length && (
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

      <FullscreenImageViewer
        photos={filteredPhotos}
        activeIndex={lightboxIdx}
        onIndexChange={setLightboxIdx}
        allowOriginalDownload={album.allowOriginalDownload}
        albumTitle={titleText}
      />
    </div>
  );
}
