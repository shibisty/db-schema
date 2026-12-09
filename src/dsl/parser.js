// Parser for the database schema DSL (a DBML-like language, see README.md).
//
// parseSchema(source) -> {
//   tables:  [{ name, note, fields: [Field], indexes: [Index], line }],
//   records: [{ table, columns, rows, rowLines, line }],
//   errors:  [{ severity: 'error', line, message }],
// }
//   Field = { name, type, pk, unique, notNull, autoincrement, note, ref, line }
//   ref   = { table, column } | null   — always "many-to-one": this field -> table.column
//   Index = { columns: string[], unique, name }
//
// The parser never throws: problems are collected in `errors` and the rest of
// the text is still parsed, so the UI can keep working while the user types.

export function splitTopLevel(str, sep = ',') {
  // Split on `sep`, ignoring separators inside 'quoted strings' and (parentheses).
  const parts = [];
  let current = '';
  let inQuotes = false;
  let depth = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "'" && str[i - 1] !== '\\') inQuotes = !inQuotes;
    if (!inQuotes) {
      if (ch === '(') depth++;
      if (ch === ')') depth--;
    }
    if (ch === sep && !inQuotes && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim() !== '') parts.push(current);
  return parts.map((s) => s.trim()).filter((s) => s.length > 0);
}

export function stripLineComment(line) {
  let inQuotes = false;
  for (let i = 0; i < line.length - 1; i++) {
    if (line[i] === "'" && line[i - 1] !== '\\') inQuotes = !inQuotes;
    if (!inQuotes && line[i] === '/' && line[i + 1] === '/') return line.slice(0, i);
  }
  return line;
}

export function unquote(value) {
  const m = String(value).trim().match(/^'([\s\S]*)'$/);
  return m ? m[1].replace(/\\'/g, "'") : String(value).trim();
}

export function parseValue(raw) {
  const v = raw.trim();
  if (/^'[\s\S]*'$/.test(v)) return unquote(v);
  if (/^null$/i.test(v)) return null;
  if (/^(true|false)$/i.test(v)) return v.toLowerCase() === 'true';
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  return v;
}

/* ------------------------------------------------------------- fields */

function parseFieldAttrs(attrsStr) {
  const attrs = { pk: false, unique: false, notNull: false, autoincrement: false, note: null };
  const refs = [];
  const errors = [];
  for (const raw of splitTopLevel(attrsStr || '')) {
    const token = raw.trim();
    const lower = token.toLowerCase();
    if (lower === 'pk' || lower === 'primary key') attrs.pk = true;
    else if (lower === 'unique') attrs.unique = true;
    else if (lower === 'not null') attrs.notNull = true;
    else if (lower === 'null') continue; // explicit "nullable" is the default
    else if (lower === 'increment' || lower === 'autoincrement') attrs.autoincrement = true;
    else if (lower.startsWith('note:')) attrs.note = unquote(token.slice(token.indexOf(':') + 1));
    else if (lower.startsWith('ref:')) {
      const body = token.slice(token.indexOf(':') + 1).trim();
      const m = body.match(/^([<>-])\s*(\w+)\.(\w+)$/);
      if (m) refs.push({ kind: m[1], table: m[2], column: m[3] });
      else errors.push(`Invalid ref "${body}", expected: ref: > table.column`);
    } else {
      errors.push(`Unknown attribute "${token}"`);
    }
  }
  if (refs.length > 1) errors.push('A field can have only one ref');
  return { attrs, ref: refs[0] || null, errors };
}

const FIELD_RE = /^(\w+)\s+(\w+(?:\s*\([^)]*\))?)\s*(?:\[(.*)\])?$/;

/** One field line: `name type [attributes]`. Returns { field, errors } or { error }. */
export function parseFieldLine(text) {
  const m = text.trim().match(FIELD_RE);
  if (!m) return { error: `Cannot parse field: "${text.trim()}" (expected: name type [attributes])` };
  const { attrs, ref, errors } = parseFieldAttrs(m[3]);
  return { field: { name: m[1], type: m[2].replace(/\s+/g, ''), ...attrs, ref: null, rawRef: ref }, errors };
}

/**
 * A block of field lines (the "Fields" setting of a table block on the canvas).
 * References are wires there, so `ref:` is reported instead of accepted.
 */
export function parseFieldLines(text) {
  const fields = [];
  const errors = [];
  String(text ?? '')
    .split('\n')
    .forEach((raw, idx) => {
      const line = stripLineComment(raw).trim();
      if (!line) return;
      const r = parseFieldLine(line);
      if (r.error) return void errors.push({ line: idx + 1, message: r.error });
      r.errors.forEach((message) => errors.push({ line: idx + 1, message }));
      if (r.field.rawRef) {
        errors.push({ line: idx + 1, message: `"${r.field.name}": references are wires between fields (or ref: in the DSL panel), remove "ref:" here` });
      }
      delete r.field.rawRef;
      fields.push(r.field);
    });
  return { fields, errors };
}

/* ------------------------------------------------------------ indexes */

const INDEX_RE = /^(\([^)]*\)|\w+)\s*(?:\[(.*)\])?$/;

