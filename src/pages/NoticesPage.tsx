import { useMemo, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteData } from '../contexts/SiteDataContext';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { formatSchoolDate, isValidSafeUrl, resolveBilingual } from '../lib/bilingual';
import { NoticeCategory } from '../types/content';

const NOTICE_CATEGORIES: NoticeCategory[] = [
  'announcement',
  'holiday',
  'examination',
  'event',
  'parent_communication',
  'circular',
  'deadline',
];

export function NoticesPage() {
  const { language, t } = useLanguage();
  const { data } = useSiteData();
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  useDocumentMeta({
    title: t('notices.pageTitle'),
    description: t('notices.pageSubtitle'),
    language,
  });

  const filteredNotices = useMemo(() => {
    if (selectedCategory === 'all') return data.notices;
    return data.notices.filter((n) => n.category === selectedCategory);
  }, [data.notices, selectedCategory]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="border-b border-line pb-8">
        <h1 className="font-serif text-3xl font-semibold text-ink sm:text-4xl">
          {t('notices.pageTitle')}
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink-muted">
          {t('notices.pageSubtitle')}
        </p>
        <p className="mt-3 text-xs text-ink-subtle">{t('notices.privacyReminder')}</p>
      </header>

      {/* Category Filter Buttons */}
      <div
        role="group"
        aria-label={t('notices.allCategories')}
        className="mt-6 flex flex-wrap gap-2"
      >
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className={`min-h-[40px] whitespace-nowrap rounded-md border px-3.5 py-2 text-sm font-medium transition-colors ${
            selectedCategory === 'all'
              ? 'border-accent bg-accent text-accent-contrast'
              : 'border-line bg-surface-elevated text-ink-muted hover:text-ink'
          }`}
        >
          {t('notices.allCategories')}
        </button>
        {NOTICE_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`min-h-[40px] whitespace-nowrap rounded-md border px-3.5 py-2 text-sm font-medium transition-colors ${
              selectedCategory === cat
                ? 'border-accent bg-accent text-accent-contrast'
                : 'border-line bg-surface-elevated text-ink-muted hover:text-ink'
            }`}
          >
            {t(`notices.categories.${cat}`)}
          </button>
        ))}
      </div>

      {/* Notices Feed */}
      {filteredNotices.length === 0 ? (
        <div className="mt-10 rounded-md border border-line bg-surface-elevated p-8 text-center text-sm text-ink-muted">
          {t('notices.noNotices')}
        </div>
      ) : (
        <div className="mt-8 space-y-5">
          {filteredNotices.map((notice) => {
            const title = resolveBilingual(notice.title, language);
            const desc = resolveBilingual(notice.description, language);
            const attachmentLabel = notice.attachmentLabel
              ? resolveBilingual(notice.attachmentLabel, language).text
              : t('events.downloadAttachment');

            return (
              <article
                key={notice.id}
                className="rounded-md border border-line bg-surface-elevated p-6"
              >
                <div className="flex flex-wrap items-center gap-2 text-xs text-ink-subtle tabular-nums">
                  {notice.isPinned && (
                    <>
                      <span className="font-semibold text-heritage">{t('notices.pinned')}</span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <span>{t(`notices.categories.${notice.category}`)}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {t('notices.publishedOn')}: {formatSchoolDate(notice.publishedDate, language)}
                  </span>
                  {notice.expiryDate && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        {t('notices.validUntil')}: {formatSchoolDate(notice.expiryDate, language)}
                      </span>
                    </>
                  )}
                  {notice.verificationStatus !== 'verified' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{t('site.pendingVerification')}</span>
                    </>
                  )}
                </div>

                <h2 className="mt-2 font-serif text-xl font-semibold text-ink">{title.text}</h2>
                {(title.isFallback || desc.isFallback) && language === 'gu' && (
                  <p className="mt-1 text-xs text-ink-subtle">{t('site.fallbackLanguageNote')}</p>
                )}

                <p className="mt-3 max-w-prose text-sm leading-relaxed text-ink-muted">
                  {desc.text}
                </p>

                {notice.attachmentUrl && isValidSafeUrl(notice.attachmentUrl) && (
                  <div className="mt-4 pt-2">
                    <a
                      href={notice.attachmentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline"
                    >
                      <span>{attachmentLabel}</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
