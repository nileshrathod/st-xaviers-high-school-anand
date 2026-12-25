import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteData } from '../contexts/SiteDataContext';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { formatSchoolDate, resolveBilingual } from '../lib/bilingual';
import { downloadEventsIcs } from '../lib/ics';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function CalendarPage() {
  const { language, t, tArray } = useLanguage();
  const { data } = useSiteData();

  const today = new Date();
  const todayIso = `${today.getFullYear()}-${pad2(today.getMonth() + 1)}-${pad2(today.getDate())}`;

  // Default calendar view to the month of the nearest upcoming event or current month
  const initialDate = useMemo(() => {
    const upcoming = data.events
      .filter((e) => e.eventDate >= todayIso)
      .sort((a, b) => a.eventDate.localeCompare(b.eventDate))[0];
    if (upcoming) {
      const [y, m] = upcoming.eventDate.split('-').map(Number);
      return { year: y, month: m - 1 };
    }
    return { year: today.getFullYear(), month: today.getMonth() };
  }, [data.events, todayIso]);

  const [viewYear, setViewYear] = useState<number>(initialDate.year);
  const [viewMonth, setViewMonth] = useState<number>(initialDate.month);
  const [selectedIso, setSelectedIso] = useState<string | null>(null);

  useDocumentMeta({
    title: t('calendar.pageTitle'),
    description: t('calendar.pageSubtitle'),
    language,
  });

  const months = tArray('calendar.months');
  const weekdays = tArray('calendar.weekdaysShort');

  const eventsByDate = useMemo(() => {
    const map = new Map<string, typeof data.events>();
    for (const evt of data.events) {
      const existing = map.get(evt.eventDate) || [];
      existing.push(evt);
      map.set(evt.eventDate, existing);
    }
    return map;
  }, [data.events]);

  const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const cells: Array<{ day: number | null; iso: string | null }> = [];
  for (let i = 0; i < firstDayOfMonth; i++) {
    cells.push({ day: null, iso: null });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      day: d,
      iso: `${viewYear}-${pad2(viewMonth + 1)}-${pad2(d)}`,
    });
  }

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setSelectedIso(todayIso);
  };

  const selectedDayEvents = selectedIso ? eventsByDate.get(selectedIso) || [] : [];
  const upcomingEvents = data.events
    .filter((e) => e.eventDate >= todayIso)
    .sort((a, b) => a.eventDate.localeCompare(b.eventDate));
  const previousEvents = data.events
    .filter((e) => e.eventDate < todayIso)
    .sort((a, b) => b.eventDate.localeCompare(a.eventDate));

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="flex flex-col justify-between gap-4 border-b border-line pb-8 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-ink sm:text-4xl">
            {t('calendar.pageTitle')}
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink-muted">
            {t('calendar.pageSubtitle')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => downloadEventsIcs(data.events, language)}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2 self-start rounded-md border border-line-strong bg-surface-elevated px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface sm:self-auto"
        >
          <Download className="h-4 w-4 text-accent" aria-hidden="true" />
          <span>{t('calendar.downloadIcs')}</span>
        </button>
      </header>

      <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Monthly Calendar Grid */}
        <section className="rounded-md border border-line bg-surface-elevated p-5 sm:p-6 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
            <h2 className="font-serif text-xl font-semibold text-ink tabular-nums">
              {months[viewMonth] || ''} {viewYear}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={goPrevMonth}
                aria-label={t('calendar.previousMonth')}
                className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-line bg-canvas text-ink hover:bg-surface"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={goToday}
                className="min-h-[40px] rounded-md border border-line bg-canvas px-3 text-xs font-medium text-ink hover:bg-surface"
              >
                {t('calendar.today')}
              </button>
              <button
                type="button"
                onClick={goNextMonth}
                aria-label={t('calendar.nextMonth')}
                className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-line bg-canvas text-ink hover:bg-surface"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Weekday Headers */}
          <div className="mt-4 grid grid-cols-7 gap-1 text-center text-xs font-semibold text-ink-subtle">
            {weekdays.map((wd) => (
              <div key={wd} className="py-2">
                {wd}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="mt-1 grid grid-cols-7 gap-1" role="grid" aria-label={`${months[viewMonth]} ${viewYear}`}>
            {cells.map((cell, index) => {
              if (!cell.day || !cell.iso) {
                return <div key={`empty-${index}`} className="min-h-[60px] sm:min-h-[76px]" />;
              }
              const dayEvents = eventsByDate.get(cell.iso) || [];
              const hasEvents = dayEvents.length > 0;
              const isSelected = selectedIso === cell.iso;
              const isToday = cell.iso === todayIso;
              const isUpcomingDay = cell.iso >= todayIso;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedIso(cell.iso)}
                  aria-pressed={isSelected}
                  aria-label={`${formatSchoolDate(cell.iso, language)}${hasEvents ? ` (${dayEvents.length})` : ''}`}
                  className={`flex min-h-[60px] flex-col items-start justify-between rounded-md border p-2 text-left transition-colors sm:min-h-[76px] ${
                    isSelected
                      ? 'border-accent bg-accent text-accent-contrast'
                      : hasEvents
                        ? isUpcomingDay
                          ? 'border-accent/50 bg-accent-soft text-ink hover:border-accent'
                          : 'border-line-strong bg-surface text-ink hover:border-ink-subtle'
                        : 'border-line bg-canvas text-ink hover:bg-surface'
                  }`}
                >
                  <span
                    className={`font-mono text-xs font-medium tabular-nums ${
                      isToday && !isSelected ? 'underline decoration-accent decoration-2 underline-offset-4' : ''
                    }`}
                  >
                    {cell.day}
                  </span>
                  {hasEvents && (
                    <span
                      className={`line-clamp-1 w-full text-[11px] font-medium ${
                        isSelected ? 'text-accent-contrast' : 'text-accent'
                      }`}
                    >
                      {resolveBilingual(dayEvents[0].title, language).text}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Selected Day Inspector */}
          <div className="mt-6 border-t border-line pt-5" aria-live="polite">
            {!selectedIso ? (
              <p className="text-sm text-ink-subtle">{t('calendar.selectDayPrompt')}</p>
            ) : (
              <div>
                <h3 className="font-serif text-lg font-semibold text-ink">
                  {formatSchoolDate(selectedIso, language)}
                </h3>
                {selectedDayEvents.length === 0 ? (
                  <p className="mt-2 text-sm text-ink-muted">{t('calendar.noEventsOnDay')}</p>
                ) : (
                  <ul className="mt-3 divide-y divide-line">
                    {selectedDayEvents.map((evt) => (
                      <li key={evt.id} className="py-3">
                        <p className="text-xs text-ink-subtle tabular-nums">
                          {t(`events.categories.${evt.category}`)}
                          {evt.startTime ? ` · ${evt.startTime}` : ''}
                        </p>
                        <Link
                          to={`/events/${evt.id}`}
                          className="mt-1 block font-serif text-base font-semibold text-accent hover:underline"
                        >
                          {resolveBilingual(evt.title, language).text}
                        </Link>
                        <p className="mt-1 text-sm text-ink-muted">
                          {resolveBilingual(evt.venue, language).text}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Upcoming & Previous Events Sidebar */}
        <aside className="space-y-6 lg:col-span-4">
          <div className="rounded-md border border-line bg-surface-elevated p-5">
            <h2 className="font-serif text-lg font-semibold text-ink">
              {t('calendar.upcomingList')}
            </h2>
            {upcomingEvents.length === 0 ? (
              <p className="mt-3 text-sm text-ink-muted">{t('calendar.noUpcoming')}</p>
            ) : (
              <ul className="mt-3 divide-y divide-line text-sm">
                {upcomingEvents.map((evt) => (
                  <li key={evt.id} className="py-3">
                    <p className="font-mono text-xs tabular-nums text-accent">
                      {formatSchoolDate(evt.eventDate, language)}
                    </p>
                    <Link
                      to={`/events/${evt.id}`}
                      className="mt-1 block font-medium text-ink hover:text-accent"
                    >
                      {resolveBilingual(evt.title, language).text}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-md border border-line bg-surface-elevated p-5">
            <h2 className="font-serif text-lg font-semibold text-ink">
              {t('calendar.previousList')}
            </h2>
            {previousEvents.length === 0 ? (
              <p className="mt-3 text-sm text-ink-muted">{t('calendar.noPrevious')}</p>
            ) : (
              <ul className="mt-3 divide-y divide-line text-sm">
                {previousEvents.map((evt) => (
                  <li key={evt.id} className="py-3">
                    <p className="font-mono text-xs tabular-nums text-ink-subtle">
                      {formatSchoolDate(evt.eventDate, language)}
                    </p>
                    <Link
                      to={`/events/${evt.id}`}
                      className="mt-1 block font-medium text-ink-muted hover:text-ink"
                    >
                      {resolveBilingual(evt.title, language).text}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
