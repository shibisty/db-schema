import React, { useEffect, useRef } from 'react';
import { createSchemaEditor, editorTheme } from '../blueprint/schemaEditor.js';
import { createEditorText } from '../i18n/editorText.js';

/**
 * The schema as a blueprintsjs graph editor (@blueprintsjs/editor + @blueprintsjs/db; tables = blocks, foreign keys = wires).
 *
 * The editor edits its own copy of the graph and reports it through `onChange`; it cannot take
 * a new graph from outside. So a change that comes from the text panel is applied by mounting
 * a fresh editor: change `revision` together with `blueprint` to do that. The same goes for the
 * language (the editor takes its texts once); the colour mode is switched without re-mounting.
 */
export default function SchemaCanvas({ blueprint, revision, autoLayout, locale, mode, getProblems, onChange, onMount }) {
  const hostRef = useRef(null);
  const viewRef = useRef(null);
  const editorRef = useRef(null);
  const latest = useRef({});
  latest.current = { blueprint, autoLayout, locale, mode, getProblems, onChange, onMount };

  useEffect(() => {
    const { blueprint: initial, autoLayout: layoutOnMount } = latest.current;

    // Keep the user's pan/zoom across a remount (but not on the first mount, and not when the
    // graph is laid out from scratch: the editor then fits it into view itself).
    const start = { ...initial };
    if (revision > 0 && viewRef.current && !layoutOnMount) start.editor = viewRef.current;

    const editor = createSchemaEditor({
      blueprint: start,
      autoLayout: layoutOnMount,
      t: createEditorText(latest.current.locale),
      mode: latest.current.mode,
      getProblems: (bp) => latest.current.getProblems?.(bp),
      onChange: (bp) => latest.current.onChange?.(bp),
    });
    editor.mount(hostRef.current);
    editorRef.current = editor;
    latest.current.onMount?.(editor.state.toJSON());

    return () => {
      viewRef.current = { pan: [Math.round(editor.pan.x), Math.round(editor.pan.y)], zoom: Math.round(editor.zoom * 100) / 100 };
      editor.destroy();
      editorRef.current = null;
    };
  }, [revision]);

  useEffect(() => editorRef.current?.setTheme(editorTheme(mode)), [mode]);

  return <div ref={hostRef} className="dbs-canvas" style={{ position: 'relative', width: '100%', height: '100%' }} />;
}
