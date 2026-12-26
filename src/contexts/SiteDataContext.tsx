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
      const res = await fetch('/api/public/site', {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok) {
        // Static mirrors without an API worker return 404/HTML; surface real backend 5xx errors.
        if (res.status >= 500 && contentType.includes('application/json')) {
          const errJson = (await res.json().catch(() => ({}))) as { error?: string };
          setError(errJson.error || 'Could not load school records from the database.');
        }
        return;
      }
      if (!contentType.includes('application/json')) {
        return;
      }
      const json = (await res.json()) as Partial<PublicSitePayload>;
      if (json && json.settings) {
        const nextPalette = isValidPaletteId(json.settings.themePaletteId)
          ? json.settings.themePaletteId
          : INITIAL_SCHOOL_SETTINGS.themePaletteId;
        setData({
          settings: {
            ...INITIAL_SCHOOL_SETTINGS,
            ...json.settings,
            themePaletteId: nextPalette,
            announcementTicker: json.settings.announcementTicker || INITIAL_SCHOOL_SETTINGS.announcementTicker,
            welcomePopup: json.settings.welcomePopup || INITIAL_SCHOOL_SETTINGS.welcomePopup,
          },
          events: Array.isArray(json.events) ? json.events : [],
          albums: Array.isArray(json.albums) ? json.albums : [],
          media: Array.isArray(json.media) ? json.media : [],
          videos: Array.isArray(json.videos) ? json.videos : [],
          staff: Array.isArray(json.staff) ? json.staff : [],
          notices: Array.isArray(json.notices) ? json.notices : [],
          forms: Array.isArray(json.forms) ? json.forms : [],
          results: Array.isArray(json.results) ? json.results : [],
        });
        applySitePalette(nextPalette);
      }
    } catch {
      // Keep last loaded state if offline or static-only mirror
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
