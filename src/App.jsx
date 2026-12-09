import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Box } from '@primer/react';
import TopMenu from './components/TopMenu';
import DslEditorPanel from './components/DslEditorPanel';
import SchemaCanvas from './components/SchemaCanvas';
import ExportPanel from './components/ExportPanel';
import { parseSchema } from './dsl/parser.js';
import { serializeSchema } from './dsl/serializer.js';
import { validateSchema } from './dsl/validate.js';
import { SAMPLE_SCHEMA } from './dsl/sampleSchema.js';
import { useLanguage } from './i18n/LanguageContext.jsx';
import { useThemeMode } from './theme/ThemeModeContext.jsx';
import { translateIssue } from './i18n/issues.js';
import { blueprintToSchema, canvasProblems, layoutOf, schemaFingerprint, schemaToBlueprint } from './blueprint/convert.js';

const STORAGE_KEY = 'dbschema:v1';
const emptyLayout = () => ({ positions: {}, comments: [], view: null });

function loadSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved && typeof saved.dsl === 'string') return saved;
  } catch {
    /* storage unavailable or corrupt: start from the example */
  }
  return null;
}

function download(filename, content) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function useDebounced(value, ms) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

function Splitter({ onDrag }) {
  return (
    <Box
      role="separator"
      aria-orientation="vertical"
      onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) onDrag(e.movementX);
      }}
      sx={{ width: '5px', flex: 'none', cursor: 'col-resize', bg: 'border.muted', '&:hover': { bg: 'accent.emphasis' } }}
    />
  );
}

