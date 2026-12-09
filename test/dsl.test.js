import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSchema, parseFieldLines, parseIndexLines } from '../src/dsl/parser.js';
import { serializeSchema } from '../src/dsl/serializer.js';
import { validateSchema } from '../src/dsl/validate.js';
import { SAMPLE_SCHEMA } from '../src/dsl/sampleSchema.js';
import { sqlType, laravelColumn, splitType } from '../src/dsl/types.js';

const field = (schema, table, name) => schema.tables.find((t) => t.name === table).fields.find((f) => f.name === name);

test('the example schema parses cleanly', () => {
  const s = parseSchema(SAMPLE_SCHEMA);
  assert.deepEqual(s.errors, []);
  assert.deepEqual(validateSchema(s), []);
  assert.deepEqual(s.tables.map((t) => t.name), ['users', 'categories', 'products', 'orders', 'order_items']);
  assert.deepEqual(s.records.map((r) => [r.table, r.rows.length]), [['categories', 4], ['users', 5], ['products', 6], ['orders', 5], ['order_items', 7]]);
  assert.equal(s.tables[0].note, 'Registered customers');
  assert.equal(field(s, 'users', 'email').note, 'login email, must be unique');
  assert.equal(field(s, 'users', 'email').unique, true);
  assert.equal(field(s, 'users', 'id').pk, true);
  assert.deepEqual(field(s, 'products', 'category_id').ref, { table: 'categories', column: 'id' });
  assert.deepEqual(field(s, 'order_items', 'product_id').ref, { table: 'products', column: 'id' });
  assert.deepEqual(s.records[1].rows[0], [1, 'alice@acme.com', 'Alice Johnson', '2024-01-10 09:00:00']);
});

test('serialize -> parse is lossless', () => {
  const a = parseSchema(SAMPLE_SCHEMA);
  const text = serializeSchema(a);
  const b = parseSchema(text);
  assert.deepEqual(b.errors, []);
  const strip = (s) => JSON.parse(JSON.stringify(s, (k, v) => (k === 'line' || k === 'rowLines' ? undefined : v)));
  assert.deepEqual(strip(b), strip(a));
  assert.equal(serializeSchema(b), text); // stable
});

test('types may carry arguments', () => {
  const s = parseSchema('Table t {\n  a varchar(100)\n  b decimal (8, 2) [not null]\n  c int\n}\n');
  assert.deepEqual(s.errors, []);
  assert.deepEqual(s.tables[0].fields.map((f) => f.type), ['varchar(100)', 'decimal(8,2)', 'int']);
  assert.equal(sqlType('varchar(100)'), 'VARCHAR(100)');
  assert.equal(sqlType('varchar'), 'VARCHAR(255)');
  assert.equal(sqlType('decimal(8,2)'), 'DECIMAL(8,2)');
  assert.equal(sqlType('DECIMAL'), 'DECIMAL(10,2)');
  assert.equal(sqlType('citext'), 'CITEXT');
  assert.deepEqual(laravelColumn('decimal(8,2)'), { method: 'decimal', args: [8, 2] });
  assert.deepEqual(laravelColumn('varchar(40)'), { method: 'string', args: [40] });
  assert.deepEqual(laravelColumn('citext'), { custom: 'citext' });
  assert.deepEqual(splitType('Varchar( 12 )'), { base: 'varchar', args: ['12'] });
});

test('ref: < is stored as the opposite many-to-one reference', () => {
  const s = parseSchema('Table a {\n  id int [pk, ref: < b.a_id]\n}\nTable b {\n  id int [pk]\n  a_id int\n}\n');
  assert.deepEqual(s.errors, []);
  assert.equal(field(s, 'a', 'id').ref, null);
  assert.deepEqual(field(s, 'b', 'a_id').ref, { table: 'a', column: 'id' });
});

test('syntax problems are reported with line numbers and do not stop parsing', () => {
  const s = parseSchema(
    [
      'Table a {', //                    1
      '  id int [pk]', //                2
      '  broken line here ??', //        3
      '  x int [bogus]', //              4
      '  y int [ref: - b.id]', //        5
      '}', //                            6
      'nonsense', //                     7
      'Table b {', //                    8
      '  id int [pk, ref: > a.id, ref: > a.id]', // 9
    ].join('\n'),
  );
  const at = (n) => s.errors.filter((e) => e.line === n).map((e) => e.message);
  assert.match(at(3)[0], /Cannot parse field/);
  assert.match(at(4)[0], /Unknown attribute "bogus"/);
  assert.match(at(5)[0], /not supported/);
  assert.match(at(7)[0], /Unrecognized statement/);
  assert.match(at(9)[0], /only one ref/);
  assert.ok(s.errors.some((e) => e.line === 8 && /not closed/.test(e.message)));
  assert.deepEqual(s.tables.map((t) => [t.name, t.fields.map((f) => f.name)]), [['a', ['id', 'x', 'y']], ['b', ['id']]]);
});

test('indexes', () => {
  const text = [
    'Table t {',
    '  id int [pk]',
    '  email varchar',
    '  a int',
    '  b int',
    '  indexes {',
    '    email [unique]',
    "    (a, b) [name: 'idx_ab']",
    '  }',
    '}',
  ].join('\n');
  const s = parseSchema(text);
  assert.deepEqual(s.errors, []);
  assert.deepEqual(s.tables[0].indexes, [
    { columns: ['email'], unique: true, name: null },
    { columns: ['a', 'b'], unique: false, name: 'idx_ab' },
  ]);
  assert.deepEqual(validateSchema(s), []);
  assert.deepEqual(parseSchema(serializeSchema(s)).tables[0].indexes, s.tables[0].indexes);
  assert.equal(parseIndexLines('nope nope').errors.length, 1);
});

test('block settings: field lines reject ref', () => {
  const r = parseFieldLines('id int [pk]\n\n// comment\nuser_id int [ref: > users.id]\nbad ??');
  assert.deepEqual(r.fields.map((f) => f.name), ['id', 'user_id']);
  assert.equal(r.fields[1].ref, null);
  assert.deepEqual(r.errors.map((e) => e.line), [4, 5]);
});

test('semantic validation', () => {
  const s = parseSchema(
    [
      'Table a { ', 'id int [pk]', 'id int', 'x int [ref: > nope.id]', 'y int [ref: > a.nope]', 'indexes {', 'zzz', '}', '}',
      'Table a {', 'q int', '}',
      'Table empty {', '}',
      'Records a (id, ghost) {', '1', '}',
      'Records missing (id) {', '1', '}',
    ].join('\n'),
  );
  const msgs = validateSchema(s).map((i) => i.message);
  for (const expected of [
    'Duplicate table "a"',
    'Duplicate field "a.id"',
    'a.x references unknown table "nope"',
    'a.y references unknown field a.nope',
    'Index on unknown field "a.zzz"',
    'Table "a" has no primary key',
    'Table "empty" has no fields',
    'Records for a: unknown field "ghost"',
    'Records for a: 1 values, 2 columns',
    'Records for unknown table "missing"',
  ]) {
    assert.ok(msgs.includes(expected), `missing: ${expected}\n got: ${msgs.join('\n')}`);
  }
});
