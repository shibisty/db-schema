import test from 'node:test';
import assert from 'node:assert/strict';
import { setupDom } from './dom.js';

setupDom();
const { createSchemaEditor } = await import('../src/blueprint/schemaEditor.js');
const { parseSchema } = await import('../src/dsl/parser.js');
const { SAMPLE_SCHEMA } = await import('../src/dsl/sampleSchema.js');
const { schemaToBlueprint, blueprintToSchema, canvasProblems } = await import('../src/blueprint/convert.js');

const sample = parseSchema(SAMPLE_SCHEMA);

function mount({ schema = sample, autoLayout = false, layout } = {}) {
  const { blueprint } = schemaToBlueprint(schema, layout);
  const changes = [];
  const editor = createSchemaEditor({
    blueprint,
    autoLayout,
    getProblems: (bp) => canvasProblems(bp, schema),
    onChange: (bp) => changes.push(bp),
  });
  editor.mount(document.body);
  return { editor, changes, last: () => changes[changes.length - 1] };
}

const pins = (editor, id, side) => [...editor.root.querySelectorAll(`.bpe-node[data-id="${id}"] .bpe-pin[data-side="${side}"]`)];
const text = (el) => el.textContent.trim();
const fieldsOf = (bp, table) => blueprintToSchema(bp, sample).tables.find((t) => t.name === table).fields;

test('shows every table as a block with a row per field and a wire per reference', () => {
  const { editor } = mount();
  try {
    assert.equal(editor.root.querySelectorAll('.bpe-node').length, 5);
    assert.deepEqual([...editor.root.querySelectorAll('.bpe-node-head')].map(text), ['users', 'categories', 'products', 'orders', 'order_items']);
    assert.deepEqual(pins(editor, 't_users', 'in').map(text), ['id', 'email', 'name', 'created_at']);
    assert.deepEqual(pins(editor, 't_users', 'out').map(text), ['int · pk', 'varchar · uq', 'varchar', 'timestamp']);
    assert.equal(editor.root.querySelector('.bpe-node[data-id="t_users"] .bpe-node-lines').textContent, 'Registered customers');
    assert.equal(editor.root.querySelectorAll('.bpe-wire').length, 4);
    assert.ok(editor.root.querySelector('.bpe-node[data-id="t_products"] .bpe-pin[data-side="in"][data-pin="category_id"]').classList.contains('is-linked'));
    assert.ok(editor.root.querySelector('.bpe-node[data-id="t_categories"] .bpe-pin[data-side="out"][data-pin="id"]').classList.contains('is-linked'));
    // no inline value editors: field pins only carry wires
    assert.equal(editor.root.querySelectorAll('.bpe-lit').length, 0);
  } finally {
    editor.destroy();
  }
});

test('the script-oriented problems of the editor are hidden; real ones are shown', () => {
  const { editor } = mount();
  try {
    assert.deepEqual(editor.state.diagnostics(), []);
    editor.state.setProps('t_users', { fields: 'id int [pk]\nid int' });
    const codes = editor.state.diagnostics().map((d) => `${d.code}:${d.message}`);
    assert.deepEqual(codes, ['schema:Duplicate field "users.id"']);
  } finally {
    editor.destroy();
  }
});

test('laying out on mount puts referenced tables left of the tables that reference them', () => {
  const { editor } = mount({ autoLayout: true });
  try {
    const x = (id) => editor.state.node(id).pos[0];
    assert.ok(x('t_categories') < x('t_products'), `${x('t_categories')} < ${x('t_products')}`);
    assert.ok(x('t_products') < x('t_order_items'));
    assert.ok(x('t_users') < x('t_orders'));
    assert.ok(x('t_orders') < x('t_order_items'));
  } finally {
    editor.destroy();
  }
});

test('wiring a field to another makes a reference; a column keeps one reference', () => {
  const { editor, changes, last } = mount();
  try {
    assert.equal(editor.state.connect(['t_users', 'id'], ['t_users', 'name']), false); // not within one table
    assert.equal(editor.state.connect(['t_users', 'id'], ['t_products', 'category_id']), true); // replaces categories.id -> category_id
    assert.equal(changes.length, 1);
    const ref = fieldsOf(last(), 'products').find((f) => f.name === 'category_id').ref;
    assert.deepEqual(ref, { table: 'users', column: 'id' });
    assert.equal(last().links.filter((l) => l.to[0] === 't_products').length, 1);
    // one parent field may feed many children
    assert.equal(editor.state.connect(['t_users', 'id'], ['t_order_items', 'quantity']), true);
    assert.equal(last().links.filter((l) => l.from[0] === 't_users' && l.from[1] === 'id').length, 3);
  } finally {
    editor.destroy();
  }
});

