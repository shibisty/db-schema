import React from 'react';
import { BaseStyles, ThemeProvider } from '@primer/react';
import { LanguageProvider } from './i18n/LanguageContext.jsx';
import { ThemeModeProvider, useThemeMode } from './theme/ThemeModeContext.jsx';

function PrimerTheme({ children }) {
  const { mode } = useThemeMode();
  return (
    <ThemeProvider colorMode={mode}>
      <BaseStyles>{children}</BaseStyles>
    </ThemeProvider>
  );
}

/** Language, color mode and Primer's theme for the whole app. */
export default function Providers({ children }) {
  return (
    <LanguageProvider>
      <ThemeModeProvider>
        <PrimerTheme>{children}</PrimerTheme>
      </ThemeModeProvider>
    </LanguageProvider>
  );
}
