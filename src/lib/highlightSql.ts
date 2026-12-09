// Copied from ../formatter/src/lib/highlightSql.ts. Only change: ColorMode is declared here
// instead of being imported from the formatter's theme context.
export type ColorMode = 'day' | 'night'
import type { HighlightToken } from './highlightTypes'

type Palette = {
  keyword: string
  string: string
  number: string
  comment: string
  punctuation: string
  text: string
}

const LIGHT: Palette = {
  keyword: '#CF222E',
  string: '#116329',
  number: '#953800',
  comment: '#6E7781',
  punctuation: '#57606A',
  text: '#1F2328',
}

const DARK: Palette = {
  keyword: '#FF7B72',
  string: '#7EE787',
  number: '#FFA657',
  comment: '#8B949E',
  punctuation: '#8B949E',
  text: '#C9D1D9',
}

const paletteFor = (mode: ColorMode): Palette => (mode === 'night' ? DARK : LIGHT)
const tok = (text: string, color: string, italic = false): HighlightToken => ({ text, color, italic })

const KEYWORDS = new Set(
  `SELECT FROM WHERE AND OR NOT NULL IS IN LIKE BETWEEN JOIN INNER OUTER LEFT RIGHT FULL ON AS
   GROUP BY ORDER HAVING LIMIT OFFSET INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE ALTER
   DROP INDEX VIEW DISTINCT UNION ALL CASE WHEN THEN ELSE END EXISTS DEFAULT PRIMARY KEY FOREIGN
   REFERENCES CONSTRAINT CASCADE ASC DESC WITH RECURSIVE COUNT SUM AVG MIN MAX`
    .split(/\s+/)
    .filter(Boolean),
)

const TOKEN_RE = /--[^\n]*|\/\*[\s\S]*?\*\/|'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b/g

/**
 * Tokenizes already-formatted SQL into highlight tokens. Pattern-based
 * (keyword list + literals), not a real SQL parser — safe because it
 * only ever runs on output sql-formatter generated.
 */
export const highlightSql = (source: string, mode: ColorMode = 'day'): HighlightToken[] => {
  const colors = paletteFor(mode)
  const tokens: HighlightToken[] = []
  let cursor = 0
  let m: RegExpExecArray | null

  TOKEN_RE.lastIndex = 0
  while ((m = TOKEN_RE.exec(source))) {
    if (m.index > cursor) tokens.push(tok(source.slice(cursor, m.index), colors.text))
    const matched = m[0]
    if (matched.startsWith('--') || matched.startsWith('/*')) {
      tokens.push(tok(matched, colors.comment, true))
    } else if (matched.startsWith("'") || matched.startsWith('"')) {
      tokens.push(tok(matched, colors.string))
    } else if (/^\d/.test(matched)) {
      tokens.push(tok(matched, colors.number))
    } else if (KEYWORDS.has(matched.toUpperCase())) {
      tokens.push(tok(matched, colors.keyword))
    } else {
      tokens.push(tok(matched, colors.text))
    }
    cursor = m.index + matched.length
  }
  if (cursor < source.length) tokens.push(tok(source.slice(cursor), colors.text))

  return tokens
}