test('editing the fields of a block changes its rows and drops wires of removed fields', () => {
  const { editor, changes, last } = mount();
  try {
    editor.state.setProps('t_products', { fields: 'id int [pk]\nname varchar(120) [not null]' });
    assert.deepEqual(pins(editor, 't_products', 'in').map(text), ['id', 'name']);
    assert.deepEqual(pins(editor, 't_products', 'out').map(text), ['int · pk', 'varchar(120) · nn']);
    assert.equal(editor.root.querySelectorAll('.bpe-wire').length, 3); // categories -> products is gone
    const fields = fieldsOf(last(), 'products');
    assert.deepEqual(fields.map((f) => [f.name, f.type, f.notNull, f.ref]), [['id', 'int', false, null], ['name', 'varchar(120)', true, null]]);
    assert.equal(changes.length, 1);
  } finally {
    editor.destroy();
  }
});

test('renaming a block updates its header; invalid characters are cleaned', () => {
  const { editor, last } = mount();
  try {
    editor.state.setProps('t_users', { name: 'my customers' });
    assert.equal(editor.state.node('t_users').props.name, 'my_customers');
    assert.equal(text(editor.root.querySelector('.bpe-node[data-id="t_users"] .bpe-node-head')), 'my_customers');
    assert.equal(last().nodes.find((n) => n.id === 't_users').title, 'my_customers');
    // references follow the new name through the wires
    const next = blueprintToSchema(last(), sample);
    assert.deepEqual(next.tables.find((t) => t.name === 'orders').fields.find((f) => f.name === 'user_id').ref, { table: 'my_customers', column: 'id' });
    // note shows under the header and goes away with the setting
    editor.state.setProps('t_users', { note: '' });
    assert.equal(editor.root.querySelector('.bpe-node[data-id="t_users"] .bpe-node-lines'), null);
  } finally {
    editor.destroy();
  }
});

test('the palette adds a table block with a starter field', () => {
  const { editor, last } = mount({ schema: parseSchema('') });
  try {
    editor.root.querySelector('.bpe-pitem[data-type="db.table"]').click();
    const next = blueprintToSchema(last(), null);
    assert.equal(next.tables.length, 1);
    assert.equal(next.tables[0].name, 'table');
    assert.deepEqual(next.tables[0].fields.map((f) => [f.name, f.type, f.pk, f.autoincrement]), [['id', 'int', true, true]]);
    assert.equal(text(editor.root.querySelector('.bpe-node-head')), 'table');
    assert.deepEqual(editor.state.diagnostics(), []);
  } finally {
    editor.destroy();
  }
});

test('undo restores both the settings and the block header', () => {
  const { editor, last } = mount();
  try {
    editor.state.setProps('t_users', { name: 'people' });
    assert.equal(last().nodes.find((n) => n.id === 't_users').title, 'people');
    editor.state.undo();
    assert.equal(editor.state.node('t_users').props.name, 'users');
    assert.equal(text(editor.root.querySelector('.bpe-node[data-id="t_users"] .bpe-node-head')), 'users');
    assert.equal(last().nodes.find((n) => n.id === 't_users').title, 'users');
  } finally {
    editor.destroy();
  }
});

test('self-references are drawn; comment boxes survive', () => {
  const schema = parseSchema('Table cat {\n id int [pk]\n parent_id int [ref: > cat.id]\n}\n');
  const layout = { positions: { cat: [0, 0] }, comments: [{ id: 'c1', text: 'Taxonomy', pos: [-20, -20], size: [300, 200] }], view: null };
  const { editor } = mount({ schema, layout });
  try {
    assert.equal(editor.root.querySelectorAll('.bpe-wire').length, 1);
    assert.equal(editor.root.querySelector('.bpe-comment-head').textContent, 'Taxonomy');
    assert.equal(editor.state.toJSON().comments.length, 1);
  } finally {
    editor.destroy();
  }
});
