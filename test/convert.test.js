import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSchema } from '../src/dsl/parser.js';
import { SAMPLE_SCHEMA } from '../src/dsl/sampleSchema.js';
import { serializeSchema } from '../src/dsl/serializer.js';
import { schemaToBlueprint, blueprintToSchema, schemaFingerprint, layoutOf, decorateNodes, canvasProblems, sanitizeName } from '../src/blueprint/convert.js';

const sample = parseSchema(SAMPLE_SCHEMA);
const clone = (x) => JSON.parse(JSON.stringify(x));
const node = (bp, id) => bp.nodes.find((n) => n.id === id);

test('tables become blocks; a reference becomes a wire from the referenced field to the referencing one', () => {
  const { blueprint: bp, autoLayout } = schemaToBlueprint(sample);
  assert.equal(autoLayout, true);
  assert.deepEqual(bp.nodes.map((n) => n.id), ['t_users', 't_categories', 't_products', 't_orders', 't_order_items']);
  const products = node(bp, 't_products');
  assert.equal(products.type, 'db.table');
  assert.equal(products.title, 'products');
  assert.deepEqual(products.lines, ['Catalog items for sale']);
  assert.deepEqual(products.props, {
    name: 'products',
    note: 'Catalog items for sale',
    fields: "id int [pk]\nname varchar\nprice decimal [note: 'unit price in USD']\ncategory_id int",
    indexes: '',
  });
  assert.deepEqual(bp.links, [
    { from: ['t_categories', 'id'], to: ['t_products', 'category_id'], type: 'db.ref' },
    { from: ['t_users', 'id'], to: ['t_orders', 'user_id'], type: 'db.ref' },
    { from: ['t_orders', 'id'], to: ['t_order_items', 'order_id'], type: 'db.ref' },
    { from: ['t_products', 'id'], to: ['t_order_items', 'product_id'], type: 'db.ref' },
  ]);
});

test('blueprint -> schema gives the schema back, with its Records', () => {
  const { blueprint } = schemaToBlueprint(sample);
  const back = blueprintToSchema(blueprint, sample);
  assert.equal(schemaFingerprint(back), schemaFingerprint(sample));
  assert.deepEqual(back.records, sample.records);
  assert.deepEqual(parseSchema(serializeSchema(back)).errors, []);
});

test('the fingerprint ignores Records, formatting and line numbers', () => {
  const noRecords = parseSchema(SAMPLE_SCHEMA.slice(0, SAMPLE_SCHEMA.indexOf('Records')));
  assert.equal(schemaFingerprint(noRecords), schemaFingerprint(sample));
  const spaced = parseSchema(SAMPLE_SCHEMA.replace(/\n  /g, '\n\n      '));
  assert.equal(schemaFingerprint(spaced), schemaFingerprint(sample));
  const other = parseSchema(SAMPLE_SCHEMA.replace('quantity int', 'quantity bigint'));
  assert.notEqual(schemaFingerprint(other), schemaFingerprint(sample));
});

test('a table with no saved position goes to the right of the known ones', () => {
  const layout = { positions: { users: [40, 80], orders: [400, 20] }, comments: [{ id: 'c1', text: 'hi', pos: [0, 0], size: [10, 10] }], view: null };
  const { blueprint, autoLayout } = schemaToBlueprint(sample, layout);
  assert.equal(autoLayout, false);
  assert.deepEqual(node(blueprint, 't_users').pos, [40, 80]);
  assert.deepEqual(node(blueprint, 't_orders').pos, [400, 20]);
  const fresh = ['t_categories', 't_products', 't_order_items'].map((id) => node(blueprint, id).pos);
  assert.ok(fresh.every(([x]) => x === 400 + 240 + 100), JSON.stringify(fresh));
  assert.equal(new Set(fresh.map(([, y]) => y)).size, 3);
  assert.equal(blueprint.comments.length, 1);
  assert.deepEqual(layoutOf(blueprint).positions.users, [40, 80]);
});

