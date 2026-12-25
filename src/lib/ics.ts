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
    const statusPrefix =
      evt.schoolStatus === 'closed' || evt.category === 'holiday' || evt.category === 'vacation'
        ? lang === 'gu'
          ? '[શાળા બંધ] '
          : '[School Closed] '
        : evt.schoolStatus === 'half_day'
          ? lang === 'gu'
            ? '[અડધો દિવસ] '
            : '[Half Day] '
          : '';
    const title = `${statusPrefix}${baseTitle}`;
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