export default function App() {
  const { locale } = useLanguage();
  const { mode } = useThemeMode();
  const localeRef = useRef(locale);
  localeRef.current = locale;

  const savedRef = useRef(undefined);
  if (savedRef.current === undefined) savedRef.current = loadSaved();

  const [dslText, setDslText] = useState(savedRef.current?.dsl ?? SAMPLE_SCHEMA);
  const schema = useMemo(() => parseSchema(dslText), [dslText]);
  const issues = useMemo(() => [...schema.errors, ...validateSchema(schema)], [schema]);
  const exportSchema = useDeferredValue(schema);

  // Latest values for callbacks that outlive a render.
  const schemaRef = useRef(schema);
  schemaRef.current = schema;
  const dslRef = useRef(dslText);
  dslRef.current = dslText;

  const layoutRef = useRef(savedRef.current?.layout ?? emptyLayout()); // table positions, comment boxes
  const lastBpRef = useRef(null); // the graph as the editor last reported it (to follow table renames)
  const shownRef = useRef(null); // fingerprint of the schema the canvas currently shows

  const [canvas, setCanvas] = useState(() => {
    const { blueprint, autoLayout } = schemaToBlueprint(schema, layoutRef.current);
    shownRef.current = schemaFingerprint(schema);
    lastBpRef.current = blueprint;
    return { blueprint, autoLayout, revision: 0 };
  });

  const saveTimer = useRef(0);
  const scheduleSave = useCallback(() => {
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ dsl: dslRef.current, layout: layoutRef.current }));
      } catch {
        /* storage full or unavailable: the work just is not remembered */
      }
    }, 400);
  }, []);
  useEffect(scheduleSave, [dslText, scheduleSave]);

  /* ---- text -> canvas: show the typed schema (the editor cannot take a new graph, so it is re-mounted) */
  const typedSchema = useDebounced(schema, 250);
  useEffect(() => {
    const fingerprint = schemaFingerprint(typedSchema);
    if (fingerprint === shownRef.current) return; // the canvas already shows it (e.g. the text came from the canvas)
    shownRef.current = fingerprint;
    const { blueprint, autoLayout } = schemaToBlueprint(typedSchema, layoutRef.current);
    lastBpRef.current = blueprint;
    setCanvas((c) => ({ blueprint, autoLayout, revision: c.revision + 1 }));
  }, [typedSchema]);

  /* ---- canvas -> text */
  const rememberLayout = useCallback(
    (bp) => {
      const layout = layoutOf(bp);
      // Merge, so a table that vanishes for a moment while its text is being typed keeps its place.
      layoutRef.current = { positions: { ...layoutRef.current.positions, ...layout.positions }, comments: layout.comments, view: null };
      scheduleSave();
    },
    [scheduleSave],
  );

  const handleCanvasMount = useCallback(
    (bp) => {
      lastBpRef.current = bp;
      rememberLayout(bp);
    },
    [rememberLayout],
  );

  const handleCanvasChange = useCallback(
    (bp) => {
      const prevBp = lastBpRef.current;
      lastBpRef.current = bp;
      rememberLayout(bp);

      const next = blueprintToSchema(bp, schemaRef.current, prevBp);
      const fingerprint = schemaFingerprint(next);
      shownRef.current = fingerprint;
      // Moving a table or drawing a comment changes the layout only: leave the text (and its comments) alone.
      if (fingerprint !== schemaFingerprint(schemaRef.current)) setDslText(serializeSchema(next));
    },
    [rememberLayout],
  );

  const getProblems = useCallback(
    (bp) => canvasProblems(bp, schemaRef.current).map((p) => ({ ...p, message: translateIssue(p.message, localeRef.current) })),
    [],
  );

  // The editor takes its texts once, so a new language needs a new editor (built from the current schema).
  const shownLocale = useRef(locale);
  useEffect(() => {
    if (shownLocale.current === locale) return;
    shownLocale.current = locale;
    const { blueprint, autoLayout } = schemaToBlueprint(schemaRef.current, layoutRef.current);
    shownRef.current = schemaFingerprint(schemaRef.current);
    lastBpRef.current = blueprint;
    setCanvas((c) => ({ blueprint, autoLayout, revision: c.revision + 1 }));
  }, [locale]);

  /* ---- top menu */
  const replaceAll = useCallback(
    (text) => {
      const next = parseSchema(text);
      layoutRef.current = emptyLayout();
      const { blueprint, autoLayout } = schemaToBlueprint(next, layoutRef.current);
      shownRef.current = schemaFingerprint(next);
      lastBpRef.current = blueprint;
      setDslText(text);
      setCanvas((c) => ({ blueprint, autoLayout, revision: c.revision + 1 }));
    },
    [],
  );

  const handleAddTable = () => {
    const taken = new Set(schema.tables.map((t) => t.name));
    let name = 'new_table';
    for (let k = 2; taken.has(name); k++) name = `new_table_${k}`;
    setDslText((text) => `${text.trimEnd()}${text.trim() ? '\n\n' : ''}Table ${name} {\n  id int [pk, increment]\n}\n`);
  };

  /* ---- layout of the three panes */
  const [widths, setWidths] = useState({ left: 300, right: 400 });

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden', bg: 'canvas.default', color: 'fg.default' }}>
      <TopMenu
        tableCount={schema.tables.length}
        onAddTable={handleAddTable}
        onImport={replaceAll}
        onExportDsl={() => download('schema.dbml', dslText)}
        onReset={() => replaceAll(SAMPLE_SCHEMA)}
      />
      <Box sx={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <Box sx={{ width: widths.left, flex: 'none', minWidth: 0 }}>
          <DslEditorPanel value={dslText} onChange={setDslText} issues={issues} />
        </Box>
        <Splitter onDrag={(dx) => setWidths((w) => ({ ...w, left: clamp(w.left + dx, 220, 720) }))} />
        <Box sx={{ flex: 1, minWidth: 0, position: 'relative' }}>
          <SchemaCanvas
            blueprint={canvas.blueprint}
            revision={canvas.revision}
            autoLayout={canvas.autoLayout}
            locale={locale}
            mode={mode}
            getProblems={getProblems}
            onChange={handleCanvasChange}
            onMount={handleCanvasMount}
          />
        </Box>
        <Splitter onDrag={(dx) => setWidths((w) => ({ ...w, right: clamp(w.right - dx, 260, 800) }))} />
        <Box sx={{ width: widths.right, flex: 'none', minWidth: 0 }}>
          <ExportPanel schema={exportSchema} hasErrors={issues.some((i) => i.severity === 'error')} />
        </Box>
      </Box>
    </Box>
  );
}
