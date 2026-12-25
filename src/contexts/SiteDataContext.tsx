import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  INITIAL_ALBUMS,
  INITIAL_EVENTS,
  INITIAL_MEDIA,
  INITIAL_NOTICES,
  INITIAL_RESULTS,
  INITIAL_SCHOOL_SETTINGS,
  INITIAL_STAFF,
  INITIAL_VIDEOS,
} from '../data/seedData';
import { PublicSitePayload } from '../types/content';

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
};

const SiteDataContext = createContext<SiteDataContextValue | null>(null);

export function SiteDataProvider({ children }: { children: React.ReactNode }) {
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
      const json = (await res.json()) as PublicSitePayload;
      if (json && json.settings) {
        setData(json);
      }
    } catch {
      // Graceful fallback to static seed payload when API backend is unavailable (e.g. static preview)
      setError(null);
    } finally {
      setLoading(false);
    }
  }, []);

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
