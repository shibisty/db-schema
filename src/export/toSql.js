// Schema -> SQL (MySQL flavour: backtick identifiers, AUTO_INCREMENT, column COMMENT).
// Returns raw SQL; pretty-printing is done by the shared formatter (see ExportPanel).
//
// Order: CREATE TABLE ... -> CREATE INDEX ... -> ALTER TABLE ... FOREIGN KEY ... -> INSERT ...
// Foreign keys are added after all tables exist, so declaration order does not matter.

import { sqlType } from '../dsl/types.js';
import { sortTablesByRefs } from './order.js';

const q = (name) => `\`${name}\``;
const str = (v) => `'${String(v).replace(/'/g, "''")}'`;

function literal(value) {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'boolean') return value ? '1' : '0';
  return str(value);
}

function columnLine(field, pkCount) {
  const parts = [q(field.name), sqlType(field.type)];
  if (field.pk || field.notNull) parts.push('NOT NULL');
  if (field.autoincrement) parts.push('AUTO_INCREMENT');
  if (field.unique && !(field.pk && pkCount === 1)) parts.push('UNIQUE');
  if (field.note) parts.push(`COMMENT ${str(field.note)}`);
  return `  ${parts.join(' ')}`;
}

function createTable(table) {
  const pk = table.fields.filter((f) => f.pk);
  const lines = table.fields.map((f) => columnLine(f, pk.length));
  if (pk.length) lines.push(`  PRIMARY KEY (${pk.map((f) => q(f.name)).join(', ')})`);
  const comment = table.note ? `-- ${table.note.replace(/\s*\n\s*/g, ' ')}\n` : '';
  return `${comment}CREATE TABLE ${q(table.name)} (\n${lines.join(',\n')}\n);`;
}

export function indexName(table, index) {
  return index.name || `${index.unique ? 'uniq' : 'idx'}_${table.name}_${index.columns.join('_')}`;
}

function createIndexes(table) {
  return (table.indexes || []).map(
    (index) => `CREATE ${index.unique ? 'UNIQUE ' : ''}INDEX ${q(indexName(table, index))} ON ${q(table.name)} (${index.columns.map(q).join(', ')});`,
  );
}

function foreignKeys(table) {
  return table.fields
    .filter((f) => f.ref)
    .map(
      (f) =>
        `ALTER TABLE ${q(table.name)}\n` +
        `  ADD CONSTRAINT ${q(`fk_${table.name}_${f.name}`)}\n` +
        `  FOREIGN KEY (${q(f.name)}) REFERENCES ${q(f.ref.table)}(${q(f.ref.column)});`,
    );
}

function inserts(block) {
  if (!block.rows.length) return [];
  const cols = block.columns.map(q).join(', ');
  const rows = block.rows.map((row) => `(${row.map(literal).join(', ')})`);
  return [`INSERT INTO ${q(block.table)} (${cols}) VALUES\n  ${rows.join(',\n  ')};`];
}

export function schemaToSql(schema) {
  const sections = [];
  sections.push(schema.tables.map(createTable).join('\n\n'));

  const indexes = schema.tables.flatMap(createIndexes);
  if (indexes.length) sections.push(indexes.join('\n\n'));

  const fks = schema.tables.flatMap(foreignKeys);
  if (fks.length) sections.push(fks.join('\n\n'));

  // Parents first, so rows can be inserted with the foreign keys already in place.
  const rank = new Map(sortTablesByRefs(schema.tables).map((t, i) => [t.name, i]));
  const blocks = [...(schema.records || [])].sort((a, b) => (rank.get(a.table) ?? 1e9) - (rank.get(b.table) ?? 1e9));
  const rows = blocks.flatMap(inserts);
  if (rows.length) sections.push(rows.join('\n\n'));

  return sections.filter(Boolean).join('\n\n') + '\n';
}
