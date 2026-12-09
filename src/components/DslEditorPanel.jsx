import React, { useRef } from 'react';
import { Box, Text, Label, useTheme } from '@primer/react';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import { translateIssue } from '../i18n/issues.js';

const LINE_HEIGHT = 18;

export default function DslEditorPanel({ value, onChange, issues }) {
  const { t, tn, locale } = useLanguage();
  const { theme } = useTheme();
  const textareaRef = useRef(null);
  const gutterRef = useRef(null);
  const lineCount = value.split('\n').length;

  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity !== 'error');
  const errorLines = new Set(errors.map((i) => i.line).filter(Boolean));

  const jumpTo = (line) => {
    const ta = textareaRef.current;
    if (!ta || !line) return;
    const lines = value.split('\n');
    let start = 0;
    for (let i = 0; i < line - 1; i++) start += lines[i].length + 1;
    ta.focus();
    ta.setSelectionRange(start, start + (lines[line - 1] || '').length);
    ta.scrollTop = Math.max(0, (line - 3) * LINE_HEIGHT);
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', borderRight: '1px solid', borderColor: 'border.default' }}>
      <Box sx={{ px: 3, py: 2, borderBottom: '1px solid', borderColor: 'border.default', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
        <Text sx={{ fontWeight: 'bold', fontSize: 1 }}>{t('dsl.title')}</Text>
        <Box sx={{ display: 'flex', gap: 1 }}>
          {errors.length > 0 && <Label variant="danger">{tn('dsl.errors', errors.length)}</Label>}
          {warnings.length > 0 && <Label variant="attention">{tn('dsl.warnings', warnings.length)}</Label>}
          {issues.length === 0 && <Label variant="success">{t('dsl.valid')}</Label>}
        </Box>
      </Box>

      <Box sx={{ flex: 1, display: 'flex', minHeight: 0, overflow: 'hidden' }}>
        <Box
          ref={gutterRef}
          aria-hidden
          sx={{
            userSelect: 'none',
            textAlign: 'right',
            color: 'fg.subtle',
            fontFamily: 'mono',
            fontSize: '12px',
            lineHeight: `${LINE_HEIGHT}px`,
            px: 2,
            py: 2,
            pb: '24px',
            bg: 'canvas.subtle',
            borderRight: '1px solid',
            borderColor: 'border.muted',
            overflow: 'hidden',
          }}
        >
          {Array.from({ length: lineCount }, (_, i) => (
            <div key={i} style={errorLines.has(i + 1) ? { color: theme.colors.danger.fg, fontWeight: 600 } : undefined}>
              {i + 1}
            </div>
          ))}
        </Box>
        <Box
          as="textarea"
          ref={textareaRef}
          value={value}
          wrap="off"
          onChange={(e) => onChange(e.target.value)}
          onScroll={(e) => {
            if (gutterRef.current) gutterRef.current.scrollTop = e.target.scrollTop;
          }}
          spellCheck={false}
          aria-label={t('dsl.title')}
          sx={{
            flex: 1,
            minWidth: 0,
            border: 'none',
            outline: 'none',
            resize: 'none',
            whiteSpace: 'pre',
            fontFamily: 'mono',
            fontSize: '12px',
            lineHeight: `${LINE_HEIGHT}px`,
            px: 2,
            py: 2,
            bg: 'canvas.default',
            color: 'fg.default',
          }}
        />
      </Box>

      {issues.length > 0 && (
        <Box sx={{ borderTop: '1px solid', borderColor: 'border.default', maxHeight: 140, overflowY: 'auto', px: 3, py: 2 }}>
          {issues.map((issue, idx) => (
            <Box
              key={idx}
              as="button"
              onClick={() => jumpTo(issue.line)}
              disabled={!issue.line}
              sx={{
                display: 'block',
                width: '100%',
                textAlign: 'left',
                border: 'none',
                bg: 'transparent',
                p: 0,
                py: '1px',
                fontSize: 0,
                color: issue.severity === 'error' ? 'danger.fg' : 'attention.fg',
                cursor: issue.line ? 'pointer' : 'default',
              }}
            >
              {issue.line ? t('dsl.line', issue.line) : ''}
              {translateIssue(issue.message, locale)}
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
}
