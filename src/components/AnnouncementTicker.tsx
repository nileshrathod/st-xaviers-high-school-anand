import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Megaphone } from 'lucide-react';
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
  const { data } = useSiteData();
  const config = overrideConfig ?? data.settings.announcementTicker;

  if (!config || (!config.enabled && !previewMode)) {
    return null;
  }

  const labelText = resolveBilingual(config.label, language).text.trim();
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

  const tickerContent = (
    <span className="inline-flex items-center gap-8 pr-12 font-medium tracking-wide">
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
      aria-label={labelText || 'School announcement'}
      style={{ backgroundColor: bgColor, color: fgColor }}
      className={`border-b border-black/15 shadow-xs ${previewMode ? 'rounded-md overflow-hidden' : ''}`}
    >
      <div className="mx-auto flex max-w-7xl items-stretch">
        {labelText && (
          <div className="z-10 flex shrink-0 items-center gap-2 border-r border-white/25 bg-black/20 px-3.5 py-2.5 text-xs font-semibold uppercase tracking-wider sm:px-4">
            <Megaphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">{labelText}</span>
          </div>
        )}

        <div className="sx-ticker-wrap flex flex-1 items-center py-2">
          {linkUrl && isSafeInternalRoute(linkUrl) ? (
            <Link
              to={linkUrl}
              className="sx-ticker-track items-center hover:underline focus:underline"
              style={trackStyle}
            >
              {tickerContent}
              {tickerContent}
            </Link>
          ) : linkUrl && isSafeExternalOrFileUrl(linkUrl) ? (
            <a
              href={resolvePublicAssetUrl(linkUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="sx-ticker-track items-center hover:underline focus:underline"
              style={trackStyle}
            >
              {tickerContent}
              {tickerContent}
            </a>
          ) : (
            <div className="sx-ticker-track items-center" style={trackStyle}>
              {tickerContent}
              {tickerContent}
            </div>
          )}
        </div>

        {linkUrl && (isSafeInternalRoute(linkUrl) || isSafeExternalOrFileUrl(linkUrl)) && (
          <div className="hidden shrink-0 items-center border-l border-white/25 bg-black/15 px-3 sm:flex">
            {isSafeInternalRoute(linkUrl) ? (
              <Link
                to={linkUrl}
                className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                aria-label={labelText || 'Open announcement link'}
              >
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            ) : (
              <a
                href={resolvePublicAssetUrl(linkUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                aria-label={labelText || 'Open announcement link'}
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
