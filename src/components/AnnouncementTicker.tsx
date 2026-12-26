import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteData } from '../contexts/SiteDataContext';
import { resolvePublicAssetUrl } from '../lib/assets';
import { resolveBilingual } from '../lib/bilingual';
import type { AnnouncementTickerConfig } from '../types/content';

interface AnnouncementTickerProps {
  overrideConfig?: AnnouncementTickerConfig;
  previewMode?: boolean;
}

function isSafeInternalRoute(url: string): boolean {
  return url.startsWith('/') && !url.startsWith('//') && !url.startsWith('/assets/') && !url.startsWith('/api/');
}

function isSafeExternalOrFileUrl(url: string): boolean {
  return (
    url.startsWith('https://') ||
    url.startsWith('http://') ||
    url.startsWith('/assets/') ||
    url.startsWith('/api/')
  );
}

export function AnnouncementTicker({ overrideConfig, previewMode = false }: AnnouncementTickerProps) {
  const { language } = useLanguage();
  const { data, loading } = useSiteData();
  const config = overrideConfig ?? data.settings.announcementTicker;

  if (!previewMode && !overrideConfig && loading) {
    return null;
  }

  if (!config || (!config.enabled && !previewMode)) {
    return null;
  }

  const messageText = resolveBilingual(config.message, language).text.trim();
  if (!messageText) {
    return null;
  }

  const bgColor = /^#[0-9a-fA-F]{6}$/.test(config.backgroundColor)
    ? config.backgroundColor
    : '#b45309';
  const fgColor = /^#[0-9a-fA-F]{6}$/.test(config.textColor)
    ? config.textColor
    : '#ffffff';
  const fontSize = Math.min(24, Math.max(12, Number(config.fontSizePx) || 15));
  const duration = Math.min(60, Math.max(10, Number(config.speedSeconds) || 26));

  const linkUrl = config.linkUrl?.trim() || null;

  const tickerSegment = (
    <span className="inline-flex shrink-0 items-center gap-8 pr-10 font-medium tracking-wide">
      <span>{messageText}</span>
      <span aria-hidden="true" className="opacity-60">
        ★
      </span>
      <span>{messageText}</span>
      <span aria-hidden="true" className="opacity-60">
        ★
      </span>
    </span>
  );

  const trackStyle = {
    '--sx-ticker-duration': `${duration}s`,
    fontSize: `${fontSize}px`,
  } as React.CSSProperties;

  return (
    <div
      role="region"
      aria-label="School announcement"
      style={{ backgroundColor: bgColor, color: fgColor }}
      className={`w-full max-w-full overflow-hidden border-b border-black/15 shadow-xs ${
        previewMode ? 'rounded-md' : ''
      }`}
    >
      <div className="mx-auto flex w-full max-w-7xl items-stretch overflow-hidden">
        <div className="sx-ticker-wrap relative min-w-0 flex-1 overflow-hidden py-2.5">
          {linkUrl && isSafeInternalRoute(linkUrl) ? (
            <Link
              to={linkUrl}
              className="sx-ticker-track items-center hover:underline focus:underline"
              style={trackStyle}
            >
              {tickerSegment}
              {tickerSegment}
            </Link>
          ) : linkUrl && isSafeExternalOrFileUrl(linkUrl) ? (
            <a
              href={resolvePublicAssetUrl(linkUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="sx-ticker-track items-center hover:underline focus:underline"
              style={trackStyle}
            >
              {tickerSegment}
              {tickerSegment}
            </a>
          ) : (
            <div className="sx-ticker-track items-center" style={trackStyle}>
              {tickerSegment}
              {tickerSegment}
            </div>
          )}
        </div>

        {linkUrl && (isSafeInternalRoute(linkUrl) || isSafeExternalOrFileUrl(linkUrl)) && (
          <div className="z-10 hidden shrink-0 items-center border-l border-white/25 bg-black/15 px-3 sm:flex">
            {isSafeInternalRoute(linkUrl) ? (
              <Link
                to={linkUrl}
                className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                aria-label="Open announcement link"
              >
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            ) : (
              <a
                href={resolvePublicAssetUrl(linkUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                aria-label="Open announcement link"
              >
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
