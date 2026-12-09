// Schema -> Laravel migrations (anonymous-class style, Laravel 9+).
//
// One file per table, ordered so a referenced table is created first. Mapping:
//   id int [pk, increment]        -> $table->id()
//   field with ref to an id()     -> $table->foreignId('x')->constrained('table')
//   field with ref to anything    -> a column of its own type + $table->foreign('x')->references('c')->on('t')
//   not `not null`, not pk        -> ->nullable()        (same meaning as in the SQL export)
//   unique / note                 -> ->unique() / ->comment('...')
//   indexes { ... }               -> $table->index([...]) / $table->unique([...])
// A reference to a table that can only be created later (a cycle) is moved to a final
// "add foreign keys" migration.

import { isIntegerType, laravelColumn } from '../dsl/types.js';
import { sortTablesByRefs } from './order.js';

const IND = '            ';

const php = (v) => `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const list = (names) => `[${names.map(php).join(', ')}]`;

const isIdColumn = (table, field) =>
  field.pk && field.autoincrement && isIntegerType(field.type) && table.fields.filter((f) => f.pk).length === 1;

function modifiers(field, { idLike = false } = {}) {
  let m = '';
  if (field.pk && !field.autoincrement && !idLike) m += '->primary()';
  if (!field.pk && !field.notNull) m += '->nullable()';
  if (field.unique && !field.pk) m += '->unique()';
  if (field.autoincrement && !idLike) m += '->autoIncrement()';
  if (field.note) m += `->comment(${php(field.note)})`;
  return m;
}

function plainColumn(field) {
  const col = laravelColumn(field.type);
  if (col.custom) return `$table->addColumn(${php(col.custom)}, ${php(field.name)})`;
  const args = [php(field.name), ...col.args].join(', ');
  return `$table->${col.method}(${args})`;
}

function findTarget(schema, ref) {
  const table = schema.tables.find((t) => t.name === ref.table);
  const field = table?.fields.find((f) => f.name === ref.column);
  return table && field ? { table, field } : null;
}

// -> { lines: string[], foreign: { column, table, to } | null, deferred: boolean }
function describeColumn(schema, table, field, order) {
  if (isIdColumn(table, field)) {
    const base = field.name === 'id' ? '$table->id()' : `$table->id(${php(field.name)})`;
    const extra = field.note ? `->comment(${php(field.note)})` : '';
    return { lines: [`${base}${extra};`], foreign: null, deferred: false };
  }

  const target = field.ref ? findTarget(schema, field.ref) : null;
  if (!target) return { lines: [`${plainColumn(field)}${modifiers(field)};`], foreign: null, deferred: false };

  const deferred = order.indexOf(target.table) > order.indexOf(table);
  const foreign = { column: field.name, table: field.ref.table, to: field.ref.column };
  if (isIdColumn(target.table, target.field)) {
    const args = [php(foreign.table), foreign.to === 'id' ? null : php(foreign.to)].filter(Boolean).join(', ');
    const constrained = deferred ? '' : `->constrained(${args})`;
    return {
      lines: [`$table->foreignId(${php(field.name)})${modifiers(field, { idLike: true })}${constrained};`],
      foreign: deferred ? foreign : null,
      deferred,
    };
  }
  return { lines: [`${plainColumn(field)}${modifiers(field)};`], foreign, deferred };
}

const foreignLine = (f) => `$table->foreign(${php(f.column)})->references(${php(f.to)})->on(${php(f.table)});`;

function createdTable(schema, table, order) {
  const lines = [];
  const foreigns = [];
  const deferred = [];
  for (const field of table.fields) {
    const d = describeColumn(schema, table, field, order);
    lines.push(...d.lines);
    if (d.foreign) (d.deferred ? deferred : foreigns).push(d.foreign);
  }
  const pk = table.fields.filter((f) => f.pk);
  if (pk.length > 1) lines.push(`$table->primary(${list(pk.map((f) => f.name))});`);
  for (const index of table.indexes || []) {
    const name = index.name ? `, ${php(index.name)}` : '';
    lines.push(`$table->${index.unique ? 'unique' : 'index'}(${list(index.columns)}${name});`);
  }
  for (const f of foreigns) lines.push(foreignLine(f));
  return { lines, deferred };
}

function wrap(up, down) {
  return `<?php

use Illuminate\\Database\\Migrations\\Migration;
use Illuminate\\Database\\Schema\\Blueprint;
use Illuminate\\Support\\Facades\\Schema;

return new class extends Migration
{
    public function up(): void
    {
${up}
    }

    public function down(): void
    {
${down}
    }
};
`;
}

function stampFor(base, index) {
  const d = new Date(base.getTime() + index * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}_${p(d.getUTCMonth() + 1)}_${p(d.getUTCDate())}_${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`;
}

/** -> [{ filename, label, kind?, content }] in the order they must run (`kind: 'foreignKeys'` marks the last file). */
export function schemaToLaravelMigrations(schema, { now = new Date() } = {}) {
  const order = sortTablesByRefs(schema.tables);
  const base = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const files = [];
  const deferredByTable = [];

  order.forEach((table) => {
    const { lines, deferred } = createdTable(schema, table, order);
    const body = lines.map((l) => `${IND}${l}`).join('\n');
    const up = `        Schema::create(${php(table.name)}, function (Blueprint $table) {\n${body}\n        });`;
    const down = `        Schema::dropIfExists(${php(table.name)});`;
    files.push({ label: table.name, content: wrap(up, down), name: `create_${table.name}_table` });
    if (deferred.length) deferredByTable.push({ table, deferred });
  });

  if (deferredByTable.length) {
    const block = (t, items, line) =>
      `        Schema::table(${php(t.name)}, function (Blueprint $table) {\n${items.map((x) => `${IND}${line(x)}`).join('\n')}\n        });`;
    const up = deferredByTable.map(({ table, deferred }) => block(table, deferred, foreignLine)).join('\n\n');
    const down = deferredByTable
      .map(({ table, deferred }) => block(table, deferred, (f) => `$table->dropForeign(${list([f.column])});`))
      .join('\n\n');
    files.push({ label: 'foreign keys', kind: 'foreignKeys', content: wrap(up, down), name: 'add_foreign_keys_to_tables' });
  }

  return files.map((f, i) => ({ filename: `${stampFor(base, i)}_${f.name}.php`, label: f.label, ...(f.kind ? { kind: f.kind } : {}), content: f.content }));
}
