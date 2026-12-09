import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { LOCALES, detectLocale, plural, translate } from './translations.js';

const STORAGE_KEY = 'dbschema:lang';
const LanguageContext = createContext(null);

function readStored() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return LOCALES.includes(value) ? value : null;
  } catch {
    return null;
  }
}

export function LanguageProvider({ children }) {
  const [locale, setLocale] = useState(() => readStored() ?? detectLocale());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, locale);
    } catch {
      /* storage unavailable: the choice is just not remembered */
    }
    document.documentElement.lang = locale;
  }, [locale]);

  const value = useMemo(
    () => ({
      locale,
      setLocale,
      t: (key, ...args) => translate(locale, key, ...args),
      tn: (key, n) => plural(locale, key, n),
    }),
    [locale],
  );
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used inside <LanguageProvider>');
  return ctx;
}
