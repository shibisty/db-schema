// Semantic checks on a parsed schema (the parser only checks syntax).
//
// validateSchema(schema) -> [{ severity: 'error' | 'warning', message, line?, table? }]

export function validateSchema(schema) {
  const issues = [];
  const add = (severity, message, extra = {}) => issues.push({ severity, message, ...extra });

  const tables = new Map();
  for (const t of schema.tables) {
    if (tables.has(t.name)) add('error', `Duplicate table "${t.name}"`, { line: t.line, table: t.name });
    else tables.set(t.name, t);
  }

  for (const t of schema.tables) {
    const seen = new Set();
    for (const f of t.fields) {
      if (seen.has(f.name)) add('error', `Duplicate field "${t.name}.${f.name}"`, { line: f.line, table: t.name });
      seen.add(f.name);
    }
    if (t.fields.length === 0) add('warning', `Table "${t.name}" has no fields`, { line: t.line, table: t.name });
    else if (!t.fields.some((f) => f.pk)) add('warning', `Table "${t.name}" has no primary key`, { line: t.line, table: t.name });

    for (const f of t.fields) {
      if (!f.ref) continue;
      const target = tables.get(f.ref.table);
      if (!target) add('error', `${t.name}.${f.name} references unknown table "${f.ref.table}"`, { line: f.line, table: t.name });
      else if (!target.fields.some((x) => x.name === f.ref.column)) {
        add('error', `${t.name}.${f.name} references unknown field ${f.ref.table}.${f.ref.column}`, { line: f.line, table: t.name });
      }
    }
    for (const index of t.indexes || []) {
      for (const col of index.columns) {
        if (!t.fields.some((f) => f.name === col)) add('error', `Index on unknown field "${t.name}.${col}"`, { line: t.line, table: t.name });
      }
    }
  }

  for (const block of schema.records || []) {
    const table = tables.get(block.table);
    if (!table) {
      add('error', `Records for unknown table "${block.table}"`, { line: block.line });
      continue;
    }
    for (const col of block.columns) {
      if (!table.fields.some((f) => f.name === col)) add('error', `Records for ${block.table}: unknown field "${col}"`, { line: block.line, table: block.table });
    }
    block.rows.forEach((row, i) => {
      if (row.length !== block.columns.length) {
        add('error', `Records for ${block.table}: ${row.length} values, ${block.columns.length} columns`, { line: block.rowLines?.[i] ?? block.line, table: block.table });
      }
    });
  }

  return issues;
}
