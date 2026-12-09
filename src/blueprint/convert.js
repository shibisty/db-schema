// Conversion between the schema object (what the DSL text describes) and a
// blueprintsjs Blueprint (what the graph editor shows and edits).
//
//   schema.tables[i]        <->  node  { type: 'db.table', props: { name, note, fields, indexes } }
//   field.ref {table, col}  <->  link  { type: 'db.ref', from: [parentNode, col], to: [childNode, field] }
//
// The node, its pins and the translations live in the monorepo package @blueprintsjs/db.
//
// The DSL text stays the source of truth. The canvas never writes text itself:
// the App turns an edited blueprint back into a schema and serializes it.

import { createBlueprint, defaultProps } from '@blueprintsjs/core';
import { DB, REF_LINK, TABLE_NODE, createDbRegistry, tableNode } from '@blueprintsjs/db';
import { parseFieldLines, parseIndexLines } from '../dsl/parser.js';
import { fieldsToText, indexesToText } from '../dsl/serializer.js';
import { validateSchema } from '../dsl/validate.js';

const registry = createDbRegistry();

const NODE_WIDTH = 240;

/** Table name that is valid in the DSL (`\w+`); anything else becomes `_`. */
export function sanitizeName(name) {
  return String(name ?? '').trim().replace(/\W+/g, '_');
}

export function propsOf(node) {
  return { ...defaultProps(tableNode), ...(node.props || {}) };
}

function estimateHeight(table) {
  return 48 + table.fields.length * 20 + (table.note ? 20 : 0);
}

/* -------------------------------------------------------- schema -> bp */

/**
 * layout = { positions: { [tableName]: [x, y] }, comments: [], view: { pan, zoom } | null }
 * Returns { blueprint, autoLayout }: `autoLayout` is true when no table has a saved
 * position, so the editor should lay the graph out itself on mount.
 */
export function schemaToBlueprint(schema, layout = {}) {
  const positions = layout.positions || {};
  const used = new Set();
  const nodeIds = schema.tables.map((t) => {
    let id = `t_${t.name}`;
    for (let k = 2; used.has(id); k++) id = `t_${t.name}_${k}`;
    used.add(id);
    return id;
  });
  const idByName = new Map();
  schema.tables.forEach((t, i) => {
    if (!idByName.has(t.name)) idByName.set(t.name, nodeIds[i]);
  });

  const known = schema.tables.filter((t) => positions[t.name]);
  const autoLayout = known.length === 0 && schema.tables.length > 0;

  // New tables (no saved position) go in a column to the right of everything else.
  let nextX = 0;
  let nextY = 0;
  if (known.length) {
    nextX = Math.max(...known.map((t) => positions[t.name][0])) + NODE_WIDTH + 100;
    nextY = Math.min(...known.map((t) => positions[t.name][1]));
  }

  const nodes = schema.tables.map((table, i) => {
    let pos = positions[table.name];
    if (!pos) {
      pos = [nextX, nextY];
      nextY += estimateHeight(table) + 40;
    }
    return {
      id: nodeIds[i],
      type: TABLE_NODE,
      pos: [pos[0], pos[1]],
      title: table.name,
      lines: table.note ? [table.note] : [],
      props: { name: table.name, note: table.note || '', fields: fieldsToText(table.fields), indexes: indexesToText(table.indexes) },
    };
  });

  const links = [];
  schema.tables.forEach((table, i) => {
    for (const field of table.fields) {
      if (!field.ref) continue;
      const parent = schema.tables.find((t) => t.name === field.ref.table);
      const parentId = idByName.get(field.ref.table);
      if (!parent || !parentId || !parent.fields.some((f) => f.name === field.ref.column)) continue;
      links.push({ from: [parentId, field.ref.column], to: [nodeIds[i], field.name], type: REF_LINK });
    }
  });

  const blueprint = createBlueprint(
    {
      name: 'Database schema',
      type: DB,
      nodes,
      links,
      comments: layout.comments || [],
      ...(layout.view ? { editor: layout.view } : {}),
    },
    registry,
  );
  return { blueprint, autoLayout };
}

/* -------------------------------------------------------- bp -> schema */

/**
 * `prevSchema` supplies what blocks do not carry (Records); `prevBp` (the blueprint as it was
 * before this edit) lets a table rename carry its Records along.
 */
