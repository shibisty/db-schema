import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'dbschema:theme';
const ThemeModeContext = createContext(null);

function readStored() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === 'day' || value === 'night' ? value : null;
  } catch {
    return null;
  }
}

function detectPreferred() {
  if (typeof window === 'undefined' || !window.matchMedia) return 'day';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'day';
}

/** 'day' | 'night' (Primer's names). Remembered; the first visit follows the system setting. */
export function ThemeModeProvider({ children }) {
  const [mode, setMode] = useState(() => readStored() ?? detectPreferred());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      /* storage unavailable: the choice is just not remembered */
    }
    // native scrollbars, inputs and form controls follow the theme too
    document.documentElement.style.colorScheme = mode === 'night' ? 'dark' : 'light';
  }, [mode]);

  const value = useMemo(() => ({ mode, toggle: () => setMode((m) => (m === 'day' ? 'night' : 'day')) }), [mode]);
  return <ThemeModeContext.Provider value={value}>{children}</ThemeModeContext.Provider>;
}

export function useThemeMode() {
  const ctx = useContext(ThemeModeContext);
  if (!ctx) throw new Error('useThemeMode must be used inside <ThemeModeProvider>');
  return ctx;
}
