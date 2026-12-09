import test from 'node:test';
import assert from 'node:assert/strict';
import { format } from 'sql-formatter';
import { parseSchema } from '../src/dsl/parser.js';
import { SAMPLE_SCHEMA } from '../src/dsl/sampleSchema.js';
import { schemaToSql } from '../src/export/toSql.js';
import { schemaToLaravelMigrations } from '../src/export/toLaravel.js';
import { sortTablesByRefs } from '../src/export/order.js';

const NOW = new Date(Date.UTC(2026, 10, 17, 12, 0, 0));
const sample = parseSchema(SAMPLE_SCHEMA);

test('SQL: tables, keys, references and data', () => {
  const sql = schemaToSql(sample);
  assert.match(sql, /-- Registered customers\nCREATE TABLE `users` \(/);
  assert.match(sql, /`email` VARCHAR\(255\) UNIQUE COMMENT 'login email, must be unique'/);
  assert.match(sql, /`id` INT NOT NULL,\n {2}`email`/);
  assert.match(sql, /PRIMARY KEY \(`id`\)/);
  assert.match(sql, /`price` DECIMAL\(10,2\) COMMENT 'unit price in USD'/);
  assert.match(sql, /ALTER TABLE `products`\n {2}ADD CONSTRAINT `fk_products_category_id`\n {2}FOREIGN KEY \(`category_id`\) REFERENCES `categories`\(`id`\);/);
  assert.equal((sql.match(/ADD CONSTRAINT/g) || []).length, 4);
  assert.match(sql, /INSERT INTO `categories` \(`id`, `name`\) VALUES\n {2}\(1, 'Peripherals'\),/);
  // data goes in parents first, whatever the order of the Records blocks
  const inserts = [...sql.matchAll(/INSERT INTO `(\w+)`/g)].map((m) => m[1]);
  assert.deepEqual(inserts, ['users', 'categories', 'products', 'orders', 'order_items']);
  assert.ok(sql.indexOf('CREATE TABLE') < sql.indexOf('ALTER TABLE') && sql.indexOf('ALTER TABLE') < sql.indexOf('INSERT INTO'));
});

test('SQL: the shared formatter accepts the output', () => {
  const formatted = format(schemaToSql(sample), { language: 'sql', keywordCase: 'upper', linesBetweenQueries: 2 });
  assert.match(formatted, /CREATE TABLE `users` \(/);
  assert.match(formatted, /FOREIGN KEY \(`category_id`\) REFERENCES `categories` \(`id`\)/);
});

test('SQL: composite keys, indexes, quotes', () => {
  const s = parseSchema(
    [
      "Table t {", "  a int [pk]", "  b int [pk]", "  c varchar(40) [not null, unique]", "  d text [note: 'it\\'s fine']",
      "  indexes {", "    (a, c) [unique]", "    d [name: 'my_d']", "  }", "  Note: 'multi'", "}",
      "Records t (a, b, c, d) {", "  1, 2, 'x', 'O\\'Neil'", "  3, 4, null, true", "}",
    ].join('\n'),
  );
  const sql = schemaToSql(s);
  assert.match(sql, /PRIMARY KEY \(`a`, `b`\)/);
  assert.match(sql, /`c` VARCHAR\(40\) NOT NULL UNIQUE/);
  assert.match(sql, /`d` TEXT COMMENT 'it''s fine'/);
  assert.match(sql, /CREATE UNIQUE INDEX `uniq_t_a_c` ON `t` \(`a`, `c`\);/);
  assert.match(sql, /CREATE INDEX `my_d` ON `t` \(`d`\);/);
  assert.match(sql, /\(1, 2, 'x', 'O''Neil'\),\n {2}\(3, 4, NULL, 1\);/);
});

test('table order puts referenced tables first and survives cycles', () => {
  assert.deepEqual(sortTablesByRefs(sample.tables).map((t) => t.name), ['users', 'categories', 'products', 'orders', 'order_items']);
  const cyc = parseSchema('Table a {\n id int [pk, ref: > b.id]\n}\nTable b {\n id int [pk, ref: > a.id]\n}\n');
  assert.deepEqual(sortTablesByRefs(cyc.tables).map((t) => t.name).sort(), ['a', 'b']);
});

test('Laravel: one migration per table, referenced tables first, columns typed like the SQL', () => {
  const files = schemaToLaravelMigrations(sample, { now: NOW });
  assert.deepEqual(files.map((f) => f.label), ['users', 'categories', 'products', 'orders', 'order_items']);
  assert.equal(files[0].filename, '2026_11_17_000000_create_users_table.php');
  assert.equal(files[4].filename, '2026_11_17_000004_create_order_items_table.php');
  const users = files[0].content;
  assert.match(users, /^<\?php\n/);
  assert.match(users, /Schema::create\('users', function \(Blueprint \$table\) \{/);
  assert.match(users, /\$table->integer\('id'\)->primary\(\);/); // `id int [pk]` is not auto-increment
  assert.match(users, /\$table->string\('email'\)->nullable\(\)->unique\(\)->comment\('login email, must be unique'\);/);
  assert.match(users, /\$table->timestamp\('created_at'\)->nullable\(\);/);
  assert.match(users, /Schema::dropIfExists\('users'\);/);
  const products = files[2].content;
  assert.match(products, /\$table->decimal\('price'\)->nullable\(\)->comment\('unit price in USD'\);/);
  // the referenced key is an int, so the FK column must be an int too (foreignId would be bigint)
  assert.match(products, /\$table->integer\('category_id'\)->nullable\(\);/);
  assert.match(products, /\$table->foreign\('category_id'\)->references\('id'\)->on\('categories'\);/);
  assert.doesNotMatch(products, /foreignId/);
});

test('Laravel: id() and foreignId() when the key is an auto-increment integer', () => {
  const s = parseSchema(
    [
      'Table users {', '  id int [pk, increment]', '  name varchar(80) [not null]', '  balance decimal(8,2)', '}',
      'Table posts {', '  id bigint [pk, increment]', '  user_id int [not null, ref: > users.id]', '  editor_id int [ref: > users.id]', '  slug varchar [unique]', '  data citext', '  indexes {', '    (user_id, slug) [unique]', '    slug', '  }', '}',
    ].join('\n'),
  );
  const [users, posts] = schemaToLaravelMigrations(s, { now: NOW }).map((f) => f.content);
  assert.match(users, /\$table->id\(\);/);
  assert.match(users, /\$table->string\('name', 80\);/);
  assert.match(users, /\$table->decimal\('balance', 8, 2\)->nullable\(\);/);
  assert.match(posts, /\$table->id\(\);/);
  assert.match(posts, /\$table->foreignId\('user_id'\)->constrained\('users'\);/);
  assert.match(posts, /\$table->foreignId\('editor_id'\)->nullable\(\)->constrained\('users'\);/);
  assert.match(posts, /\$table->addColumn\('citext', 'data'\)->nullable\(\);/);
  assert.match(posts, /\$table->unique\(\['user_id', 'slug'\]\);/);
  assert.match(posts, /\$table->index\(\['slug'\]\);/);
});

test('Laravel: a reference cycle moves the foreign keys to a final migration', () => {
  const s = parseSchema(
    ['Table a {', '  id int [pk, increment]', '  b_id int [ref: > b.id]', '}', 'Table b {', '  id int [pk, increment]', '  a_id int [ref: > a.id]', '}'].join('\n'),
  );
  const files = schemaToLaravelMigrations(s, { now: NOW });
  // b is created first; a can then reference it at once, b's reference to a has to wait
  assert.deepEqual(files.map((f) => f.label), ['b', 'a', 'foreign keys']);
  assert.match(files[0].content, /\$table->foreignId\('a_id'\)->nullable\(\);/);
  assert.doesNotMatch(files[0].content, /constrained/);
  assert.match(files[1].content, /\$table->foreignId\('b_id'\)->nullable\(\)->constrained\('b'\);/);
  const last = files[2].content;
  assert.match(last, /Schema::table\('b', function \(Blueprint \$table\) \{\n\s+\$table->foreign\('a_id'\)->references\('id'\)->on\('a'\);/);
  assert.match(last, /dropForeign\(\['a_id'\]\)/);
  assert.match(files[2].filename, /_add_foreign_keys_to_tables\.php$/);
});

test('Laravel: a table that references itself needs no extra migration', () => {
  const s = parseSchema('Table cat {\n  id int [pk, increment]\n  parent_id int [ref: > cat.id]\n}\n');
  const files = schemaToLaravelMigrations(s, { now: NOW });
  assert.equal(files.length, 1);
  assert.match(files[0].content, /\$table->foreignId\('parent_id'\)->nullable\(\)->constrained\('cat'\);/);
});
