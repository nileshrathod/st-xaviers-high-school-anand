import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, Download, ExternalLink } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteData } from '../contexts/SiteDataContext';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { formatSchoolDate, resolveBilingual } from '../lib/bilingual';
import { SchoolDayStatus, SchoolEvent } from '../types/content';
import { buildGoogleCalendarUrl, downloadEventsIcs, downloadSingleEventIcs } from '../lib/ics';

type CalendarFilterMode = 'all' | 'events' | 'holidays' | 'vacations';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function getEffectiveEndDate(evt: SchoolEvent): string {
  return evt.endDate && evt.endDate >= evt.eventDate ? evt.endDate : evt.eventDate;
}

function getEffectiveSchoolStatus(evt: SchoolEvent): SchoolDayStatus {
  if (evt.schoolStatus) return evt.schoolStatus;
  if (evt.category === 'holiday' || evt.category === 'vacation') return 'closed';
  return 'open';
}

function expandEventDates(startIso: string, endIso: string): string[] {
  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [ey, em, ed] = endIso.split('-').map(Number);
  if (!sy || !sm || !sd) return [startIso];
  const start = new Date(Date.UTC(sy, sm - 1, sd));
  const end = ey && em && ed ? new Date(Date.UTC(ey, em - 1, ed)) : start;
  if (end < start) return [startIso];

  const dates: string[] = [];
  const cursor = new Date(start);
  const MAX_DAYS = 90;
  let count = 0;
  while (cursor <= end && count < MAX_DAYS) {
    dates.push(
      `${cursor.getUTCFullYear()}-${pad2(cursor.getUTCMonth() + 1)}-${pad2(cursor.getUTCDate())}`,
    );
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    count += 1;
  }
  return dates;
}

function countInclusiveDays(startIso: string, endIso: string): number {
  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [ey, em, ed] = endIso.split('-').map(Number);
  if (!sy || !sm || !sd || !ey || !em || !ed) return 1;
  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  if (endMs < startMs) return 1;
  return Math.round((endMs - startMs) / 86400000) + 1;
}

