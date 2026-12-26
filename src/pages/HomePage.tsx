import { Link } from 'react-router-dom';
import { ArrowRight, Award, Calendar, ExternalLink, FileText, MapPin, Play, Youtube } from 'lucide-react';
import { AnnouncementTicker } from '../components/AnnouncementTicker';
import { DraftCrest } from '../components/DraftCrest';
import { MediaFrame } from '../components/MediaFrame';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteData } from '../contexts/SiteDataContext';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { formatSchoolDate, resolveBilingual } from '../lib/bilingual';
import { parseYouTubeInput } from '../lib/youtube';

export function HomePage() {
  const { language, t } = useLanguage();
  const { data } = useSiteData();
  const { settings, events, albums, media, videos, staff, notices, results, forms } = data;

  const schoolNameEn = settings.name.en;
  const schoolNameGu = settings.name.gu;
  const heroMedia = media.find((m) => m.id === 'media-campus-hero') || media[0] || null;
  const today = new Date().toISOString().slice(0, 10);

  const latestResultYear = results[0]?.academicYear || '2025-26';
  const latestYearResults = results.filter((r) => r.academicYear === latestResultYear);
  const totalAppearedLatest = latestYearResults.reduce((sum, r) => sum + r.studentsAppeared, 0);
  const totalPassedLatest = latestYearResults.reduce((sum, r) => sum + r.studentsPassed, 0);
  const avgPassLatest = totalAppearedLatest > 0 ? (totalPassedLatest / totalAppearedLatest) * 100 : 0;

  const upcomingEvents = events
    .filter((e) => e.eventDate >= today)
    .sort((a, b) => a.eventDate.localeCompare(b.eventDate));
  const recentEvents = events
    .filter((e) => e.eventDate < today)
    .sort((a, b) => b.eventDate.localeCompare(a.eventDate));
  const featuredEvents = [...upcomingEvents.slice(0, 2), ...recentEvents.slice(0, 2)].slice(0, 4);

  const featuredAlbums = albums.slice(0, 3);
  const featuredNotices = notices.slice(0, 4);

  useDocumentMeta({
    title: language === 'gu' ? schoolNameGu : schoolNameEn,
    description: t('home.heroSubtitle'),
    language,
  });

  return (
    <div>
      {/* Admin-configurable colorful news-style scrolling bar */}
      <AnnouncementTicker />

      {/* Hero Section: Editorial 2-column balanced split */}
      <section className="border-b border-line bg-canvas">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
            <div className="flex flex-col justify-between lg:col-span-6">
              <div>
                <p className="text-xs font-medium text-ink-subtle tabular-nums">
                  {t('home.heroKicker')}
                </p>

                <div className="mt-5 flex items-start gap-4">
                  <DraftCrest size="lg" className="mt-1 hidden sm:block" />
                  <div>
                    <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink sm:text-4xl lg:text-[2.65rem] lg:leading-[1.15]">
                      {language === 'gu' ? schoolNameGu : schoolNameEn}
                    </h1>
                    <p className="mt-2 font-sans text-base font-medium text-ink-muted">
                      {language === 'gu' ? schoolNameEn : schoolNameGu}
                    </p>
                  </div>
                </div>

                <p className="mt-6 max-w-xl text-base leading-relaxed text-ink-muted">
                  {t('home.heroSubtitle')}
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <Link
                    to="/events"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-accent-contrast transition-colors hover:bg-accent-hover"
                  >
                    <span>{t('home.exploreEvents')}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <Link
                    to="/gallery"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-line-strong bg-surface-elevated px-5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-surface"
                  >
                    <span>{t('home.browseArchive')}</span>
                  </Link>
                </div>
              </div>

              <p className="mt-8 border-t border-line pt-4 text-xs text-ink-subtle">
                {resolveBilingual(settings.identity.logoDraftNotice, language).text}
              </p>
            </div>

            <div className="lg:col-span-6">
              <MediaFrame
                media={heroMedia}
                priority
                showStorageKey
                aspectClass="aspect-video lg:h-full lg:min-h-[340px]"
                className="rounded-md"
              />
            </div>
          </div>

          {/* Full-width Operational Utility Strip below hero split */}
          <div className="mt-10 grid grid-cols-1 gap-4 border-t border-line pt-8 sm:grid-cols-2 lg:grid-cols-4">
            <Link
              to="/notices"
              className="group block rounded-md border border-line bg-surface-elevated p-5 transition-colors hover:border-line-strong"
            >
              <p className="font-serif text-base font-semibold text-ink group-hover:text-accent">
                {t('home.forParents')}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                {t('home.forParentsDesc')}
              </p>
            </Link>
            <Link
              to="/calendar"
              className="group block rounded-md border border-line bg-surface-elevated p-5 transition-colors hover:border-line-strong"
            >
              <p className="font-serif text-base font-semibold text-ink group-hover:text-accent">
                {t('home.forStudents')}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                {t('home.forStudentsDesc')}
              </p>
            </Link>
            <Link
              to="/gallery"
              className="group block rounded-md border border-line bg-surface-elevated p-5 transition-colors hover:border-line-strong"
            >
              <p className="font-serif text-base font-semibold text-ink group-hover:text-accent">
                {t('home.forAlumni')}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                {t('home.forAlumniDesc')}
              </p>
            </Link>
            <Link
              to="/contact"
              className="group block rounded-md border border-line bg-surface-elevated p-5 transition-colors hover:border-line-strong"
            >
              <p className="font-serif text-base font-semibold text-ink group-hover:text-accent">
                {t('home.forVisitors')}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                {t('home.forVisitorsDesc')}
              </p>
            </Link>
          </div>
        </div>
      </section>

      {/* Notices & Events Editorial Split */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          {/* Notices Column */}
          <div className="lg:col-span-5">
            <div className="flex items-baseline justify-between gap-4 border-b border-line pb-3">
              <h2 className="font-serif text-2xl font-semibold text-ink">
                {t('home.noticesHeading')}
              </h2>
              <Link
                to="/notices"
                className="shrink-0 whitespace-nowrap text-sm font-medium text-accent hover:underline"
              >
                {t('home.viewAllNotices')}
              </Link>
            </div>

            <ul className="divide-y divide-line">
              {featuredNotices.map((notice) => {
                const title = resolveBilingual(notice.title, language);
                const desc = resolveBilingual(notice.description, language);
                return (
                  <li key={notice.id} className="py-5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-subtle tabular-nums">
                      <span>{t(`notices.categories.${notice.category}`)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatSchoolDate(notice.publishedDate, language)}</span>
                      {notice.isPinned && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-heritage">{t('notices.pinned')}</span>
                        </>
                      )}
                    </div>
                    <h3 className="mt-1.5 font-serif text-base font-semibold text-ink">
                      {title.text}
                    </h3>
                    <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-ink-muted">
                      {desc.text}
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Events Column */}
          <div className="lg:col-span-7">
            <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-line pb-3">
              <h2 className="font-serif text-2xl font-semibold text-ink">
                {t('home.upcomingEventsHeading')}
              </h2>
              <div className="flex items-center gap-4 text-sm font-medium">
                <Link to="/calendar" className="inline-flex items-center gap-1.5 text-ink-muted hover:text-ink">
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                  <span>{t('home.openCalendar')}</span>
                </Link>
                <Link to="/events" className="text-accent hover:underline">
                  {t('home.viewAllEvents')}
                </Link>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
              {featuredEvents.map((evt) => {
                const title = resolveBilingual(evt.title, language);
                const venue = resolveBilingual(evt.venue, language);
                const isUpcoming = evt.eventDate >= today;
                return (
                  <article
                    key={evt.id}
                    className="flex flex-col justify-between rounded-md border border-line bg-surface-elevated p-5"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-subtle tabular-nums">
                        <span className={isUpcoming ? 'font-semibold text-accent' : ''}>
                          {isUpcoming ? t('events.upcoming') : t('events.completed')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{t(`events.categories.${evt.category}`)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatSchoolDate(evt.eventDate, language)}</span>
                      </div>
                      <h3 className="mt-2 font-serif text-lg font-semibold leading-snug text-ink">
                        <Link to={`/events/${evt.id}`} className="hover:text-accent">
                          {title.text}
                        </Link>
                      </h3>
                      <p className="mt-2 text-sm text-ink-muted">{venue.text}</p>
                    </div>
                    <div className="mt-4 border-t border-line pt-3">
                      <Link
                        to={`/events/${evt.id}`}
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline"
                      >
                        <span>{t('events.readDetails')}</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Historical Photo Archive Preview */}
      <section className="border-y border-line bg-surface/60">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <div>
              <h2 className="font-serif text-2xl font-semibold text-ink sm:text-3xl">
                {t('home.galleryHeading')}
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm text-ink-muted">
                {t('gallery.safeguardingNote')}
              </p>
            </div>
            <Link to="/gallery" className="shrink-0 text-sm font-medium text-accent hover:underline">
              {t('home.viewAllAlbums')}
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {featuredAlbums.map((album) => {
              const cover = media.find((m) => m.id === album.coverMediaId) || null;
              const photoCount = media.filter((m) => m.albumId === album.id).length;
              return (
                <article
                  key={album.id}
                  className="flex flex-col overflow-hidden rounded-md border border-line bg-surface-elevated"
                >
                  <MediaFrame media={cover} aspectClass="aspect-video" />
                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <p className="text-xs text-ink-subtle tabular-nums">
                        {album.academicYear} · {t(`events.categories.${album.category}`)} ·{' '}
                        {t('gallery.photosCount', { count: photoCount })}
                      </p>
                      <h3 className="mt-2 font-serif text-lg font-semibold text-ink">
                        <Link to={`/gallery/${album.id}`} className="hover:text-accent">
                          {resolveBilingual(album.title, language).text}
                        </Link>
                      </h3>
                      <p className="mt-2 line-clamp-2 text-sm text-ink-muted">
                        {resolveBilingual(album.description, language).text}
                      </p>
                    </div>
                    <div className="mt-4 pt-2">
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
        </div>
      </section>

      {/* Heritage, Leadership Message & Staff Overview */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h2 className="font-serif text-2xl font-semibold text-ink sm:text-3xl">
              {t('home.heritageHeading')}
            </h2>
            <p className="mt-4 max-w-prose text-base leading-relaxed text-ink-muted">
              {resolveBilingual(settings.about.introduction, language).text}
            </p>
            <p className="mt-4 max-w-prose text-base leading-relaxed text-ink-muted">
              {resolveBilingual(settings.about.history, language).text}
            </p>
            <div className="mt-6">
              <Link
                to="/about"
                className="inline-flex items-center gap-2 text-sm font-medium text-accent hover:underline"
              >
                <span>{t('home.readFullHistory')}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            {/* Leadership message shown ONLY when approved by school */}
            <div className="mt-10 border-t border-line pt-8">
              <h3 className="font-serif text-xl font-semibold text-ink">
                {t('home.leadershipHeading')}
              </h3>
              {settings.about.leadershipMessageApproved &&
              resolveBilingual(settings.about.leadershipMessage, language).text ? (
                <blockquote className="mt-3 max-w-prose font-serif text-lg italic leading-relaxed text-ink">
                  “{resolveBilingual(settings.about.leadershipMessage, language).text}”
                  {resolveBilingual(settings.about.leadershipAuthor, language).text && (
                    <footer className="mt-3 font-sans text-sm font-medium not-italic text-ink-muted">
                      — {resolveBilingual(settings.about.leadershipAuthor, language).text}
                    </footer>
                  )}
                </blockquote>
              ) : (
                <p className="mt-3 max-w-prose text-sm leading-relaxed text-ink-subtle">
                  {t('home.leadershipPending')}
                </p>
              )}
            </div>
          </div>

          {/* Right Rail: Board Results Summary + YouTube Channels + Staff Directory */}
          <div className="space-y-8 lg:col-span-5">
            <div className="rounded-md border border-line bg-surface-elevated p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-serif text-xl font-semibold text-ink">
                  {t('nav.results')}
                </h2>
                <Award className="h-5 w-5 text-accent" aria-hidden="true" />
              </div>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                {t('results.pageSubtitle')}
              </p>
              <div className="mt-4 grid grid-cols-2 gap-3 border-y border-line py-4">
                <div>
                  <p className="text-xs text-ink-subtle">{latestResultYear} · {t('results.kpiPassRate')}</p>
                  <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-accent">
                    {avgPassLatest.toFixed(1)}%
                  </p>
                </div>
                <div>
                  <p className="text-xs text-ink-subtle">{t('results.colGrade')}</p>
                  <p className="mt-1 font-mono text-sm font-medium tabular-nums text-ink">
                    {t('results.grade_10')} &amp; {t('results.grade_12')}
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink-subtle">
                    {results.length} {t('results.entriesLabel')}
                  </p>
                </div>
              </div>
              <div className="mt-4">
                <Link
                  to="/results"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline"
                >
                  <span>{t('results.pageTitle')}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div className="rounded-md border border-line bg-surface-elevated p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-serif text-xl font-semibold text-ink">
                  {t('nav.forms')}
                </h2>
                <FileText className="h-5 w-5 text-accent" aria-hidden="true" />
              </div>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                {t('forms.pageSubtitle')}
              </p>
              <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-sm">
                <span className="font-mono text-xs tabular-nums text-ink-subtle">
                  {forms.length} {t('forms.entriesLabel')}
                </span>
                <Link
                  to="/forms"
                  className="inline-flex items-center gap-1.5 font-medium text-accent hover:underline"
                >
                  <span>{t('forms.pageTitle')}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div className="overflow-hidden rounded-md border border-line bg-surface-elevated p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-serif text-xl font-semibold text-ink">
                  {t('home.videosHeading')}
                </h2>
                <Youtube className="h-5 w-5 shrink-0 text-heritage" aria-hidden="true" />
              </div>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                {t('videos.pageSubtitle')}
              </p>
              <ul className="mt-4 divide-y divide-line text-sm">
                {videos.slice(0, 3).map((v) => {
                  const parsed = parseYouTubeInput(v.youtubeUrl);
                  return (
                    <li key={v.id} className="flex min-w-0 items-center gap-3 py-3">
                      {parsed.valid && parsed.thumbnailUrl && (
                        <a
                          href={v.youtubeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={resolveBilingual(v.title, language).text}
                          className="relative h-14 w-24 shrink-0 overflow-hidden rounded bg-black"
                        >
                          <img
                            src={parsed.thumbnailUrl}
                            alt={resolveBilingual(v.title, language).text}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute inset-0 flex items-center justify-center bg-black/35 transition-colors hover:bg-black/20">
                            <Play className="h-4 w-4 text-white" aria-hidden="true" />
                          </span>
                        </a>
                      )}
                      <div className="min-w-0 flex-1 overflow-hidden">
                        <a
                          href={v.youtubeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="line-clamp-2 block font-medium text-ink hover:text-accent"
                        >
                          {resolveBilingual(v.title, language).text}
                        </a>
                        <a
                          href={v.channelUrl || settings.socialLinks.youtubePrimary}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 flex max-w-full items-center gap-1 text-xs font-medium text-accent hover:underline"
                        >
                          <span className="min-w-0 truncate">{v.channelName}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                        </a>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-4">
                <Link
                  to="/videos"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline"
                >
                  <span>{t('home.viewAllVideos')}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div className="rounded-md border border-line bg-surface-elevated p-6">
              <h2 className="font-serif text-xl font-semibold text-ink">
                {t('home.staffHeading')}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                {t('home.staffIntro')}
              </p>
              <ul className="mt-4 divide-y divide-line text-sm">
                {staff.slice(0, 3).map((member) => (
                  <li key={member.id} className="py-2.5">
                    <Link to={`/staff/${member.id}`} className="group block">
                      <p className="font-medium text-ink group-hover:text-accent">
                        {resolveBilingual(member.fullName, language).text}
                      </p>
                      <p className="text-xs text-ink-subtle">
                        {resolveBilingual(member.designation, language).text} ·{' '}
                        {resolveBilingual(member.department, language).text}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="mt-4">
                <Link
                  to="/staff"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline"
                >
                  <span>{t('home.viewStaffDirectory')}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Location & Google Maps Banner */}
      <section className="border-t border-line bg-surface/50">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <h2 className="font-serif text-2xl font-semibold text-ink">
                {t('home.locationHeading')}
              </h2>
              <p className="mt-3 text-base leading-relaxed text-ink-muted">
                {resolveBilingual(settings.address, language).text}
              </p>
              <p className="mt-2 font-mono text-xs tabular-nums text-ink-subtle">
                {settings.coordinates.lat.toFixed(7)}, {settings.coordinates.lng.toFixed(7)}
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <a
                  href={settings.coordinates.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-accent px-4 py-2.5 text-sm font-medium text-accent-contrast transition-colors hover:bg-accent-hover"
                >
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                  <span>{t('home.openGoogleMaps')}</span>
                </a>
                <Link
                  to="/contact"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-line-strong bg-surface-elevated px-4 py-2.5 text-sm font-medium text-ink hover:bg-surface"
                >
                  <span>{t('home.viewContactPage')}</span>
                </Link>
              </div>
            </div>
            <div className="overflow-hidden rounded-md border border-line bg-surface-elevated lg:col-span-7">
              <iframe
                title={t('home.locationHeading')}
                src={`https://maps.google.com/maps?hl=${language === 'gu' ? 'gu' : 'en'}&q=${encodeURIComponent(
                  "St. Xavier's High School, HX89+7H6, St Xaviers Rd, Gamdi, Anand, Gujarat 388001",
                )}&ll=${settings.coordinates.lat},${settings.coordinates.lng}&z=17&output=embed`}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                allowFullScreen
                className="h-80 w-full border-0"
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
