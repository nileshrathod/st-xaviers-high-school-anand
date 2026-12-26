import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DEFAULT_PALETTE_ID, isValidPaletteId } from '../lib/palettes';
import { ThemeMode, ThemePaletteId, ThemePreference } from '../types/content';

const STORAGE_KEY = 'sxhs_theme_preference';
const PALETTE_STORAGE_KEY = 'sxhs_theme_palette_id';
const LAYOUT_WIDTH_KEY = 'sxhs_layout_width';

export type LayoutWidthMode = 'standard' | 'wide';

interface ThemeContextValue {
  preference: ThemePreference;
  resolvedTheme: ThemeMode;
  paletteId: ThemePaletteId;
  activePaletteId: ThemePaletteId;
  layoutWidth: LayoutWidthMode;
  setThemePreference: (pref: ThemePreference) => void;
  toggleTheme: () => void;
  applySitePalette: (palette: ThemePaletteId) => void;
  setPreviewPalette: (palette: ThemePaletteId | null) => void;
  setLayoutWidth: (mode: LayoutWidthMode) => void;
  toggleLayoutWidth: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function getSystemTheme(): ThemeMode {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getInitialPreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') {
      return stored;
    }
  } catch {
    // ignore storage errors
  }
  return 'system';
}

function getInitialPalette(): ThemePaletteId {
  if (typeof window === 'undefined') return DEFAULT_PALETTE_ID;
  try {
    const stored = window.localStorage.getItem(PALETTE_STORAGE_KEY);
    if (isValidPaletteId(stored)) {
      return stored;
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_PALETTE_ID;
}

function getInitialLayoutWidth(): LayoutWidthMode {
  if (typeof window === 'undefined') return 'standard';
  try {
    const stored = window.localStorage.getItem(LAYOUT_WIDTH_KEY);
    if (stored === 'wide' || stored === 'standard') {
      return stored;
    }
  } catch {
    // ignore storage errors
  }
  return 'standard';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>(getInitialPreference);
  const [systemTheme, setSystemTheme] = useState<ThemeMode>(getSystemTheme);
  const [paletteId, setPaletteId] = useState<ThemePaletteId>(getInitialPalette);
  const [previewPaletteId, setPreviewPaletteId] = useState<ThemePaletteId | null>(null);
  const [layoutWidth, setLayoutWidthState] = useState<LayoutWidthMode>(getInitialLayoutWidth);

  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (event: MediaQueryListEvent) => {
      setSystemTheme(event.matches ? 'dark' : 'light');
    };
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const resolvedTheme: ThemeMode = preference === 'system' ? systemTheme : preference;
  const activePaletteId: ThemePaletteId = previewPaletteId ?? paletteId;

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [resolvedTheme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-palette', activePaletteId);
  }, [activePaletteId]);

  useEffect(() => {
    document.documentElement.setAttribute('data-layout', layoutWidth);
  }, [layoutWidth]);

  const setThemePreference = useCallback((pref: ThemePreference) => {
    setPreferenceState(pref);
    try {
      if (pref === 'system') {
        window.localStorage.removeItem(STORAGE_KEY);
      } else {
        window.localStorage.setItem(STORAGE_KEY, pref);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleTheme = useCallback(() => {
    const next: ThemeMode = resolvedTheme === 'dark' ? 'light' : 'dark';
    setThemePreference(next);
  }, [resolvedTheme, setThemePreference]);

  const applySitePalette = useCallback((nextPalette: ThemePaletteId) => {
    const safePalette = isValidPaletteId(nextPalette) ? nextPalette : DEFAULT_PALETTE_ID;
    setPaletteId(safePalette);
    try {
      window.localStorage.setItem(PALETTE_STORAGE_KEY, safePalette);
    } catch {
      // ignore storage errors
    }
  }, []);

  const setPreviewPalette = useCallback((nextPreview: ThemePaletteId | null) => {
    if (nextPreview === null) {
      setPreviewPaletteId(null);
      return;
    }
    if (isValidPaletteId(nextPreview)) {
      setPreviewPaletteId(nextPreview);
    }
  }, []);

  const setLayoutWidth = useCallback((mode: LayoutWidthMode) => {
    setLayoutWidthState(mode);
    try {
      window.localStorage.setItem(LAYOUT_WIDTH_KEY, mode);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleLayoutWidth = useCallback(() => {
    setLayoutWidth(layoutWidth === 'wide' ? 'standard' : 'wide');
  }, [layoutWidth, setLayoutWidth]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference,
      resolvedTheme,
      paletteId,
      activePaletteId,
      layoutWidth,
      setThemePreference,
      toggleTheme,
      applySitePalette,
      setPreviewPalette,
      setLayoutWidth,
      toggleLayoutWidth,
    }),
    [
      preference,
      resolvedTheme,
      paletteId,
      activePaletteId,
      layoutWidth,
      setThemePreference,
      toggleTheme,
      applySitePalette,
      setPreviewPalette,
      setLayoutWidth,
      toggleLayoutWidth,
    ],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}
