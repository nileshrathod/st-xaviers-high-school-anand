import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, ExternalLink, FileText, X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteData } from '../contexts/SiteDataContext';
import { resolvePublicAssetUrl } from '../lib/assets';
import { resolveBilingual } from '../lib/bilingual';
import type { WelcomePopupConfig } from '../types/content';

const SESSION_DISMISS_KEY = 'sxhs_welcome_popup_dismissed_v1';

interface WelcomePopupModalProps {
  overrideConfig?: WelcomePopupConfig;
  forceOpen?: boolean;
  onCloseOverride?: () => void;
}

function isSafeInternalRoute(url: string): boolean {
  return url.startsWith('/') && !url.startsWith('//') && !url.startsWith('/assets/') && !url.startsWith('/api/');
}

function isSafeDocumentOrExternalUrl(url: string): boolean {
  return (
    url.startsWith('https://') ||
    url.startsWith('http://') ||
    url.startsWith('/assets/') ||
    url.startsWith('/api/')
  );
}

export function WelcomePopupModal({
  overrideConfig,
  forceOpen = false,
  onCloseOverride,
}: WelcomePopupModalProps) {
  const { language, t } = useLanguage();
  const { data, loading } = useSiteData();
  const location = useLocation();
  const config = overrideConfig ?? data.settings.welcomePopup;
  const isWaitingForLiveConfig = !forceOpen && !overrideConfig && loading;

  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (forceOpen) {
      setIsOpen(true);
      return;
    }

    if (isWaitingForLiveConfig) {
      setIsOpen(false);
      return;
    }

    if (!config?.enabled) {
      setIsOpen(false);
      return;
    }

    if (location.pathname.startsWith('/admin')) {
      setIsOpen(false);
      return;
    }

    try {
      const dismissed = sessionStorage.getItem(SESSION_DISMISS_KEY);
      if (!dismissed) {
        setIsOpen(true);
      }
    } catch {
      setIsOpen(true);
    }
  }, [config?.enabled, forceOpen, isWaitingForLiveConfig, location.pathname]);

  const handleClose = () => {
    setIsOpen(false);
    if (!forceOpen) {
      try {
        sessionStorage.setItem(SESSION_DISMISS_KEY, '1');
      } catch {
        // Ignore restricted storage environments
      }
    }
    onCloseOverride?.();
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  if (isWaitingForLiveConfig || !isOpen || !config) {
    return null;
  }

  const title = resolveBilingual(config.title, language).text;
  const description = resolveBilingual(config.description, language).text;
  const documentLabel = resolveBilingual(config.documentLabel, language).text;
  const ctaLabel = resolveBilingual(config.ctaLabel, language).text;
  const imageSrc = config.imageUrl ? resolvePublicAssetUrl(config.imageUrl) : null;
  const docHref =
    config.documentUrl && isSafeDocumentOrExternalUrl(config.documentUrl)
      ? resolvePublicAssetUrl(config.documentUrl)
      : null;
  const ctaUrl = config.ctaUrl?.trim() || null;

  const isDocumentMode = config.contentType === 'document';
  const docBadgeLabel =
    config.documentType === 'word' ? 'WORD (.DOCX)' : config.documentType === 'pdf' ? 'PDF' : 'DOCUMENT';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sx-welcome-popup-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={handleClose}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-line bg-canvas shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={handleClose}
          aria-label={t('popup.closeModal')}
          className="absolute top-3 right-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full border border-line bg-canvas/90 text-ink shadow-sm transition-colors hover:bg-surface"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        {/* Image mode (default) */}
        {!isDocumentMode && imageSrc && (
          <div className="relative aspect-16/10 w-full overflow-hidden border-b border-line bg-surface">
            <img
              src={imageSrc}
              alt={title}
              className="h-full w-full object-cover"
            />
          </div>
        )}

        <div className="p-6 sm:p-7">
          <h2
            id="sx-welcome-popup-title"
            className="pr-8 font-serif text-xl font-semibold text-ink sm:text-2xl"
          >
            {title}
          </h2>

          {description && (
            <p className="mt-2.5 text-sm leading-relaxed text-ink-muted sm:text-base">
              {description}
            </p>
          )}

          {/* Document card when contentType is 'document' OR when a document is attached alongside image */}
          {docHref && (
            <div
              className={`mt-5 flex flex-col justify-between gap-4 rounded-md border p-4 sm:flex-row sm:items-center ${
                isDocumentMode
                  ? 'border-accent/40 bg-accent-soft/60'
                  : 'border-line bg-surface'
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-md ${
                    config.documentType === 'word'
                      ? 'bg-blue-700 text-white'
                      : 'bg-red-700 text-white'
                  }`}
                >
                  <FileText className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink-subtle">
                    {docBadgeLabel} · {t('forms.opensNewWindow')}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-ink">
                    {documentLabel || t('popup.openDocument')}
                  </p>
                </div>
              </div>
              <a
                href={docHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-contrast transition-colors hover:bg-accent-hover"
              >
                <span>{t('popup.openDocument')}</span>
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <div className="flex flex-wrap items-center gap-3">
              {ctaUrl && isSafeInternalRoute(ctaUrl) && (
                <Link
                  to={ctaUrl}
                  onClick={handleClose}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-contrast transition-colors hover:bg-accent-hover"
                >
                  <span>{ctaLabel || t('popup.dismiss')}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              )}
              {ctaUrl && !isSafeInternalRoute(ctaUrl) && isSafeDocumentOrExternalUrl(ctaUrl) && (
                <a
                  href={resolvePublicAssetUrl(ctaUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-contrast transition-colors hover:bg-accent-hover"
                >
                  <span>{ctaLabel || t('popup.openDocument')}</span>
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
            </div>

            <button
              type="button"
              onClick={handleClose}
              className="inline-flex min-h-[42px] items-center rounded-md border border-line-strong bg-surface-elevated px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface"
            >
              {t('popup.dismiss')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
