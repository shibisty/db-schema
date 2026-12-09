// Converts a schema object back into DSL text. Used when the schema is edited
// on the canvas, so the text panel stays in sync.
//
// Not preserved: `//` comments and the original formatting — the text is
// written in canonical form. `records` blocks are passed through unchanged.

function quote(str) {
  return `'${String(str).replace(/'/g, "\\'")}'`;
}

function fieldAttrs(field, { withRef }) {
  const attrs = [];
  if (field.pk) attrs.push('pk');
  if (field.unique) attrs.push('unique');
  if (field.notNull) attrs.push('not null');
  if (field.autoincrement) attrs.push('increment');
  if (withRef && field.ref) attrs.push(`ref: > ${field.ref.table}.${field.ref.column}`);
  if (field.note) attrs.push(`note: ${quote(field.note)}`);
  return attrs.length ? ` [${attrs.join(', ')}]` : '';
}

/** One field line. `withRef: false` omits the reference (the canvas draws it as a wire). */
export function serializeField(field, { withRef = true } = {}) {
  return `${field.name} ${field.type}${fieldAttrs(field, { withRef })}`;
}

export function serializeIndex(index) {
  const cols = index.columns.length > 1 ? `(${index.columns.join(', ')})` : index.columns[0];
  const attrs = [];
  if (index.unique) attrs.push('unique');
  if (index.name) attrs.push(`name: ${quote(index.name)}`);
  return `${cols}${attrs.length ? ` [${attrs.join(', ')}]` : ''}`;
}

/** Field lines without references, one per line: the "Fields" setting of a table block. */
export function fieldsToText(fields) {
  return fields.map((f) => serializeField(f, { withRef: false })).join('\n');
}

export function indexesToText(indexes) {
  return (indexes || []).map(serializeIndex).join('\n');
}

function serializeValue(v) {
  if (typeof v === 'string') return quote(v);
  if (v === null || v === undefined) return 'null';
  return String(v);
}

export function serializeSchema(schema) {
  const parts = [];

  for (const table of schema.tables) {
    const lines = [`Table ${table.name} {`];
    for (const field of table.fields) lines.push(`  ${serializeField(field)}`);
    if (table.indexes?.length) {
      lines.push('  indexes {');
      for (const index of table.indexes) lines.push(`    ${serializeIndex(index)}`);
      lines.push('  }');
    }
    if (table.note) lines.push(`  Note: ${quote(table.note)}`);
    lines.push('}');
    parts.push(lines.join('\n'));
  }

  for (const block of schema.records || []) {
    const lines = [`Records ${block.table} (${block.columns.join(', ')}) {`];
    for (const row of block.rows) lines.push(`  ${row.map(serializeValue).join(', ')}`);
    lines.push('}');
    parts.push(lines.join('\n'));
  }

  return parts.length ? parts.join('\n\n') + '\n' : '';
}
