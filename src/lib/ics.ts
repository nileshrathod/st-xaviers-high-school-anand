import { Language, SchoolEvent } from '../types/content';
import { resolveBilingual } from './bilingual';

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatIcsDate(dateStr: string, timeStr?: string): string {
  const cleanDate = dateStr.replace(/-/g, '');
  if (!timeStr) return cleanDate;
  const cleanTime = timeStr.replace(/:/g, '').padEnd(4, '0').slice(0, 4);
  return `${cleanDate}T${cleanTime}00`;
}

function addOneDayIso(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  const yy = next.getUTCFullYear();
  const mm = String(next.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(next.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function getEventStatusPrefix(evt: SchoolEvent, lang: Language): string {
  if (evt.schoolStatus === 'closed' || evt.category === 'holiday' || evt.category === 'vacation') {
    return lang === 'gu' ? '[શાળા બંધ] ' : '[School Closed] ';
  }
  if (evt.schoolStatus === 'half_day') {
    return lang === 'gu' ? '[અડધો દિવસ] ' : '[Half Day] ';
  }
  return '';
}

/**
 * Generates a direct Google Calendar deep link that opens natively in the
 * Google Calendar app on Android phones (and Google Calendar web on desktop/iOS).
 */
export function buildGoogleCalendarUrl(evt: SchoolEvent, lang: Language): string {
  const title = `${getEventStatusPrefix(evt, lang)}${resolveBilingual(evt.title, lang).text}`;
  const desc = resolveBilingual(evt.description, lang).text;
  const venue = resolveBilingual(evt.venue, lang).text;
  const effectiveEndDate =
    evt.endDate && evt.endDate >= evt.eventDate ? evt.endDate : evt.eventDate;

  let datesParam: string;
  if (evt.startTime && effectiveEndDate === evt.eventDate) {
    const startDt = formatIcsDate(evt.eventDate, evt.startTime);
    const endDt = evt.endTime
      ? formatIcsDate(evt.eventDate, evt.endTime)
      : formatIcsDate(evt.eventDate, evt.startTime);
    datesParam = `${startDt}/${endDt}`;
  } else {
    // Google Calendar all-day/multi-day events use exclusive end date (YYYYMMDD/YYYYMMDD)
    datesParam = `${formatIcsDate(evt.eventDate)}/${formatIcsDate(addOneDayIso(effectiveEndDate))}`;
  }

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: datesParam,
    ctz: 'Asia/Kolkata',
  });
  if (desc) params.set('details', desc);
  if (venue) params.set('location', venue);

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function buildEventsIcs(events: SchoolEvent[], lang: Language): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//St Xaviers High School Gamdi-Anand//School Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(lang === 'gu' ? 'સેન્ટ ઝેવિયર્સ હાઈસ્કૂલ, ગામડી-આણંદ' : "St. Xavier's High School, Gamdi-Anand")}`,
    'X-WR-TIMEZONE:Asia/Kolkata',
  ];

  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  for (const evt of events) {
    const baseTitle = resolveBilingual(evt.title, lang).text;
    const title = `${getEventStatusPrefix(evt, lang)}${baseTitle}`;
    const desc = resolveBilingual(evt.description, lang).text;
    const venue = resolveBilingual(evt.venue, lang).text;
    const effectiveEndDate =
      evt.endDate && evt.endDate >= evt.eventDate ? evt.endDate : evt.eventDate;

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${evt.id}@xaviersgamdi-anand.school`);
    lines.push(`DTSTAMP:${stamp}`);
    if (evt.startTime && effectiveEndDate === evt.eventDate) {
      lines.push(`DTSTART;TZID=Asia/Kolkata:${formatIcsDate(evt.eventDate, evt.startTime)}`);
      if (evt.endTime) {
        lines.push(`DTEND;TZID=Asia/Kolkata:${formatIcsDate(evt.eventDate, evt.endTime)}`);
      }
    } else {
      lines.push(`DTSTART;VALUE=DATE:${formatIcsDate(evt.eventDate)}`);
      // Per RFC 5545, DATE-only DTEND is exclusive (day after last inclusive day)
      lines.push(`DTEND;VALUE=DATE:${formatIcsDate(addOneDayIso(effectiveEndDate))}`);
    }
    lines.push(`SUMMARY:${escapeIcsText(title)}`);
    if (desc) lines.push(`DESCRIPTION:${escapeIcsText(desc)}`);
    if (venue) lines.push(`LOCATION:${escapeIcsText(venue)}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function downloadEventsIcs(
  events: SchoolEvent[],
  lang: Language,
  filename = 'st-xaviers-gamdi-anand-calendar.ics',
) {
  const icsContent = buildEventsIcs(events, lang);
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadSingleEventIcs(evt: SchoolEvent, lang: Language) {
  const safeSlug = (evt.slug || evt.id).replace(/[^a-zA-Z0-9_-]/g, '-');
  downloadEventsIcs([evt], lang, `st-xaviers-${safeSlug}.ics`);
}
