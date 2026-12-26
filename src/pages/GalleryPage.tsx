import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Maximize2, Search, X } from 'lucide-react';
import { FullscreenImageViewer } from '../components/FullscreenImageViewer';
import { MediaFrame } from '../components/MediaFrame';
import {
  GalleryPageSize,
  PageSizeSelect,
  PaginationBar,
} from '../components/PaginationBar';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteData } from '../contexts/SiteDataContext';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { resolveBilingual } from '../lib/bilingual';
import { EventCategory, MediaAsset } from '../types/content';

const CATEGORIES: EventCategory[] = [
  'annual_day',
  'sports_day',
  'cultural',
  'festivals',
  'science_exhibition',
  'book_fair',
  'seminar',
  'competition',
  'school_trip',
  'alumni',
  'community',
  'other',
];

export function GalleryPage() {
  const { language, t } = useLanguage();
  const { data } = useSiteData();
  const [searchQuery, setSearchQuery] = useState('');
  const [academicYear, setAcademicYear] = useState('all');
  const [calendarYear, setCalendarYear] = useState('all');
  const [category, setCategory] = useState('all');
  const [pageSize, setPageSize] = useState<GalleryPageSize>(6);
  const [currentPage, setCurrentPage] = useState(1);
  const gridTopRef = useRef<HTMLDivElement | null>(null);

  // Quick full-screen viewer directly from the Gallery page
  const [viewerAlbumId, setViewerAlbumId] = useState<string | null>(null);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  useDocumentMeta({
    title: t('gallery.pageTitle'),
    description: t('gallery.pageSubtitle'),
    language,
  });

  const academicYears = useMemo(
    () =>
      Array.from(new Set(data.albums.map((a) => a.academicYear))).sort((a, b) =>
        b.localeCompare(a),
      ),
    [data.albums],
  );

  const calendarYears = useMemo(
    () =>
      Array.from(new Set(data.albums.map((a) => String(a.calendarYear)))).sort((a, b) =>
        b.localeCompare(a),
      ),
    [data.albums],
  );

  const filteredAlbums = useMemo(() => {
    const tokens = searchQuery
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    return data.albums.filter((alb) => {
      if (academicYear !== 'all' && alb.academicYear !== academicYear) return false;
      if (calendarYear !== 'all' && String(alb.calendarYear) !== calendarYear) return false;
      if (category !== 'all' && alb.category !== category) return false;

      if (tokens.length > 0) {
        const albumPhotos = data.media.filter((m) => m.albumId === alb.id);
        const categoryLabel = t(`events.categories.${alb.category}`);
        const haystack = [
          alb.title.en,
          alb.title.gu,
          alb.description.en,
          alb.description.gu,
          alb.academicYear,
          String(alb.calendarYear),
          alb.category,
          categoryLabel,
          ...albumPhotos.flatMap((p) => [
            p.caption.en,
            p.caption.gu,
            p.altText.en,
            p.altText.gu,
          ]),
        ]
          .join(' ')
          .toLowerCase();

        if (!tokens.every((tok) => haystack.includes(tok))) return false;
      }

      return true;
    });
  }, [data.albums, data.media, academicYear, calendarYear, category, searchQuery, t]);

  const totalEntries = filteredAlbums.length;
  const effectivePageSize = pageSize === 'all' ? Math.max(1, totalEntries) : pageSize;
  const totalPages =
    pageSize === 'all' ? 1 : Math.max(1, Math.ceil(totalEntries / effectivePageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * effectivePageSize;
  const pagedAlbums =
    pageSize === 'all'
      ? filteredAlbums
      : filteredAlbums.slice(startIdx, startIdx + effectivePageSize);
  const showingFrom = totalEntries === 0 ? 0 : startIdx + 1;
  const showingTo =
    pageSize === 'all' ? totalEntries : Math.min(startIdx + effectivePageSize, totalEntries);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    academicYear !== 'all' ||
    calendarYear !== 'all' ||
    category !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setAcademicYear('all');
    setCalendarYear('all');
    setCategory('all');
    setCurrentPage(1);
  };

  const handlePageChange = (nextPage: number) => {
    setCurrentPage(nextPage);
    gridTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const activeViewerAlbum = viewerAlbumId
    ? data.albums.find((a) => a.id === viewerAlbumId) || null
    : null;
  const activeViewerPhotos: MediaAsset[] = activeViewerAlbum
    ? data.media.filter((m) => m.albumId === activeViewerAlbum.id)
    : [];

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="border-b border-line pb-8">
        <h1 className="font-serif text-3xl font-semibold text-ink sm:text-4xl">
          {t('gallery.pageTitle')}
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink-muted">
          {t('gallery.pageSubtitle')}
        </p>
        <p className="mt-3 text-xs text-ink-subtle">{t('gallery.safeguardingNote')}</p>
      </header>

      {/* Search + Multi-criteria Filter Bar */}
      <div
        ref={gridTopRef}
        className="mt-8 scroll-mt-24 space-y-4 rounded-md border border-line bg-surface-elevated p-4 sm:p-5"
      >
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-subtle"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder={t('gallery.searchPlaceholder')}
            aria-label={t('gallery.searchPlaceholder')}
            className="min-h-[44px] w-full rounded-md border border-line-strong bg-canvas py-2 pr-10 pl-10 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setCurrentPage(1);
              }}
              aria-label={t('gallery.clearFilters')}
              className="absolute top-1/2 right-2.5 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-ink-subtle hover:bg-surface hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <select
            value={academicYear}
            onChange={(e) => {
              setAcademicYear(e.target.value);
              setCurrentPage(1);
            }}
            aria-label={t('gallery.allAcademicYears')}
            className="min-h-[42px] rounded-md border border-line-strong bg-canvas px-3 text-sm text-ink"
          >
            <option value="all">{t('gallery.allAcademicYears')}</option>
            {academicYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>

          <select
            value={calendarYear}
            onChange={(e) => {
              setCalendarYear(e.target.value);
              setCurrentPage(1);
            }}
            aria-label={t('gallery.allCalendarYears')}
            className="min-h-[42px] rounded-md border border-line-strong bg-canvas px-3 text-sm text-ink"
          >
            <option value="all">{t('gallery.allCalendarYears')}</option>
            {calendarYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>

          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setCurrentPage(1);
            }}
            aria-label={t('gallery.allCategories')}
            className="min-h-[42px] rounded-md border border-line-strong bg-canvas px-3 text-sm text-ink"
          >
            <option value="all">{t('gallery.allCategories')}</option>
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {t(`events.categories.${cat}`)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 text-xs text-ink-subtle">
          <PageSizeSelect
            id="gallery-page-length"
            value={pageSize}
            onChange={(next) => {
              setPageSize(next);
              setCurrentPage(1);
            }}
            itemLabel={t('gallery.albumsPerPageLabel')}
          />

          <div className="flex flex-wrap items-center gap-3">
            <span className="tabular-nums">
              {t('gallery.showingRange', {
                from: showingFrom,
                to: showingTo,
                total: totalEntries,
              })}
              {totalEntries !== data.albums.length
                ? ` ${t('gallery.filteredFrom', { max: data.albums.length })}`
                : ''}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="font-medium text-accent hover:underline"
              >
                {t('gallery.clearFilters')}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Album Grid */}
      {pagedAlbums.length === 0 ? (
        <div className="mt-8 rounded-md border border-line bg-surface-elevated p-10 text-center text-sm text-ink-muted">
          {t('gallery.noAlbums')}
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {pagedAlbums.map((album) => {
            const albumPhotos = data.media.filter((m) => m.albumId === album.id);
            const cover = data.media.find((m) => m.id === album.coverMediaId) || albumPhotos[0] || null;
            const photoCount = albumPhotos.length;

            return (
              <article
                key={album.id}
                className="flex flex-col overflow-hidden rounded-md border border-line bg-surface-elevated"
              >
                <div className="group relative">
                  <Link to={`/gallery/${album.id}`} className="block">
                    <MediaFrame media={cover} aspectClass="aspect-video" showStorageKey />
                  </Link>
                  {photoCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setViewerAlbumId(album.id);
                        setViewerIndex(0);
                      }}
                      title={t('gallery.viewFullscreen')}
                      className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1.5 rounded-md bg-black/75 px-2.5 py-1.5 text-xs font-medium text-white shadow-sm backdrop-blur-xs transition-colors hover:bg-black"
                    >
                      <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('gallery.viewFullscreen')}</span>
                    </button>
                  )}
                </div>
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <p className="text-xs text-ink-subtle tabular-nums">
                      {album.academicYear} · {album.calendarYear} ·{' '}
                      {t(`events.categories.${album.category}`)} ·{' '}
                      {t('gallery.photosCount', { count: photoCount })}
                    </p>
                    <h2 className="mt-2 font-serif text-lg font-semibold text-ink">
                      <Link to={`/gallery/${album.id}`} className="hover:text-accent">
                        {resolveBilingual(album.title, language).text}
                      </Link>
                    </h2>
                    <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-ink-muted">
                      {resolveBilingual(album.description, language).text}
                    </p>
                  </div>
                  <div className="mt-5 flex items-center justify-between gap-2 border-t border-line pt-3">
                    <Link
                      to={`/gallery/${album.id}`}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline"
                    >
                      <span>{t('gallery.viewAlbum')}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                    {photoCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setViewerAlbumId(album.id);
                          setViewerIndex(0);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink"
                      >
                        <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t('gallery.viewFullscreen')}</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {totalEntries > 0 && (
        <PaginationBar
          currentPage={safePage}
          totalPages={totalPages}
          showingFrom={showingFrom}
          showingTo={showingTo}
          filteredTotal={totalEntries}
          unfilteredTotal={data.albums.length}
          showingLabel={t('gallery.showingRange', {
            from: showingFrom,
            to: showingTo,
            total: totalEntries,
          })}
          filteredFromLabel={t('gallery.filteredFrom', { max: data.albums.length })}
          navAriaLabel="Photo gallery pagination"
          pageSize={pageSize}
          onPageChange={handlePageChange}
          onShowAll={() => {
            setPageSize('all');
            setCurrentPage(1);
          }}
        />
      )}

      <FullscreenImageViewer
        photos={activeViewerPhotos}
        activeIndex={viewerIndex}
        onIndexChange={(next) => {
          setViewerIndex(next);
          if (next === null) setViewerAlbumId(null);
        }}
        allowOriginalDownload={activeViewerAlbum?.allowOriginalDownload}
        albumTitle={
          activeViewerAlbum ? resolveBilingual(activeViewerAlbum.title, language).text : undefined
        }
      />
    </div>
  );
}
