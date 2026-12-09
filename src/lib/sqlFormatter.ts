// Copied from ../formatter/src/lib/sqlFormatter.ts. Only change: IndentStyle is declared here
// instead of being imported from xmlFormatter.
import { format as formatSqlLib } from 'sql-formatter'
export type IndentStyle = '2' | '4' | 'tab'

export interface FormatOptions {
  indent: IndentStyle
  emptyLines: boolean
}

export interface FormatResult {
  ok: true
  output: string
}

export interface FormatError {
  ok: false
  message: string
}

export const formatSql = (input: string, { indent }: FormatOptions): FormatResult | FormatError => {
  const trimmed = input.trim()
  if (trimmed === '') return { ok: true, output: '' }

  try {
    const output = formatSqlLib(trimmed, {
      language: 'sql',
      tabWidth: indent === '4' ? 4 : 2,
      useTabs: indent === 'tab',
      keywordCase: 'upper',
      linesBetweenQueries: 2,
    })
    return { ok: true, output: output.replace(/\n+$/, '') }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to format SQL.'
    return { ok: false, message }
  }
}