export function blueprintToSchema(bp, prevSchema = null, prevBp = null) {
  const byNode = new Map();
  const tables = [];
  for (const node of bp.nodes) {
    if (node.type !== TABLE_NODE) continue;
    const p = propsOf(node);
    const table = {
      name: sanitizeName(p.name) || 'table',
      note: String(p.note ?? '').trim() || null,
      fields: parseFieldLines(p.fields).fields,
      indexes: parseIndexLines(p.indexes).indexes,
    };
    tables.push(table);
    byNode.set(node.id, table);
  }

  for (const link of bp.links) {
    const parent = byNode.get(link.from[0]);
    const child = byNode.get(link.to[0]);
    const field = child?.fields.find((f) => f.name === link.to[1]);
    if (parent && field) field.ref = { table: parent.name, column: link.from[1] };
  }

  const renames = new Map();
  for (const node of prevBp?.nodes || []) {
    if (node.type !== TABLE_NODE) continue;
    const now = byNode.get(node.id);
    const before = sanitizeName(propsOf(node).name);
    if (now && before && before !== now.name) renames.set(before, now.name);
  }
  const records = (prevSchema?.records || [])
    .map((r) => ({ ...r, table: renames.get(r.table) ?? r.table }))
    .filter((r) => tables.some((t) => t.name === r.table));

  return { tables, records, errors: [] };
}

/* ----------------------------------------------------------- helpers */

/**
 * Identity of everything the canvas shows and edits (tables, fields, indexes, references),
 * independent of text formatting and of Records. Two schemas with the same fingerprint need
 * no re-render and no text rewrite.
 */
export function schemaFingerprint(schema) {
  return JSON.stringify(
    schema.tables.map((t) => [
      t.name,
      t.note || '',
      t.fields.map((f) => [f.name, f.type, !!f.pk, !!f.unique, !!f.notNull, !!f.autoincrement, f.note || '', f.ref ? `${f.ref.table}.${f.ref.column}` : '']),
      (t.indexes || []).map((i) => [i.columns.join(','), !!i.unique, i.name || '']),
    ]),
  );
}

/** Positions (by table name), comment boxes and viewport of a blueprint. */
export function layoutOf(bp) {
  const positions = {};
  for (const node of bp.nodes) {
    if (node.type !== TABLE_NODE) continue;
    const name = sanitizeName(propsOf(node).name);
    if (name && !positions[name]) positions[name] = [node.pos[0], node.pos[1]];
  }
  return { positions, comments: bp.comments || [], view: bp.editor || null };
}

/**
 * Keeps each block's header (table name) and sub-line (note) in step with its settings.
 * The editor does not edit `title`/`lines` itself, so this runs after every change.
 * Returns true when something changed (the editor then needs `refresh()`).
 */
export function decorateNodes(bp) {
  let changed = false;
  for (const node of bp.nodes) {
    if (node.type !== TABLE_NODE) continue;
    const p = propsOf(node);
    const title = String(p.name ?? '').trim() || '?';
    const note = String(p.note ?? '').trim();
    const lines = note ? [note] : [];
    if (node.title !== title) {
      node.title = title;
      changed = true;
    }
    if (!Array.isArray(node.lines) || node.lines.length !== lines.length || node.lines[0] !== lines[0]) {
      node.lines = lines;
      changed = true;
    }
  }
  return changed;
}

/** Problems of the graph, in the editor's diagnostic format (shown in its Problems panel). */
export function canvasProblems(bp, prevSchema = null) {
  const out = [];
  const nodeByTable = new Map();
  for (const node of bp.nodes) {
    if (node.type !== TABLE_NODE) continue;
    const p = propsOf(node);
    const name = sanitizeName(p.name) || 'table';
    if (!nodeByTable.has(name)) nodeByTable.set(name, node);
    for (const e of parseFieldLines(p.fields).errors) {
      out.push({ severity: 'error', code: 'bad-field', message: `${name}, fields, line ${e.line}: ${e.message}`, nodeId: node.id });
    }
    for (const e of parseIndexLines(p.indexes).errors) {
      out.push({ severity: 'error', code: 'bad-index', message: `${name}, indexes, line ${e.line}: ${e.message}`, nodeId: node.id });
    }
  }
  const schema = blueprintToSchema(bp, prevSchema);
  for (const issue of validateSchema({ ...schema, records: [] })) {
    out.push({ severity: issue.severity, code: 'schema', message: issue.message, nodeId: nodeByTable.get(issue.table)?.id });
  }
  return out;
}