test('renaming a table keeps wires and carries its Records along', () => {
  const { blueprint } = schemaToBlueprint(sample);
  const before = clone(blueprint);
  node(blueprint, 't_users').props.name = 'customers';
  const next = blueprintToSchema(blueprint, sample, before);
  assert.deepEqual(next.tables.map((t) => t.name), ['customers', 'categories', 'products', 'orders', 'order_items']);
  assert.deepEqual(next.tables.find((t) => t.name === 'orders').fields.find((f) => f.name === 'user_id').ref, { table: 'customers', column: 'id' });
  assert.deepEqual(next.records.map((r) => r.table), ['categories', 'customers', 'products', 'orders', 'order_items']);
  assert.equal(next.records.find((r) => r.table === 'customers').rows.length, 5);
});

test('deleting a table drops its Records and the references to it', () => {
  const { blueprint } = schemaToBlueprint(sample);
  blueprint.nodes = blueprint.nodes.filter((n) => n.id !== 't_categories');
  blueprint.links = blueprint.links.filter((l) => l.from[0] !== 't_categories' && l.to[0] !== 't_categories');
  const next = blueprintToSchema(blueprint, sample, blueprint);
  assert.equal(next.records.some((r) => r.table === 'categories'), false);
  assert.equal(next.tables.find((t) => t.name === 'products').fields.find((f) => f.name === 'category_id').ref, null);
});

test('duplicate table names still get distinct block ids', () => {
  const s = parseSchema('Table a {\n id int [pk]\n}\nTable a {\n id int [pk]\n}\n');
  assert.deepEqual(schemaToBlueprint(s).blueprint.nodes.map((n) => n.id), ['t_a', 't_a_2']);
});

test('a self-reference is a wire from a block to itself', () => {
  const s = parseSchema('Table cat {\n id int [pk]\n parent_id int [ref: > cat.id]\n}\n');
  const { blueprint } = schemaToBlueprint(s);
  assert.deepEqual(blueprint.links, [{ from: ['t_cat', 'id'], to: ['t_cat', 'parent_id'], type: 'db.ref' }]);
  assert.deepEqual(blueprintToSchema(blueprint, s).tables[0].fields[1].ref, { table: 'cat', column: 'id' });
});

test('decorateNodes keeps block headers and notes in step with the settings', () => {
  const { blueprint } = schemaToBlueprint(sample);
  assert.equal(decorateNodes(blueprint), false);
  node(blueprint, 't_users').props.name = 'customers';
  node(blueprint, 't_users').props.note = '';
  node(blueprint, 't_orders').props.note = 'x';
  assert.equal(decorateNodes(blueprint), true);
  assert.equal(node(blueprint, 't_users').title, 'customers');
  assert.deepEqual(node(blueprint, 't_users').lines, []);
  assert.deepEqual(node(blueprint, 't_orders').lines, ['x']);
  assert.equal(decorateNodes(blueprint), false);
});

test('canvas problems: bad lines, duplicates, missing keys', () => {
  const { blueprint } = schemaToBlueprint(sample);
  assert.deepEqual(canvasProblems(blueprint, sample), []);
  node(blueprint, 't_users').props.fields = 'id int [pk]\nid int\nwhat is this ??';
  node(blueprint, 't_orders').props.name = 'categories';
  node(blueprint, 't_order_items').props.fields = 'qty int';
  node(blueprint, 't_order_items').props.indexes = 'zzz';
  const messages = canvasProblems(blueprint, sample).map((p) => [p.nodeId, p.message]);
  const has = (id, re) => assert.ok(messages.some(([n, m]) => n === id && re.test(m)), `${id} ${re}\n${messages.join('\n')}`);
  has('t_users', /line 3: Cannot parse field/);
  has('t_users', /Duplicate field "users.id"/);
  has('t_categories', /Duplicate table "categories"/);
  has('t_order_items', /no primary key/);
  has('t_order_items', /Index on unknown field "order_items.zzz"/);
});

test('table names are cleaned to valid identifiers', () => {
  assert.equal(sanitizeName(' my table!'), 'my_table_');
  assert.equal(sanitizeName('ok_1'), 'ok_1');
  assert.equal(sanitizeName(''), '');
});
