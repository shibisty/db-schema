import React, { useRef } from 'react';
import { Box, Text, Button, IconButton, SegmentedControl, Tooltip } from '@primer/react';
import { PlusIcon, UploadIcon, DownloadIcon, DatabaseIcon, SyncIcon, SunIcon, MoonIcon } from '@primer/octicons-react';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import { LOCALES } from '../i18n/translations.js';
import { useThemeMode } from '../theme/ThemeModeContext.jsx';

export default function TopMenu({ onAddTable, onImport, onExportDsl, onReset, tableCount }) {
  const fileInputRef = useRef(null);
  const { t, tn, locale, setLocale } = useLanguage();
  const { mode, toggle } = useThemeMode();

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => onImport(String(reader.result));
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        px: 3,
        py: 2,
        borderBottom: '1px solid',
        borderColor: 'border.default',
        bg: 'canvas.default',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <DatabaseIcon size={20} />
        <Text sx={{ fontWeight: 'bold', fontSize: 2 }}>{t('app.title')}</Text>
        <Text sx={{ fontSize: 0, color: 'fg.muted' }}>{tn('app.tables', tableCount)}</Text>
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <Button leadingVisual={PlusIcon} size="small" onClick={onAddTable}>
          {t('menu.addTable')}
        </Button>
        <Tooltip aria-label={t('menu.open')}>
          <IconButton icon={UploadIcon} size="small" aria-label={t('menu.openAria')} onClick={() => fileInputRef.current?.click()} />
        </Tooltip>
        <input ref={fileInputRef} type="file" accept=".dbml,.txt" hidden onChange={handleFileChange} />
        <Tooltip aria-label={t('menu.download')}>
          <IconButton icon={DownloadIcon} size="small" aria-label={t('menu.downloadAria')} onClick={onExportDsl} />
        </Tooltip>
        <Tooltip aria-label={t('menu.example')}>
          <IconButton icon={SyncIcon} size="small" aria-label={t('menu.exampleAria')} onClick={onReset} />
        </Tooltip>

        <Box sx={{ width: '1px', alignSelf: 'stretch', bg: 'border.default', mx: 1 }} />

        <SegmentedControl aria-label={t('menu.language')} size="small">
          {LOCALES.map((l) => (
            <SegmentedControl.Button key={l} selected={locale === l} onClick={() => setLocale(l)}>
              {l.toUpperCase()}
            </SegmentedControl.Button>
          ))}
        </SegmentedControl>
        <Tooltip aria-label={mode === 'night' ? t('menu.toLight') : t('menu.toDark')}>
          <IconButton
            icon={mode === 'night' ? SunIcon : MoonIcon}
            size="small"
            aria-label={mode === 'night' ? t('menu.toLight') : t('menu.toDark')}
            onClick={toggle}
          />
        </Tooltip>
      </Box>
    </Box>
  );
}
