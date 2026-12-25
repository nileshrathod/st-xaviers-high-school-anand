import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Play, Youtube } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteData } from '../contexts/SiteDataContext';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { formatSchoolDate, resolveBilingual } from '../lib/bilingual';
import { parseYouTubeInput } from '../lib/youtube';
import { VideoRecord } from '../types/content';

function VideoCard({ video }: { video: VideoRecord }) {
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
              <Link to={`/events/${relatedEvent.id}`} className="font-medium text-accent hover:underline">
                {t('videos.relatedEvent')}
              </Link>
            )}
            {relatedAlbum && (
              <Link to={`/gallery/${relatedAlbum.id}`} className="font-medium text-accent hover:underline">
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
  const { settings, videos } = data;

  useDocumentMeta({
    title: t('videos.pageTitle'),
    description: t('videos.pageSubtitle'),
    language,
  });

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
              <p className="mt-1.5 text-sm text-ink-muted">
                {t('videos.awaitingChannelVideos')}
              </p>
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
              <p className="text-xs font-medium text-ink-subtle">{t('videos.communityChannelLabel')}</p>
              <p className="mt-1 font-serif text-lg font-semibold text-ink">@XavieritesGamdi-Anand</p>
              <p className="mt-1.5 text-sm text-ink-muted">
                {t('site.directoryReported')}
              </p>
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

      {/* Video Cards */}
      <section className="mt-10">
        {videos.length === 0 ? (
          <div className="rounded-md border border-line bg-surface-elevated p-10 text-center text-sm text-ink-muted">
            {t('videos.noVideos')}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {videos.map((v) => (
              <VideoCard key={v.id} video={v} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
