import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  INITIAL_ALBUMS,
  INITIAL_EVENTS,
  INITIAL_FORMS,
  INITIAL_MEDIA,
  INITIAL_NOTICES,
  INITIAL_RESULTS,
  INITIAL_SCHOOL_SETTINGS,
  INITIAL_STAFF,
  INITIAL_VIDEOS,
} from '../data/seedData';
import { PublicSitePayload } from '../types/content';
import { isValidPaletteId } from '../lib/palettes';
import { useTheme } from './ThemeContext';

interface SiteDataContextValue {
  data: PublicSitePayload;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

const FALLBACK_PAYLOAD: PublicSitePayload = {
  settings: INITIAL_SCHOOL_SETTINGS,
  events: INITIAL_EVENTS,
  albums: INITIAL_ALBUMS,
  media: INITIAL_MEDIA,
  videos: INITIAL_VIDEOS,
  staff: INITIAL_STAFF,
  notices: INITIAL_NOTICES,
  results: INITIAL_RESULTS,
  forms: INITIAL_FORMS,
};

const SiteDataContext = createContext<SiteDataContextValue | null>(null);

export function SiteDataProvider({ children }: { children: React.ReactNode }) {
  const { applySitePalette } = useTheme();
  const [data, setData] = useState<PublicSitePayload>(FALLBACK_PAYLOAD);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch('/api/public/site', { headers: { Accept: 'application/json' } });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const json = (await res.json()) as Partial<PublicSitePayload>;
      if (json && json.settings) {
        const nextPalette = isValidPaletteId(json.settings.themePaletteId)
          ? json.settings.themePaletteId
          : INITIAL_SCHOOL_SETTINGS.themePaletteId;
        setData({
          ...FALLBACK_PAYLOAD,
          ...json,
          settings: {
            ...INITIAL_SCHOOL_SETTINGS,
            ...json.settings,
            themePaletteId: nextPalette,
            announcementTicker: json.settings.announcementTicker || INITIAL_SCHOOL_SETTINGS.announcementTicker,
            welcomePopup: json.settings.welcomePopup || INITIAL_SCHOOL_SETTINGS.welcomePopup,
          },
          forms: Array.isArray(json.forms) ? json.forms : INITIAL_FORMS,
          results: Array.isArray(json.results) ? json.results : INITIAL_RESULTS,
        });
        applySitePalette(nextPalette);
      }
    } catch {
      // Graceful fallback to static seed payload when API backend is unavailable (e.g. static preview)
      setError(null);
    } finally {
      setLoading(false);
    }
  }, [applySitePalette]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <SiteDataContext.Provider value={{ data, loading, error, refresh }}>
      {children}
    </SiteDataContext.Provider>
  );
}

export function useSiteData(): SiteDataContextValue {
  const ctx = useContext(SiteDataContext);
  if (!ctx) {
    throw new Error('useSiteData must be used within SiteDataProvider');
  }
  return ctx;
}
