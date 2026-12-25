import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { MediaFrame } from '../components/MediaFrame';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteData } from '../contexts/SiteDataContext';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { resolveBilingual } from '../lib/bilingual';
import { EventCategory } from '../types/content';

const ALBUMS_PER_PAGE = 6;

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
  const [academicYear, setAcademicYear] = useState('all');
  const [calendarYear, setCalendarYear] = useState('all');
  const [category, setCategory] = useState('all');
  const [visibleCount, setVisibleCount] = useState(ALBUMS_PER_PAGE);

  useDocumentMeta({
    title: t('gallery.pageTitle'),
    description: t('gallery.pageSubtitle'),
    language,
  });

  const academicYears = useMemo(
    () => Array.from(new Set(data.albums.map((a) => a.academicYear))).sort((a, b) => b.localeCompare(a)),
    [data.albums],
  );

  const calendarYears = useMemo(
    () => Array.from(new Set(data.albums.map((a) => String(a.calendarYear)))).sort((a, b) => b.localeCompare(a)),
    [data.albums],
  );

  const filteredAlbums = useMemo(() => {
    return data.albums.filter((alb) => {
      if (academicYear !== 'all' && alb.academicYear !== academicYear) return false;
      if (calendarYear !== 'all' && String(alb.calendarYear) !== calendarYear) return false;
      if (category !== 'all' && alb.category !== category) return false;
      return true;
    });
  }, [data.albums, academicYear, calendarYear, category]);

  const visibleAlbums = filteredAlbums.slice(0, visibleCount);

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

      {/* Filters */}
      <div className="mt-8 grid grid-cols-1 gap-4 rounded-md border border-line bg-surface-elevated p-4 sm:grid-cols-3">
        <select
          value={academicYear}
          onChange={(e) => {
            setAcademicYear(e.target.value);
            setVisibleCount(ALBUMS_PER_PAGE);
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
            setVisibleCount(ALBUMS_PER_PAGE);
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
            setVisibleCount(ALBUMS_PER_PAGE);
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

      {/* Album Grid (paginated, never loads entire archive at once) */}
      {visibleAlbums.length === 0 ? (
        <div className="mt-8 rounded-md border border-line bg-surface-elevated p-10 text-center text-sm text-ink-muted">
          {t('gallery.noAlbums')}
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {visibleAlbums.map((album) => {
            const cover = data.media.find((m) => m.id === album.coverMediaId) || null;
            const photoCount = data.media.filter((m) => m.albumId === album.id).length;

            return (
              <article
                key={album.id}
                className="flex flex-col overflow-hidden rounded-md border border-line bg-surface-elevated"
              >
                <MediaFrame media={cover} aspectClass="aspect-video" showStorageKey />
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
                  <div className="mt-5 border-t border-line pt-3">
                    <Link
                      to={`/gallery/${album.id}`}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline"
                    >
                      <span>{t('gallery.viewAlbum')}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {visibleCount < filteredAlbums.length && (
        <div className="mt-10 text-center">
          <button
            type="button"
            onClick={() => setVisibleCount((c) => c + ALBUMS_PER_PAGE)}
            className="inline-flex min-h-[44px] items-center rounded-md border border-line-strong bg-surface-elevated px-6 py-2.5 text-sm font-medium text-ink hover:bg-surface"
          >
            {t('gallery.loadMorePhotos')}
          </button>
        </div>
      )}
    </div>
  );
}