export function CalendarPage() {
  const { language, t, tArray } = useLanguage();
  const { data } = useSiteData();

  const today = new Date();
  const todayIso = `${today.getFullYear()}-${pad2(today.getMonth() + 1)}-${pad2(today.getDate())}`;

  const [filterMode, setFilterMode] = useState<CalendarFilterMode>('all');

  const filteredEvents = useMemo(() => {
    return data.events.filter((evt) => {
      if (filterMode === 'all') return true;
      if (filterMode === 'holidays') return evt.category === 'holiday';
      if (filterMode === 'vacations') return evt.category === 'vacation';
      return evt.category !== 'holiday' && evt.category !== 'vacation';
    });
  }, [data.events, filterMode]);

  // Default calendar view to the month of the nearest active/upcoming event or current month
  const initialDate = useMemo(() => {
    const activeOrUpcoming = data.events
      .filter((e) => getEffectiveEndDate(e) >= todayIso)
      .sort((a, b) => a.eventDate.localeCompare(b.eventDate))[0];
    if (activeOrUpcoming) {
      const targetIso =
        activeOrUpcoming.eventDate <= todayIso && getEffectiveEndDate(activeOrUpcoming) >= todayIso
          ? todayIso
          : activeOrUpcoming.eventDate;
      const [y, m] = targetIso.split('-').map(Number);
      return { year: y, month: m - 1 };
    }
    return { year: today.getFullYear(), month: today.getMonth() };
  }, [data.events, todayIso]);

  const [viewYear, setViewYear] = useState<number>(initialDate.year);
  const [viewMonth, setViewMonth] = useState<number>(initialDate.month);
  const [selectedIso, setSelectedIso] = useState<string | null>(todayIso);

  useDocumentMeta({
    title: t('calendar.pageTitle'),
    description: t('calendar.pageSubtitle'),
    language,
  });

  const months = tArray('calendar.months');
  const weekdays = tArray('calendar.weekdaysShort');

  const eventsByDate = useMemo(() => {
    const map = new Map<string, SchoolEvent[]>();
    for (const evt of filteredEvents) {
      const dates = expandEventDates(evt.eventDate, getEffectiveEndDate(evt));
      for (const iso of dates) {
        const existing = map.get(iso) || [];
        existing.push(evt);
        map.set(iso, existing);
      }
    }
    return map;
  }, [filteredEvents]);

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

  const jumpToEvent = (evt: SchoolEvent) => {
    const [y, m] = evt.eventDate.split('-').map(Number);
    if (y && m) {
      setViewYear(y);
      setViewMonth(m - 1);
      setSelectedIso(evt.eventDate);
    }
  };

  const selectedDayEvents = selectedIso ? eventsByDate.get(selectedIso) || [] : [];

  const holidaysAndVacations = useMemo(
    () =>
      data.events
        .filter((e) => e.category === 'holiday' || e.category === 'vacation')
        .sort((a, b) => a.eventDate.localeCompare(b.eventDate)),
    [data.events],
  );

  const upcomingEvents = useMemo(
    () =>
      data.events
        .filter(
          (e) =>
            e.category !== 'holiday' &&
            e.category !== 'vacation' &&
            getEffectiveEndDate(e) >= todayIso,
        )
        .sort((a, b) => a.eventDate.localeCompare(b.eventDate)),
    [data.events, todayIso],
  );

  const previousEvents = useMemo(
    () =>
      data.events
        .filter(
          (e) =>
            e.category !== 'holiday' &&
            e.category !== 'vacation' &&
            getEffectiveEndDate(e) < todayIso,
        )
        .sort((a, b) => b.eventDate.localeCompare(a.eventDate)),
    [data.events, todayIso],
  );

  const formatDateRangeLabel = (evt: SchoolEvent) => {
    const endIso = getEffectiveEndDate(evt);
    if (endIso === evt.eventDate) {
      return formatSchoolDate(evt.eventDate, language);
    }
    const days = countInclusiveDays(evt.eventDate, endIso);
    return `${formatSchoolDate(evt.eventDate, language)} – ${formatSchoolDate(endIso, language)} (${t('calendar.daysCount', { count: days })})`;
  };

  const filterButtons: Array<{ id: CalendarFilterMode; label: string }> = [
    { id: 'all', label: t('calendar.filterAll') },
    { id: 'events', label: t('calendar.filterEvents') },
    { id: 'holidays', label: t('calendar.filterHolidays') },
    { id: 'vacations', label: t('calendar.filterVacations') },
  ];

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
          onClick={() => downloadEventsIcs(filteredEvents, language)}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2 self-start rounded-md border border-line-strong bg-surface-elevated px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface sm:self-auto"
        >
          <Download className="h-4 w-4 text-accent" aria-hidden="true" />
          <span>{t('calendar.downloadIcs')}</span>
        </button>
      </header>

      {/* Filter Bar & Color Legend */}
      <div className="mt-6 flex flex-col justify-between gap-4 rounded-md border border-line bg-surface-elevated p-4 md:flex-row md:items-center">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Calendar filter">
          {filterButtons.map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setFilterMode(btn.id)}
              aria-pressed={filterMode === btn.id}
              className={`min-h-[38px] rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                filterMode === btn.id
                  ? 'bg-accent text-accent-contrast'
                  : 'border border-line-strong bg-canvas text-ink-muted hover:text-ink'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm border border-accent/60 bg-accent-soft" aria-hidden="true" />
            <span>{t('calendar.legendEvent')}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm border border-rose-500/60 bg-rose-500/15" aria-hidden="true" />
            <span>{t('calendar.legendHoliday')}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm border border-amber-500/60 bg-amber-500/15" aria-hidden="true" />
            <span>{t('calendar.legendVacation')}</span>
          </span>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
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
                return <div key={`empty-${index}`} className="min-h-[64px] sm:min-h-[82px]" />;
              }
              const dayEvents = eventsByDate.get(cell.iso) || [];
              const hasEvents = dayEvents.length > 0;
              const isSelected = selectedIso === cell.iso;
              const isToday = cell.iso === todayIso;
              const hasVacation = dayEvents.some((e) => e.category === 'vacation');
              const hasHoliday = dayEvents.some(
                (e) => e.category === 'holiday' || getEffectiveSchoolStatus(e) === 'closed',
              );

              let cellStyle = 'border-line bg-canvas text-ink hover:bg-surface';
              let labelColor = 'text-accent';

              if (isSelected) {
                cellStyle = 'border-accent bg-accent text-accent-contrast';
                labelColor = 'text-accent-contrast';
              } else if (hasVacation) {
                cellStyle =
                  'border-amber-500/60 bg-amber-500/15 text-ink hover:border-amber-600 dark:bg-amber-500/20';
                labelColor = 'text-amber-800 dark:text-amber-200';
              } else if (hasHoliday) {
                cellStyle =
                  'border-rose-500/60 bg-rose-500/15 text-ink hover:border-rose-600 dark:bg-rose-500/20';
                labelColor = 'text-rose-800 dark:text-rose-200';
              } else if (hasEvents) {
                cellStyle = 'border-accent/50 bg-accent-soft text-ink hover:border-accent';
                labelColor = 'text-accent';
              }

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedIso(cell.iso)}
                  aria-pressed={isSelected}
                  aria-label={`${formatSchoolDate(cell.iso, language)}${hasEvents ? ` (${dayEvents.length})` : ''}`}
                  className={`flex min-h-[64px] flex-col items-start justify-between rounded-md border p-1.5 text-left transition-colors sm:min-h-[82px] sm:p-2 ${cellStyle}`}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span
                      className={`font-mono text-xs font-medium tabular-nums ${
                        isToday && !isSelected
                          ? 'underline decoration-accent decoration-2 underline-offset-4'
                          : ''
                      }`}
                    >
                      {cell.day}
                    </span>
                    {hasEvents && (hasVacation || hasHoliday) && !isSelected && (
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          hasVacation ? 'bg-amber-600 dark:bg-amber-300' : 'bg-rose-600 dark:bg-rose-300'
                        }`}
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  {hasEvents && (
                    <span className={`line-clamp-2 w-full text-[10px] leading-tight font-medium sm:text-[11px] ${labelColor}`}>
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
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-serif text-lg font-semibold text-ink">
                    {formatSchoolDate(selectedIso, language)}
                  </h3>
                  {selectedDayEvents.length > 0 && (
                    <span
                      className={`text-xs font-semibold ${
                        selectedDayEvents.some((e) => getEffectiveSchoolStatus(e) === 'closed')
                          ? 'text-rose-700 dark:text-rose-300'
                          : selectedDayEvents.some((e) => getEffectiveSchoolStatus(e) === 'half_day')
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {selectedDayEvents.some((e) => getEffectiveSchoolStatus(e) === 'closed')
                        ? t('calendar.status_closed')
                        : selectedDayEvents.some((e) => getEffectiveSchoolStatus(e) === 'half_day')
                          ? t('calendar.status_half_day')
                          : t('calendar.status_open')}
                    </span>
                  )}
                </div>

                {selectedDayEvents.length === 0 ? (
                  <p className="mt-2 text-sm text-ink-muted">{t('calendar.noEventsOnDay')}</p>
                ) : (
                  <ul className="mt-3 divide-y divide-line">
                    {selectedDayEvents.map((evt) => {
                      const status = getEffectiveSchoolStatus(evt);
                      return (
                        <li key={evt.id} className="py-3">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-subtle tabular-nums">
                            <span className="font-medium text-ink">
                              {t(`events.categories.${evt.category}`)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                status === 'closed'
                                  ? 'font-semibold text-rose-700 dark:text-rose-300'
                                  : status === 'half_day'
                                    ? 'font-semibold text-amber-700 dark:text-amber-300'
                                    : 'font-semibold text-emerald-700 dark:text-emerald-300'
                              }
                            >
                              {t(`calendar.status_${status}`)}
                            </span>
                            {evt.startTime && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {evt.startTime}
                                  {evt.endTime ? ` – ${evt.endTime}` : ''}
                                </span>
                              </>
                            )}
                          </div>
                          <Link
                            to={`/events/${evt.id}`}
                            className="mt-1 block font-serif text-base font-semibold text-accent hover:underline"
                          >
                            {resolveBilingual(evt.title, language).text}
                          </Link>
                          <p className="mt-1 font-mono text-xs tabular-nums text-ink-subtle">
                            {formatDateRangeLabel(evt)}
                          </p>
                          <p className="mt-1 text-sm text-ink-muted">
                            {resolveBilingual(evt.venue, language).text}
                          </p>
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            <a
                              href={buildGoogleCalendarUrl(evt, language)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-accent/40 bg-accent-soft px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent hover:text-accent-contrast"
                            >
                              <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{t('calendar.addGoogleCalendar')}</span>
                              <ExternalLink className="h-3 w-3 opacity-80" aria-hidden="true" />
                            </a>
                            <button
                              type="button"
                              onClick={() => downloadSingleEventIcs(evt, language)}
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-line-strong bg-canvas px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface"
                            >
                              <Download className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                              <span>{t('calendar.addAppleIcs')}</span>
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Holidays & Vacations + Upcoming & Previous Events Sidebar */}
        <aside className="space-y-6 lg:col-span-4">
          {/* Holidays & Vacations Schedule */}
          <div className="rounded-md border border-line bg-surface-elevated p-5">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-heritage" aria-hidden="true" />
              <h2 className="font-serif text-lg font-semibold text-ink">
                {t('calendar.vacationsHeading')}
              </h2>
            </div>
            {holidaysAndVacations.length === 0 ? (
              <p className="mt-3 text-sm text-ink-muted">{t('calendar.noVacations')}</p>
            ) : (
              <ul className="mt-3 divide-y divide-line text-sm">
                {holidaysAndVacations.map((evt) => {
                  const status = getEffectiveSchoolStatus(evt);
                  return (
                    <li key={evt.id} className="py-3">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span
                          className={`font-semibold ${
                            evt.category === 'vacation'
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {t(`events.categories.${evt.category}`)}
                        </span>
                        <span className="text-[11px] font-medium text-ink-subtle">
                          {t(`calendar.status_${status}`)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => jumpToEvent(evt)}
                        className="mt-1 block text-left font-medium text-ink hover:text-accent"
                      >
                        {resolveBilingual(evt.title, language).text}
                      </button>
                      <p className="mt-0.5 font-mono text-[11px] tabular-nums text-ink-subtle">
                        {formatDateRangeLabel(evt)}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <a
                          href={buildGoogleCalendarUrl(evt, language)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:underline"
                        >
                          <CalendarPlus className="h-3 w-3" aria-hidden="true" />
                          <span>{t('calendar.addGoogleShort')}</span>
                        </a>
                        <span aria-hidden="true" className="text-line-strong">·</span>
                        <button
                          type="button"
                          onClick={() => downloadSingleEventIcs(evt, language)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-muted hover:text-ink hover:underline"
                        >
                          <Download className="h-3 w-3" aria-hidden="true" />
                          <span>.ics</span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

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
                      {formatDateRangeLabel(evt)}
                    </p>
                    <Link
                      to={`/events/${evt.id}`}
                      className="mt-1 block font-medium text-ink hover:text-accent"
                    >
                      {resolveBilingual(evt.title, language).text}
                    </Link>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <a
                        href={buildGoogleCalendarUrl(evt, language)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:underline"
                      >
                        <CalendarPlus className="h-3 w-3" aria-hidden="true" />
                        <span>{t('calendar.addGoogleShort')}</span>
                      </a>
                      <span aria-hidden="true" className="text-line-strong">·</span>
                      <button
                        type="button"
                        onClick={() => downloadSingleEventIcs(evt, language)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-muted hover:text-ink hover:underline"
                      >
                        <Download className="h-3 w-3" aria-hidden="true" />
                        <span>.ics</span>
                      </button>
                    </div>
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