/** One index line: `column` or `(a, b)`, optional `[unique, name: 'x']`. */
export function parseIndexLine(text) {
  const m = text.trim().match(INDEX_RE);
  if (!m) return { error: `Cannot parse index: "${text.trim()}" (expected: column  or  (a, b) [unique, name: 'x'])` };
  const columns = m[1].replace(/^\(|\)$/g, '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!columns.length) return { error: `Index without columns: "${text.trim()}"` };
  const index = { columns, unique: false, name: null };
  const errors = [];
  for (const raw of splitTopLevel(m[2] || '')) {
    const token = raw.trim();
    const lower = token.toLowerCase();
    if (lower === 'unique') index.unique = true;
    else if (lower.startsWith('name:')) index.name = unquote(token.slice(token.indexOf(':') + 1));
    else errors.push(`Unknown index attribute "${token}"`);
  }
  return { index, errors };
}

export function parseIndexLines(text) {
  const indexes = [];
  const errors = [];
  String(text ?? '')
    .split('\n')
    .forEach((raw, idx) => {
      const line = stripLineComment(raw).trim();
      if (!line) return;
      const r = parseIndexLine(line);
      if (r.error) return void errors.push({ line: idx + 1, message: r.error });
      r.errors.forEach((message) => errors.push({ line: idx + 1, message }));
      indexes.push(r.index);
    });
  return { indexes, errors };
}

/* ------------------------------------------------------------- schema */

// `ref: < t.c` on field F means "t.c references F"; it is stored on t.c as a
// many-to-one `>` so a field never holds more than one reference. `ref: -`
// (one-to-one) is not supported.
function resolveRefs(tables, err) {
  const byName = new Map();
  for (const t of tables) if (!byName.has(t.name)) byName.set(t.name, t);
  const reversed = [];
  for (const t of tables) {
    for (const f of t.fields) {
      const r = f.rawRef;
      delete f.rawRef;
      if (!r) continue;
      if (r.kind === '-') err(f.line, `Reference direction "-" is not supported, use ">" (many-to-one) or "<"`);
      else if (r.kind === '>') f.ref = { table: r.table, column: r.column };
      else reversed.push({ table: t, field: f, ref: r });
    }
  }
  for (const { table, field, ref } of reversed) {
    const target = byName.get(ref.table)?.fields.find((x) => x.name === ref.column);
    if (!target) err(field.line, `Unknown reference target ${ref.table}.${ref.column}`);
    else if (target.ref) err(field.line, `${ref.table}.${ref.column} already has a reference`);
    else target.ref = { table: table.name, column: field.name };
  }
}

export function parseSchema(source) {
  const tables = [];
  const records = [];
  const errors = [];
  const err = (line, message) => errors.push({ severity: 'error', line, message });
  const lines = String(source).split('\n').map(stripLineComment);

  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    const lineNo = i + 1;
    if (line === '') {
      i++;
      continue;
    }

    const tableMatch = line.match(/^Table\s+(\w+)\s*(\{)?\s*$/i);
    if (tableMatch) {
      const table = { name: tableMatch[1], note: null, fields: [], indexes: [], line: lineNo };
      if (!tableMatch[2]) err(lineNo, `Expected "{" after Table ${table.name}`);
      i++;
      let closed = false;
      while (i < lines.length) {
        const body = lines[i].trim();
        if (body === '}') {
          closed = true;
          break;
        }
        if (body !== '') {
          const noteMatch = body.match(/^Note:\s*(.+)$/i);
          if (noteMatch) {
            table.note = unquote(noteMatch[1]);
          } else if (/^indexes\s*\{\s*$/i.test(body)) {
            i++;
            while (i < lines.length && lines[i].trim() !== '}') {
              const text = lines[i].trim();
              if (text !== '') {
                const r = parseIndexLine(text);
                if (r.error) err(i + 1, r.error);
                else {
                  table.indexes.push(r.index);
                  r.errors.forEach((m) => err(i + 1, m));
                }
              }
              i++;
            }
          } else {
            const r = parseFieldLine(body);
            if (r.error) err(i + 1, r.error);
            else {
              r.field.line = i + 1;
              r.errors.forEach((m) => err(i + 1, m));
              table.fields.push(r.field);
            }
          }
        }
        i++;
      }
      if (!closed) err(lineNo, `Table ${table.name} is not closed (missing "}")`);
      tables.push(table);
      i++;
      continue;
    }

    const recordsMatch = line.match(/^Records\s+(\w+)\s*\(([^)]*)\)\s*(\{)?\s*$/i);
    if (recordsMatch) {
      const block = { table: recordsMatch[1], columns: splitTopLevel(recordsMatch[2]), rows: [], rowLines: [], line: lineNo };
      if (!recordsMatch[3]) err(lineNo, `Expected "{" after Records ${block.table}(...)`);
      i++;
      let closed = false;
      while (i < lines.length) {
        const text = lines[i].trim();
        if (text === '}') {
          closed = true;
          break;
        }
        if (text !== '') {
          block.rows.push(splitTopLevel(text).map(parseValue));
          block.rowLines.push(i + 1);
        }
        i++;
      }
      if (!closed) err(lineNo, `Records ${block.table} is not closed (missing "}")`);
      records.push(block);
      i++;
      continue;
    }

    err(lineNo, `Unrecognized statement: "${line}"`);
    i++;
  }

  resolveRefs(tables, err);
  return { tables, records, errors };
}
