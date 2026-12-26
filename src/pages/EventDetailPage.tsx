import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarPlus, Download, ExternalLink } from 'lucide-react';
import { MediaFrame } from '../components/MediaFrame';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteData } from '../contexts/SiteDataContext';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { formatSchoolDate, isValidSafeUrl, resolveBilingual } from '../lib/bilingual';
import { buildGoogleCalendarUrl, downloadSingleEventIcs } from '../lib/ics';
import { NotFoundPage } from './NotFoundPage';

export function EventDetailPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const { language, t } = useLanguage();
  const { data } = useSiteData();

  const evt = data.events.find((e) => e.id === eventId || e.slug === eventId);

  const titleRes = resolveBilingual(evt?.title, language);
  const descRes = resolveBilingual(evt?.description, language);
  const venueRes = resolveBilingual(evt?.venue, language);

  const eventJsonLd = useMemo(() => {
    if (!evt) return null;
    return {
      '@context': 'https://schema.org',
      '@type': 'Event',
      name: evt.title.en,
      startDate: evt.startTime ? `${evt.eventDate}T${evt.startTime}:00+05:30` : evt.eventDate,
      location: {
        '@type': 'Place',
        name: evt.venue.en || "St. Xavier's High School, Gamdi-Anand",
        address: data.settings.address.en,
      },
      organizer: {
        '@type': 'EducationalOrganization',
        name: data.settings.name.en,
      },
    };
  }, [evt, data.settings]);

  useDocumentMeta({
    title: evt ? titleRes.text : t('notFound.title'),
    description: evt ? descRes.text.slice(0, 155) : t('notFound.description'),
    language,
    jsonLd: eventJsonLd,
  });

  if (!evt) {
    return <NotFoundPage />;
  }

  const coverMedia = data.media.find((m) => m.id === evt.coverMediaId) || null;
  const eventPhotos = data.media.filter((m) => m.eventId === evt.id && m.id !== evt.coverMediaId);
  const linkedAlbum = evt.albumId ? data.albums.find((a) => a.id === evt.albumId) : null;
  const linkedVideos = data.videos.filter(
    (v) => v.eventId === evt.id || evt.videoIds.includes(v.id),
  );
  const today = new Date().toISOString().slice(0, 10);
  const isUpcoming = evt.eventDate >= today;

  return (
    <article className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <Link
        to="/events"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{t('events.backToEvents')}</span>
      </Link>

      <header className="mt-6 border-b border-line pb-6">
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

        <h1 className="mt-3 font-serif text-3xl font-semibold text-ink sm:text-4xl">
          {titleRes.text}
        </h1>

        {(titleRes.isFallback || descRes.isFallback) && language === 'gu' && (
          <p className="mt-2 text-xs text-ink-subtle">{t('site.fallbackLanguageNote')}</p>
        )}

        <p className="mt-3 text-sm text-ink-muted">
          <strong className="font-medium text-ink">{t('events.venue')}:</strong> {venueRes.text}
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <a
            href={buildGoogleCalendarUrl(evt, language)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-accent px-4 py-2 text-xs font-medium text-accent-contrast transition-colors hover:bg-accent-hover"
          >
            <CalendarPlus className="h-4 w-4" aria-hidden="true" />
            <span>{t('calendar.addGoogleCalendar')}</span>
            <ExternalLink className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
          </a>
          <button
            type="button"
            onClick={() => downloadSingleEventIcs(evt, language)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-md border border-line-strong bg-surface-elevated px-4 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface"
          >
            <Download className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>{t('calendar.addAppleIcs')}</span>
          </button>
        </div>
      </header>

      <div className="mt-8">
        <MediaFrame media={coverMedia} priority showStorageKey aspectClass="aspect-[16/9]" className="rounded-md" />
      </div>

      <div className="mt-8 max-w-prose space-y-4 text-base leading-relaxed text-ink-muted">
        <p>{descRes.text}</p>
        {evt.isSampleData && (
          <p className="rounded-md border border-line bg-surface p-4 text-xs text-ink-subtle">
            {t('site.sampleDataNote')}
          </p>
        )}
      </div>

      {evt.attachmentUrl && isValidSafeUrl(evt.attachmentUrl) && (
        <div className="mt-6">
          <a
            href={evt.attachmentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-line-strong bg-surface-elevated px-4 py-2 text-sm font-medium text-accent hover:bg-surface"
          >
            <span>
              {evt.attachmentLabel
                ? resolveBilingual(evt.attachmentLabel, language).text
                : t('events.downloadAttachment')}
            </span>
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
      )}

      {eventPhotos.length > 0 && (
        <section className="mt-12 border-t border-line pt-8">
          <h2 className="font-serif text-xl font-semibold text-ink">{t('gallery.pageTitle')}</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {eventPhotos.map((photo) => (
              <figure key={photo.id} className="overflow-hidden rounded-md border border-line bg-surface-elevated">
                <MediaFrame media={photo} aspectClass="aspect-[4/3]" />
                <figcaption className="p-3 text-xs text-ink-muted">
                  {resolveBilingual(photo.caption, language).text}
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      {linkedAlbum && (
        <section className="mt-12 border-t border-line pt-8">
          <h2 className="font-serif text-xl font-semibold text-ink">{t('events.relatedAlbum')}</h2>
          <div className="mt-4 flex flex-col justify-between gap-4 rounded-md border border-line bg-surface-elevated p-5 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs text-ink-subtle tabular-nums">{linkedAlbum.academicYear}</p>
              <p className="mt-1 font-serif text-lg font-semibold text-ink">
                {resolveBilingual(linkedAlbum.title, language).text}
              </p>
            </div>
            <Link
              to={`/gallery/${linkedAlbum.id}`}
              className="inline-flex min-h-[40px] shrink-0 items-center rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-contrast hover:bg-accent-hover"
            >
              {t('gallery.viewAlbum')}
            </Link>
          </div>
        </section>
      )}

      {linkedVideos.length > 0 && (
        <section className="mt-12 border-t border-line pt-8">
          <h2 className="font-serif text-xl font-semibold text-ink">{t('events.relatedVideos')}</h2>
          <ul className="mt-4 divide-y divide-line rounded-md border border-line bg-surface-elevated px-5">
            {linkedVideos.map((vid) => (
              <li key={vid.id} className="flex flex-col justify-between gap-2 py-4 sm:flex-row sm:items-center">
                <div>
                  <p className="font-medium text-ink">{resolveBilingual(vid.title, language).text}</p>
                  <p className="text-xs text-ink-subtle">{vid.channelName}</p>
                </div>
                <Link to="/videos" className="text-sm font-medium text-accent hover:underline">
                  {t('home.viewAllVideos')} →
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
