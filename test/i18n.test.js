import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dictionaries, plural, translate, detectLocale, LOCALES } from '../src/i18n/translations.js';
import { translateIssue } from '../src/i18n/issues.js';
import { ru as DB_RU } from '@blueprintsjs/db/locales';
import { parseSchema } from '../src/dsl/parser.js';
import { validateSchema } from '../src/dsl/validate.js';
import { canvasProblems, schemaToBlueprint } from '../src/blueprint/convert.js';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src');
const CYRILLIC = /[а-яё]/i;

test('English and Russian dictionaries have the same keys, shapes and placeholders', () => {
  const [en, ru] = [dictionaries.en, dictionaries.ru];
  assert.deepEqual(Object.keys(ru).sort(), Object.keys(en).sort());
  for (const key of Object.keys(en)) {
    assert.equal(typeof ru[key], typeof en[key], key);
    if (typeof en[key] === 'string') {
      assert.equal((ru[key].match(/%s/g) || []).length, (en[key].match(/%s/g) || []).length, `placeholders of ${key}`);
      assert.ok(CYRILLIC.test(ru[key]) || /^[A-Z]+$/.test(ru[key]), `${key} is not translated: ${ru[key]}`);
    } else {
      assert.ok(Object.keys(ru[key]).includes('many'), `${key}: Russian needs the "many" form`);
    }
  }
});

test('every key used by the components exists', () => {
  const files = [path.join(SRC, 'App.jsx'), ...fs.readdirSync(path.join(SRC, 'components')).map((f) => path.join(SRC, 'components', f))];
  const used = new Set();
  for (const file of files) for (const m of fs.readFileSync(file, 'utf8').matchAll(/\b(?:t|tn)\('([\w.]+)'/g)) used.add(m[1]);
  assert.ok(used.size > 20, `only ${used.size} keys found`);
  for (const key of used) for (const locale of LOCALES) assert.ok(key in dictionaries[locale], `${locale}: missing ${key}`);
});

test('plural forms', () => {
  const ru = (n) => plural('ru', 'app.tables', n);
  assert.deepEqual([0, 1, 2, 4, 5, 11, 21, 22, 25, 101].map(ru), ['0 таблиц', '1 таблица', '2 таблицы', '4 таблицы', '5 таблиц', '11 таблиц', '21 таблица', '22 таблицы', '25 таблиц', '101 таблица']);
  assert.deepEqual([0, 1, 2].map((n) => plural('en', 'app.tables', n)), ['0 tables', '1 table', '2 tables']);
  assert.equal(plural('ru', 'dsl.errors', 3), '3 ошибки');
  assert.equal(plural('ru', 'dsl.warnings', 7), '7 предупреждений');
});

test('translate: placeholders, fallback to English, unknown key', () => {
  assert.equal(translate('ru', 'dsl.line', 12), 'Строка 12: ');
  assert.equal(translate('en', 'dsl.line', 12), 'Line 12: ');
  assert.equal(translate('ru', 'code.download', 'a.sql'), 'Скачать a.sql');
  assert.equal(translate('xx', 'menu.addTable'), 'Add table');
  assert.equal(translate('en', 'no.such.key'), 'no.such.key');
});

test('the language follows the browser: Russian for ru, English otherwise', () => {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const set = (language) => Object.defineProperty(globalThis, 'navigator', { value: { language }, configurable: true });
  try {
    set('ru-RU');
    assert.equal(detectLocale(), 'ru');
    set('en-US');
    assert.equal(detectLocale(), 'en');
    set('de');
    assert.equal(detectLocale(), 'en');
  } finally {
    if (saved) Object.defineProperty(globalThis, 'navigator', saved);
    else delete globalThis.navigator;
  }
});

// Every message the parser, the validator and the graph can produce must have a Russian text.
function allMessages() {
  const sources = [
    [
      'Table a', //                                                   Expected "{" after Table
      '  id int [pk, ref: nope, bogus, ref: > b.id, ref: > b.id]', //  Invalid ref / Unknown attribute / only one ref
      '  broken ??', //                                                 Cannot parse field
      '  indexes {', '    what is this', '    (a) [wat]', '  }', //     Cannot parse index / Unknown index attribute
      '}',
      'Table b {', '  id int [pk, ref: - a.id]', '  x int [ref: < zzz.q]', '}', // direction - / Unknown reference target
      'Table c {', '  id int [pk]', '  y int [ref: > a.id]', '}',
      'Table d {', '  z int [ref: < c.y]', '}', //                       already has a reference
      'Records b (id)', 'nonsense', //                                  Expected "{" after Records / Unrecognized statement
    ].join('\n'),
    'Table e {\n  id int [pk]\n',
    'Records f (id) {\n  1\n',
    [
      'Table a { ', 'id int [pk]', 'id int', 'x int [ref: > nope.id]', 'y int [ref: > a.nope]', 'indexes {', 'zzz', '}', '}',
      'Table a {', 'q int', '}', 'Table empty {', '}',
      'Records a (id, ghost) {', '1', '}', 'Records missing (id) {', '1', '}',
    ].join('\n'),
  ];
  const out = new Set();
  for (const text of sources) {
    const s = parseSchema(text);
    s.errors.forEach((e) => out.add(e.message));
    validateSchema(s).forEach((i) => out.add(i.message));
  }
  // problems of the graph (block settings)
  const { blueprint } = schemaToBlueprint(parseSchema('Table t {\n  id int [pk]\n}\n'));
  blueprint.nodes[0].props.fields = 'id int [pk, ref: > x.y]\nwhat is this ??';
  blueprint.nodes[0].props.indexes = 'a b c';
  canvasProblems(blueprint, null).forEach((p) => out.add(p.message));
  return [...out];
}

test('all parser, validator and graph messages are translated into Russian', () => {
  const messages = allMessages();
  assert.ok(messages.length >= 28, `only ${messages.length} distinct messages were produced`);
  const untranslated = messages.filter((m) => !CYRILLIC.test(translateIssue(m, 'ru')));
  assert.deepEqual(untranslated, []);
  for (const m of messages) assert.equal(translateIssue(m, 'en'), m);
});

test('translated messages keep the names and numbers from the original', () => {
  assert.equal(translateIssue('Duplicate field "users.id"', 'ru'), 'Повторяющееся поле «users.id»');
  assert.equal(translateIssue('products.category_id references unknown table "cats"', 'ru'), 'products.category_id ссылается на несуществующую таблицу «cats»');
  assert.equal(translateIssue('Records for users: 3 values, 4 columns', 'ru'), 'Records для users: значений 3, столбцов 4');
  assert.equal(translateIssue('users, fields, line 3: Unknown attribute "x"', 'ru'), 'users, поля, строка 3: Неизвестный атрибут «x»');
  assert.equal(translateIssue('Something nobody wrote a rule for', 'ru'), 'Something nobody wrote a rule for');
});

test('the db package dictionary covers the table block', () => {
  for (const key of ['node.db.table', 'desc.db.table', 'cat.database', 'label.Table name', 'label.Note', 'label.Fields', 'label.Indexes']) {
    assert.ok(CYRILLIC.test(DB_RU[key]), key);
  }
});
