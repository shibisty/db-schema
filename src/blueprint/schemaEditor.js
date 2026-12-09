// Builds the blueprintsjs GraphEditor used as the schema canvas. Plain DOM, no React,
// so it can be tested in jsdom and reused outside this app.
//
// What a schema is made of (the table node, its pins, the foreign-key wires) comes from the
// monorepo package @blueprintsjs/db; this file only wires it to the app.

import { GraphEditor } from '@blueprintsjs/editor';
import { TABLE_NODE, createDbRegistry } from '@blueprintsjs/db';
import { dbEditor } from '@blueprintsjs/db/editor';
import { decorateNodes, propsOf, sanitizeName } from './convert.js';

export const registry = createDbRegistry();

/** 'day' | 'night' (the app's colour mode) -> the editor's theme. */
export const editorTheme = (mode) => (mode === 'day' ? 'light' : 'dark');

/**
 * options:
 *   blueprint    graph to show (from schemaToBlueprint)
 *   autoLayout   lay the graph out on mount (no saved positions)
 *   getProblems  (bp) => Diagnostic[]: extra problems for the Problems panel
 *   onChange     (bp) => void: after every edit that is not a selection or a drag in progress
 *   t            editor texts (`createText(...)`), English when omitted
 *   mode         'day' | 'night': light or dark look of the editor (editor.setTheme() later)
 * Mount it with `editor.mount(parentElement)`; `editor.destroy()` removes it.
 */
export function createSchemaEditor({ blueprint, autoLayout = false, getProblems, onChange, t, mode = 'night' }) {
  const editor = new GraphEditor({
    blueprint,
    registry,
    extensions: [dbEditor()],
    t,
    embedded: true,
    theme: editorTheme(mode),
    clipboardKey: 'dbschema-clipboard',
    autoLayout: autoLayout ? { gapX: 90, gapY: 24 } : false,
    onChange: () => {
      // A table name must stay a valid identifier: write the cleaned name back to the block.
      // (setProps reports a change again, so this call has nothing more to do.)
      for (const node of editor.state.bp.nodes) {
        if (node.type !== TABLE_NODE) continue;
        const raw = String(propsOf(node).name ?? '');
        const clean = sanitizeName(raw);
        if (clean && clean !== raw) return void editor.state.setProps(node.id, { name: clean });
      }
      // Block headers and notes come from the settings; the editor does not edit them itself.
      if (decorateNodes(editor.state.bp)) editor.refresh();
      onChange?.(editor.state.toJSON());
    },
  });

  // The problems of the DSL (duplicate tables, unknown references...) join the editor's own.
  const original = editor.state.diagnostics.bind(editor.state);
  editor.state.diagnostics = () => [...original(), ...(getProblems?.(editor.state.bp) || [])];

  return editor;
}
