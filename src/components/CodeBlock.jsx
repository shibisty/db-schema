import React, { useState } from 'react';
import { Box, IconButton, Tooltip } from '@primer/react';
import { CopyIcon, DownloadIcon, CheckIcon } from '@primer/octicons-react';
import { useLanguage } from '../i18n/LanguageContext.jsx';

function download(filename, content) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Read-only code view with copy / download. `tokens` (from a highlighter) is optional. */
export default function CodeBlock({ code, filename, tokens }) {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard not available (insecure context): nothing to do */
    }
  };

  return (
    <Box sx={{ position: 'relative', height: '100%' }}>
      <Box sx={{ position: 'absolute', top: 1, right: 3, display: 'flex', gap: 1, zIndex: 1 }}>
        <Tooltip aria-label={copied ? t('code.copied') : t('code.copy')}>
          <IconButton icon={copied ? CheckIcon : CopyIcon} size="small" aria-label={t('code.copyAria')} onClick={handleCopy} />
        </Tooltip>
        <Tooltip aria-label={t('code.download', filename)}>
          <IconButton icon={DownloadIcon} size="small" aria-label={t('code.downloadAria')} onClick={() => download(filename, code)} />
        </Tooltip>
      </Box>
      <Box
        as="pre"
        sx={{ m: 0, height: '100%', overflow: 'auto', fontFamily: 'mono', fontSize: '12px', lineHeight: '18px', p: 2, bg: 'canvas.subtle', color: 'fg.default' }}
      >
        <code>
          {tokens
            ? tokens.map((t, i) => (
                <span key={i} style={{ color: t.color, fontStyle: t.italic ? 'italic' : undefined }}>
                  {t.text}
                </span>
              ))
            : code}
        </code>
      </Box>
    </Box>
  );
}
