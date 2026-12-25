import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import enDict from '../i18n/en.json';
import guDict from '../i18n/gu.json';
import { Language } from '../types/content';

const STORAGE_KEY = 'sxhs_language';

type DictTree = Record<string, unknown>;

const dictionaries: Record<Language, DictTree> = {
  en: enDict as DictTree,
  gu: guDict as DictTree,
};

function lookupPath(tree: DictTree, key: string): unknown {
  const parts = key.split('.');
  let current: unknown = tree;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in (current as DictTree)) {
      current = (current as DictTree)[part];
    } else {
      return undefined;
    }
  }
  return current;
}

interface LanguageContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  tArray: (key: string) => string[];
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function getInitialLanguage(): Language {
  if (typeof window === 'undefined') return 'en';
  try {
    const params = new URLSearchParams(window.location.search);
    const urlLang = params.get('lang');
    if (urlLang === 'gu' || urlLang === 'en') {
      return urlLang;
    }
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'gu' || stored === 'en') {
      return stored;
    }
  } catch {
    // ignore storage restriction
  }
  return 'en';
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>(getInitialLanguage);

  const setLanguage = (nextLang: Language) => {
    setLanguageState(nextLang);
    try {
      window.localStorage.setItem(STORAGE_KEY, nextLang);
    } catch {
      // ignore storage restriction
    }
  };

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = 'ltr';
  }, [language]);

  const value = useMemo<LanguageContextValue>(() => {
    const t = (key: string, vars?: Record<string, string | number>): string => {
      const primary = lookupPath(dictionaries[language], key);
      const fallback = primary === undefined ? lookupPath(dictionaries.en, key) : primary;
      let str = typeof fallback === 'string' ? fallback : key;
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
        }
      }
      return str;
    };

    const tArray = (key: string): string[] => {
      const primary = lookupPath(dictionaries[language], key);
      if (Array.isArray(primary)) return primary.map(String);
      const fallback = lookupPath(dictionaries.en, key);
      if (Array.isArray(fallback)) return fallback.map(String);
      return [];
    };

    return { language, setLanguage, t, tArray };
  }, [language]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return ctx;
}
