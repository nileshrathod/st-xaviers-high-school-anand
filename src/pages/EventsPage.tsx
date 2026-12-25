import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calendar, Search } from 'lucide-react';
import { MediaFrame } from '../components/MediaFrame';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteData } from '../contexts/SiteDataContext';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { formatSchoolDate, resolveBilingual } from '../lib/bilingual';
import { EventCategory } from '../types/content';

const PAGE_SIZE = 6;

const EVENT_CATEGORIES: EventCategory[] = [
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
  'holiday',
  'vacation',
  'other',
];

export function EventsPage() {
  const { language, t } = useLanguage();
  const { data } = useSiteData();
  const [search, setSearch] = useState('');
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);

  useDocumentMeta({
    title: t('events.pageTitle'),
    description: t('events.pageSubtitle'),
    language,
  });

  const years = useMemo(() => {
    const set = new Set<string>();
    for (const evt of data.events) {
      if (evt.eventDate && evt.eventDate.length >= 4) {
        set.add(evt.eventDate.slice(0, 4));
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [data.events]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.events.filter((evt) => {
      if (selectedYear !== 'all' && !evt.eventDate.startsWith(selectedYear)) return false;
      if (selectedCategory !== 'all' && evt.category !== selectedCategory) return false;
      if (selectedDate && evt.eventDate !== selectedDate) return false;
      if (q) {
        const haystack = [
          evt.title.en,
          evt.title.gu,
          evt.description.en,
          evt.description.gu,
          evt.venue.en,
          evt.venue.gu,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [data.events, search, selectedYear, selectedCategory, selectedDate]);

  const visibleEvents = filtered.slice(0, visibleCount);
  const today = new Date().toISOString().slice(0, 10);

  const hasFilters = Boolean(search || selectedYear !== 'all' || selectedCategory !== 'all' || selectedDate);

  const clearFilters = () => {
    setSearch('');
    setSelectedYear('all');
    setSelectedCategory('all');
    setSelectedDate('');
    setVisibleCount(PAGE_SIZE);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="flex flex-col justify-between gap-4 border-b border-line pb-8 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-ink sm:text-4xl">
            {t('events.pageTitle')}
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink-muted">
            {t('events.pageSubtitle')}
          </p>
        </div>
        <Link
          to="/calendar"
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2 self-start rounded-md border border-line-strong bg-surface-elevated px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface sm:self-auto"
        >
          <Calendar className="h-4 w-4 text-accent" aria-hidden="true" />
          <span>{t('home.openCalendar')}</span>
        </Link>
      </header>

      {/* Search and Filter Toolbar */}
      <div className="mt-8 grid grid-cols-1 gap-4 rounded-md border border-line bg-surface-elevated p-4 sm:grid-cols-2 lg:grid-cols-12">
        <div className="relative lg:col-span-5">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            placeholder={t('events.searchPlaceholder')}
            aria-label={t('events.searchPlaceholder')}
            className="min-h-[42px] w-full rounded-md border border-line-strong bg-canvas pl-9 pr-3 text-sm text-ink"
          />
        </div>

        <div className="lg:col-span-2">
          <select
            value={selectedYear}
            onChange={(e) => {
              setSelectedYear(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            aria-label={t('events.allYears')}
            className="min-h-[42px] w-full rounded-md border border-line-strong bg-canvas px-3 text-sm text-ink"
          >
            <option value="all">{t('events.allYears')}</option>
            {years.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-3">
          <select
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            aria-label={t('events.allCategories')}
            className="min-h-[42px] w-full rounded-md border border-line-strong bg-canvas px-3 text-sm text-ink"
          >
            <option value="all">{t('events.allCategories')}</option>
            {EVENT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {t(`events.categories.${cat}`)}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => {
              setSelectedDate(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            aria-label={t('events.dateFilterLabel')}
            className="min-h-[42px] w-full rounded-md border border-line-strong bg-canvas px-3 text-sm text-ink"
          />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-subtle tabular-nums">
        <span>
          {t('events.showingCount', { shown: visibleEvents.length, total: filtered.length })}
        </span>
        {hasFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="font-medium text-accent hover:underline"
          >
            {t('events.clearFilters')}
          </button>
        )}
      </div>

      {/* Events Grid */}
      {visibleEvents.length === 0 ? (
        <div className="mt-8 rounded-md border border-line bg-surface-elevated p-10 text-center text-sm text-ink-muted">
          {t('events.noEventsFound')}
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {visibleEvents.map((evt) => {
            const cover = data.media.find((m) => m.id === evt.coverMediaId) || null;
            const title = resolveBilingual(evt.title, language);
            const desc = resolveBilingual(evt.description, language);
            const venue = resolveBilingual(evt.venue, language);
            const isUpcoming = evt.eventDate >= today;

            return (
              <article
                key={evt.id}
                className="flex flex-col overflow-hidden rounded-md border border-line bg-surface-elevated"
              >
                <MediaFrame media={cover} aspectClass="aspect-[16/10]" />
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-subtle tabular-nums">
                      <span className={isUpcoming ? 'font-semibold text-accent' : ''}>
                        {isUpcoming ? t('events.upcoming') : t('events.completed')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{t(`events.categories.${evt.category}`)}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {formatSchoolDate(evt.eventDate, language)}
                        {evt.endDate && evt.endDate > evt.eventDate
                          ? ` – ${formatSchoolDate(evt.endDate, language)}`
                          : ''}
                      </span>
                      {(evt.schoolStatus === 'closed' ||
                        evt.category === 'holiday' ||
                        evt.category === 'vacation') && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-rose-700 dark:text-rose-300">
                            {t('calendar.status_closed')}
                          </span>
                        </>
                      )}
                      {evt.schoolStatus === 'half_day' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-amber-700 dark:text-amber-300">
                            {t('calendar.status_half_day')}
                          </span>
                        </>
                      )}
                    </div>
                    <h2 className="mt-2 font-serif text-lg font-semibold leading-snug text-ink">
                      <Link to={`/events/${evt.id}`} className="hover:text-accent">
                        {title.text}
                      </Link>
                    </h2>
                    <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ink-muted">
                      {desc.text}
                    </p>
                    <p className="mt-3 text-xs text-ink-subtle">
                      {t('events.venue')}: {venue.text}
                    </p>
                  </div>
                  <div className="mt-5 border-t border-line pt-3">
                    <Link
                      to={`/events/${evt.id}`}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline"
                    >
                      <span>{t('events.readDetails')}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {visibleCount < filtered.length && (
        <div className="mt-10 text-center">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
            className="inline-flex min-h-[44px] items-center rounded-md border border-line-strong bg-surface-elevated px-6 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-surface"
          >
            {t('events.loadMore')}
          </button>
        </div>
      )}
    </div>
  );
}
