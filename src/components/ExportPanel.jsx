import React, { useMemo, useState } from 'react';
import { Box, Text, SegmentedControl, Flash } from '@primer/react';
import { schemaToSql } from '../export/toSql.js';
import { schemaToLaravelMigrations } from '../export/toLaravel.js';
import { formatSql } from '../lib/sqlFormatter';
import { highlightSql } from '../lib/highlightSql';
import CodeBlock from './CodeBlock';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import { useThemeMode } from '../theme/ThemeModeContext.jsx';

export default function ExportPanel({ schema, hasErrors }) {
  const { t } = useLanguage();
  const { mode: colorMode } = useThemeMode();
  const [mode, setMode] = useState('sql'); // 'sql' | 'laravel'
  const [activeFile, setActiveFile] = useState(0);

  const sql = useMemo(() => {
    const raw = schemaToSql(schema);
    const formatted = formatSql(raw, { indent: '2', emptyLines: false });
    const code = formatted.ok ? formatted.output + '\n' : raw;
    return { code, formatted: formatted.ok, error: formatted.ok ? null : formatted.message };
  }, [schema]);
  const tokens = useMemo(() => (sql.formatted ? highlightSql(sql.code, colorMode) : null), [sql, colorMode]);
  const migrations = useMemo(() => schemaToLaravelMigrations(schema), [schema]);

  const current = migrations[Math.min(activeFile, migrations.length - 1)];

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', borderLeft: '1px solid', borderColor: 'border.default' }}>
      <Box sx={{ px: 3, py: 2, borderBottom: '1px solid', borderColor: 'border.default' }}>
        <Text sx={{ fontWeight: 'bold', fontSize: 1, display: 'block', mb: 2 }}>{t('export.title')}</Text>
        <SegmentedControl aria-label={t('export.format')} size="small">
          <SegmentedControl.Button selected={mode === 'sql'} onClick={() => setMode('sql')}>
            {t('export.sql')}
          </SegmentedControl.Button>
          <SegmentedControl.Button selected={mode === 'laravel'} onClick={() => setMode('laravel')}>
            {t('export.laravel')}
          </SegmentedControl.Button>
        </SegmentedControl>
      </Box>

      {hasErrors && (
        <Flash variant="warning" sx={{ borderRadius: 0, fontSize: 0, py: 1 }}>
          {t('export.hasErrors')}
        </Flash>
      )}
      {mode === 'sql' && sql.error && (
        <Flash variant="danger" sx={{ borderRadius: 0, fontSize: 0, py: 1 }}>
          {t('export.formatError', sql.error)}
        </Flash>
      )}

      {mode === 'laravel' && migrations.length > 0 && (
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', px: 3, py: 2, borderBottom: '1px solid', borderColor: 'border.muted' }}>
          {migrations.map((m, idx) => (
            <Box
              as="button"
              key={m.filename}
              onClick={() => setActiveFile(idx)}
              title={m.filename}
              sx={{
                fontSize: 0,
                fontFamily: 'mono',
                px: 2,
                py: '2px',
                borderRadius: 2,
                border: '1px solid',
                borderColor: current === m ? 'accent.emphasis' : 'border.default',
                bg: current === m ? 'accent.subtle' : 'canvas.default',
                color: 'fg.default',
                cursor: 'pointer',
              }}
            >
              {m.kind === 'foreignKeys' ? t('export.foreignKeys') : m.label}
            </Box>
          ))}
        </Box>
      )}

      <Box sx={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
        {mode === 'sql' ? (
          <CodeBlock code={sql.code} tokens={tokens} filename="schema.sql" />
        ) : current ? (
          <CodeBlock code={current.content} filename={current.filename} />
        ) : (
          <Box sx={{ p: 3 }}>
            <Text sx={{ color: 'fg.muted' }}>{t('export.noTables')}</Text>
          </Box>
        )}
      </Box>
    </Box>
  );
}
