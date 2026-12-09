// Texts of the blueprintsjs graph editor. English is built into the editor; Russian is the
// editor's own dictionary plus the one of the schema nodes (@blueprintsjs/db).

import { createText } from '@blueprintsjs/editor';
import { ru as editorRu } from '@blueprintsjs/editor/locales';
import { ru as dbRu } from '@blueprintsjs/db/locales';

/** `t` option of GraphEditor for a locale (undefined = the editor's built-in English). */
export function createEditorText(locale) {
  return locale === 'ru' ? createText(dbRu, editorRu) : undefined;
}
