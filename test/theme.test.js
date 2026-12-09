import test from 'node:test';
import assert from 'node:assert/strict';
import { setupDom } from './dom.js';

setupDom();
const { createSchemaEditor, editorTheme } = await import('../src/blueprint/schemaEditor.js');
const { createEditorText } = await import('../src/i18n/editorText.js');
const { parseSchema } = await import('../src/dsl/parser.js');
const { SAMPLE_SCHEMA } = await import('../src/dsl/sampleSchema.js');
const { schemaToBlueprint } = await import('../src/blueprint/convert.js');

const blueprintOf = () => schemaToBlueprint(parseSchema(SAMPLE_SCHEMA)).blueprint;

test('the app colour mode maps to the editor theme', () => {
  assert.equal(editorTheme('day'), 'light');
  assert.equal(editorTheme('night'), 'dark');
});

test('the editor starts in the given theme and switches it without re-mounting', () => {
  const editor = createSchemaEditor({ blueprint: blueprintOf(), mode: 'day' });
  editor.mount(document.body);
  try {
    assert.equal(editor.root.dataset.theme, 'light');
    editor.setTheme(editorTheme('night'));
    assert.equal(editor.root.dataset.theme, 'dark');
    assert.equal(editor.theme, 'dark');
    editor.setTheme(editorTheme('day'));
    assert.equal(editor.root.dataset.theme, 'light');
    assert.equal(document.querySelectorAll('#bpe-style').length, 1);
  } finally {
    editor.destroy();
  }
});

test('the editor speaks Russian when given the Russian texts', () => {
  const blueprint = blueprintOf();
  const editor = createSchemaEditor({ blueprint, t: createEditorText('ru') });
  editor.mount(document.body);
  try {
    const palette = editor.root.querySelector('.bpe-pitem[data-type="db.table"]');
    assert.match(palette.textContent, /Таблица/);
    assert.match(editor.root.textContent, /База данных/);
    editor.state.select(['t_users']);
    const labels = [...editor.root.querySelectorAll('.bpe-details label')].map((l) => l.textContent.trim());
    for (const expected of ['Имя таблицы', 'Заметка', 'Поля', 'Индексы']) assert.ok(labels.includes(expected), `${expected} in ${labels}`);
  } finally {
    editor.destroy();
  }
  const en = createSchemaEditor({ blueprint });
  en.mount(document.body);
  try {
    assert.match(en.root.querySelector('.bpe-pitem[data-type="db.table"]').textContent, /Table/);
    en.state.select(['t_users']);
    assert.ok([...en.root.querySelectorAll('.bpe-details label')].some((l) => l.textContent.trim() === 'Table name'));
  } finally {
    en.destroy();
  }
});
