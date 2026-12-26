import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Play, Search, X, Youtube } from 'lucide-react';
import {
  GalleryPageSize,
  PageSizeSelect,
  PaginationBar,
} from '../components/PaginationBar';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteData } from '../contexts/SiteDataContext';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { formatSchoolDate, resolveBilingual } from '../lib/bilingual';
import { parseYouTubeInput } from '../lib/youtube';
import { EventCategory, VideoRecord } from '../types/content';

const VIDEO_CATEGORIES: EventCategory[] = [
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

function inferVideoCategory(
  video: VideoRecord,
  eventCategoryMap: Map<string, EventCategory>,
  albumCategoryMap: Map<string, EventCategory>,
): EventCategory {
  if (video.eventId && eventCategoryMap.has(video.eventId)) {
    return eventCategoryMap.get(video.eventId)!;
  }
  if (video.albumId && albumCategoryMap.has(video.albumId)) {
    return albumCategoryMap.get(video.albumId)!;
  }
  const text = `${video.title.en} ${video.description.en}`.toLowerCase();
  if (text.includes('sport') || text.includes('race') || text.includes('march past')) {
    return 'sports_day';
  }
  if (text.includes('annual') || text.includes('concert') || text.includes('stage')) {
    return 'annual_day';
  }
  if (text.includes('science') || text.includes('exhibition') || text.includes('lab')) {
    return 'science_exhibition';
  }
  if (text.includes('alumni') || text.includes('reunion') || text.includes('diamond') || text.includes('heritage')) {
    return 'alumni';
  }
  if (text.includes('independence') || text.includes('republic') || text.includes('navratri') || text.includes('diwali') || text.includes('feast')) {
    return 'festivals';
  }
  if (text.includes('dance') || text.includes('song') || text.includes('music') || text.includes('cultural') || text.includes('drama')) {
    return 'cultural';
  }
  if (text.includes('quiz') || text.includes('debate') || text.includes('competition')) {
    return 'competition';
  }
  return 'community';
}

function VideoCard({
  video,
  category,
}: {
  video: VideoRecord;
  category: EventCategory;
}) {
  const { language, t } = useLanguage();
  const { data } = useSiteData();
  const [activated, setActivated] = useState(false);

  const parsed = video.youtubeId ? parseYouTubeInput(video.youtubeUrl) : null;
  const canEmbed = Boolean(video.embedAllowed && parsed && parsed.valid);
  const relatedEvent = video.eventId ? data.events.find((e) => e.id === video.eventId) : null;
  const relatedAlbum = video.albumId ? data.albums.find((a) => a.id === video.albumId) : null;

  return (
    <article className="flex flex-col overflow-hidden rounded-md border border-line bg-surface-elevated">
      <div className="relative aspect-video w-full overflow-hidden bg-surface">
        {canEmbed && parsed ? (
          activated ? (
            <iframe
              src={parsed.embedUrl}
              title={resolveBilingual(video.title, language).text}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
              className="h-full w-full border-0"
            />
          ) : (
            <div className="relative flex h-full w-full flex-col items-center justify-center bg-black p-6 text-center">
              {parsed.thumbnailUrl && (
                <img
                  src={parsed.thumbnailUrl}
                  alt={resolveBilingual(video.title, language).text}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover"
                />
              )}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/40 to-black/30" />
              <div className="relative z-10 flex flex-col items-center">
                <button
                  type="button"
                  onClick={() => setActivated(true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-accent-contrast shadow-md transition-colors hover:bg-accent-hover"
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                  <span>{t('videos.loadVideo')}</span>
                </button>
                <p className="mt-3 max-w-xs text-xs text-stone-200">{t('videos.privacyNotice')}</p>
              </div>
            </div>
          )
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center">
            <Youtube className="h-8 w-8 text-heritage" aria-hidden="true" />
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-ink-muted">
              {video.embedStatusNote
                ? resolveBilingual(video.embedStatusNote, language).text
                : t('videos.embedUnavailable')}
            </p>
            <a
              href={video.youtubeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-line-strong bg-canvas px-4 py-2 text-xs font-medium text-ink hover:bg-surface"
            >
              <span>{t('videos.watchOnYoutube')}</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <p className="text-xs text-ink-subtle tabular-nums">
            {video.channelName}
            {' · '}
            {t(`events.categories.${category}`)}
            {video.publishedDate ? ` · ${formatSchoolDate(video.publishedDate, language)}` : ''}
          </p>
          <h3 className="mt-2 font-serif text-lg font-semibold text-ink">
            {resolveBilingual(video.title, language).text}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            {resolveBilingual(video.description, language).text}
          </p>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 text-xs">
          <div className="flex flex-wrap gap-3">
            {relatedEvent && (
              <Link
                to={`/events/${relatedEvent.id}`}
                className="font-medium text-accent hover:underline"
              >
                {t('videos.relatedEvent')}
              </Link>
            )}
            {relatedAlbum && (
              <Link
                to={`/gallery/${relatedAlbum.id}`}
                className="font-medium text-accent hover:underline"
              >
                {t('videos.relatedAlbum')}
              </Link>
            )}
          </div>
          <a
            href={video.youtubeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-ink-muted hover:text-ink"
          >
            <span>{t('videos.watchOnYoutube')}</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>
      </div>
    </article>
  );
}

export function VideosPage() {
  const { language, t } = useLanguage();
  const { data } = useSiteData();
  const { settings, videos, events, albums } = data;

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedYear, setSelectedYear] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedChannel, setSelectedChannel] = useState('all');
  const [pageSize, setPageSize] = useState<GalleryPageSize>(6);
  const [currentPage, setCurrentPage] = useState(1);
  const gridTopRef = useRef<HTMLElement | null>(null);

  useDocumentMeta({
    title: t('videos.pageTitle'),
    description: t('videos.pageSubtitle'),
    language,
  });

  const eventCategoryMap = useMemo(
    () => new Map(events.map((e) => [e.id, e.category])),
    [events],
  );
  const albumCategoryMap = useMemo(
    () => new Map(albums.map((a) => [a.id, a.category])),
    [albums],
  );

  const enrichedVideos = useMemo(
    () =>
      videos.map((v) => ({
        video: v,
        year: v.publishedDate ? v.publishedDate.slice(0, 4) : '',
        category: inferVideoCategory(v, eventCategoryMap, albumCategoryMap),
      })),
    [videos, eventCategoryMap, albumCategoryMap],
  );

  const years = useMemo(
    () =>
      Array.from(new Set(enrichedVideos.map((v) => v.year).filter(Boolean))).sort((a, b) =>
        b.localeCompare(a),
      ),
    [enrichedVideos],
  );

  const channels = useMemo(
    () => Array.from(new Set(videos.map((v) => v.channelName).filter(Boolean))),
    [videos],
  );

  const filteredVideos = useMemo(() => {
    const tokens = searchQuery
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    return enrichedVideos.filter(({ video, year, category }) => {
      if (selectedYear !== 'all' && year !== selectedYear) return false;
      if (selectedCategory !== 'all' && category !== selectedCategory) return false;
      if (selectedChannel !== 'all' && video.channelName !== selectedChannel) return false;

      if (tokens.length > 0) {
        const linkedEvent = video.eventId ? events.find((e) => e.id === video.eventId) : null;
        const linkedAlbum = video.albumId ? albums.find((a) => a.id === video.albumId) : null;
        const haystack = [
          video.title.en,
          video.title.gu,
          video.description.en,
          video.description.gu,
          video.channelName,
          year,
          category,
          t(`events.categories.${category}`),
          linkedEvent?.title.en || '',
          linkedEvent?.title.gu || '',
          linkedAlbum?.title.en || '',
          linkedAlbum?.title.gu || '',
        ]
          .join(' ')
          .toLowerCase();

        if (!tokens.every((tok) => haystack.includes(tok))) return false;
      }

      return true;
    });
  }, [
    enrichedVideos,
    selectedYear,
    selectedCategory,
    selectedChannel,
    searchQuery,
    events,
    albums,
    t,
  ]);

  const totalEntries = filteredVideos.length;
  const effectivePageSize = pageSize === 'all' ? Math.max(1, totalEntries) : pageSize;
  const totalPages =
    pageSize === 'all' ? 1 : Math.max(1, Math.ceil(totalEntries / effectivePageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * effectivePageSize;
  const pagedVideos =
    pageSize === 'all'
      ? filteredVideos
      : filteredVideos.slice(startIdx, startIdx + effectivePageSize);
  const showingFrom = totalEntries === 0 ? 0 : startIdx + 1;
  const showingTo =
    pageSize === 'all' ? totalEntries : Math.min(startIdx + effectivePageSize, totalEntries);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    selectedYear !== 'all' ||
    selectedCategory !== 'all' ||
    selectedChannel !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedYear('all');
    setSelectedCategory('all');
    setSelectedChannel('all');
    setCurrentPage(1);
  };

  const handlePageChange = (nextPage: number) => {
    setCurrentPage(nextPage);
    gridTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="border-b border-line pb-8">
        <h1 className="font-serif text-3xl font-semibold text-ink sm:text-4xl">
          {t('videos.pageTitle')}
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink-muted">
          {t('videos.pageSubtitle')}
        </p>
      </header>

      {/* School-Related YouTube Channels */}
      <section className="mt-8">
        <h2 className="font-serif text-xl font-semibold text-ink">{t('videos.channelsHeading')}</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="flex flex-col justify-between rounded-md border border-line bg-surface-elevated p-5">
            <div>
              <p className="text-xs font-medium text-accent">{t('videos.primaryChannelLabel')}</p>
              <p className="mt-1 font-serif text-lg font-semibold text-ink">@xaviersgamdi-anand</p>
              <p className="mt-1.5 text-sm text-ink-muted">{t('videos.awaitingChannelVideos')}</p>
            </div>
            <div className="mt-4">
              <a
                href={settings.socialLinks.youtubePrimary}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-contrast hover:bg-accent-hover"
              >
                <Youtube className="h-4 w-4" aria-hidden="true" />
                <span>{t('videos.visitChannel')}</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-md border border-line bg-surface-elevated p-5">
            <div>
              <p className="text-xs font-medium text-ink-subtle">
                {t('videos.communityChannelLabel')}
              </p>
              <p className="mt-1 font-serif text-lg font-semibold text-ink">
                @XavieritesGamdi-Anand
              </p>
              <p className="mt-1.5 text-sm text-ink-muted">{t('site.directoryReported')}</p>
            </div>
            <div className="mt-4">
              <a
                href={settings.socialLinks.youtubeCommunity}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center gap-2 rounded-md border border-line-strong bg-canvas px-4 py-2 text-sm font-medium text-ink hover:bg-surface"
              >
                <Youtube className="h-4 w-4 text-heritage" aria-hidden="true" />
                <span>{t('videos.visitChannel')}</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Instant Search + Filter Criteria Bar (matching Photo Archive) */}
      <section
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
            placeholder={t('videos.searchPlaceholder')}
            aria-label={t('videos.searchPlaceholder')}
            className="min-h-[44px] w-full rounded-md border border-line-strong bg-canvas py-2 pr-10 pl-10 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setCurrentPage(1);
              }}
              aria-label={t('videos.clearFilters')}
              className="absolute top-1/2 right-2.5 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-ink-subtle hover:bg-surface hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <select
            value={selectedYear}
            onChange={(e) => {
              setSelectedYear(e.target.value);
              setCurrentPage(1);
            }}
            aria-label={t('videos.allYears')}
            className="min-h-[42px] rounded-md border border-line-strong bg-canvas px-3 text-sm text-ink"
          >
            <option value="all">{t('videos.allYears')}</option>
            {years.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>

          <select
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setCurrentPage(1);
            }}
            aria-label={t('videos.allCategories')}
            className="min-h-[42px] rounded-md border border-line-strong bg-canvas px-3 text-sm text-ink"
          >
            <option value="all">{t('videos.allCategories')}</option>
            {VIDEO_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {t(`events.categories.${cat}`)}
              </option>
            ))}
          </select>

          <select
            value={selectedChannel}
            onChange={(e) => {
              setSelectedChannel(e.target.value);
              setCurrentPage(1);
            }}
            aria-label={t('videos.allChannels')}
            className="min-h-[42px] rounded-md border border-line-strong bg-canvas px-3 text-sm text-ink"
          >
            <option value="all">{t('videos.allChannels')}</option>
            {channels.map((ch) => (
              <option key={ch} value={ch}>
                {ch}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 text-xs text-ink-subtle">
          <PageSizeSelect
            id="videos-page-length"
            value={pageSize}
            onChange={(next) => {
              setPageSize(next);
              setCurrentPage(1);
            }}
            itemLabel={t('videos.videosPerPageLabel')}
          />

          <div className="flex flex-wrap items-center gap-3">
            <span className="tabular-nums">
              {t('videos.showingRange', {
                from: showingFrom,
                to: showingTo,
                total: totalEntries,
              })}
              {totalEntries !== videos.length
                ? ` ${t('videos.filteredFrom', { max: videos.length })}`
                : ''}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="font-medium text-accent hover:underline"
              >
                {t('videos.clearFilters')}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Video Cards */}
      <section className="mt-8">
        {pagedVideos.length === 0 ? (
          <div className="rounded-md border border-line bg-surface-elevated p-10 text-center text-sm text-ink-muted">
            {t('videos.noVideos')}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {pagedVideos.map(({ video, category }) => (
              <VideoCard key={video.id} video={video} category={category} />
            ))}
          </div>
        )}

        {totalEntries > 0 && (
          <PaginationBar
            currentPage={safePage}
            totalPages={totalPages}
            showingFrom={showingFrom}
            showingTo={showingTo}
            filteredTotal={totalEntries}
            unfilteredTotal={videos.length}
            showingLabel={t('videos.showingRange', {
              from: showingFrom,
              to: showingTo,
              total: totalEntries,
            })}
            filteredFromLabel={t('videos.filteredFrom', { max: videos.length })}
            navAriaLabel="Video gallery pagination"
            pageSize={pageSize}
            onPageChange={handlePageChange}
            onShowAll={() => {
              setPageSize('all');
              setCurrentPage(1);
            }}
          />
        )}
      </section>
    </div>
  );
}
