# DB Schema Designer

[Русская версия](README.md) · English

An editor for database schemas. The schema is written as text in a DBML-like language (left pane),
drawn as a graph of tables and relations with **blueprintsjs** (centre) and exported to
**SQL** and **Laravel migrations** (right). You can edit the schema as text or with the mouse on the
graph — the two always stay in sync.

```
┌──────────────────────── top menu: Add table · Open · Download · Example ────────────┐
├──────────────┬─────────────────────────────────────────────┬────────────────────────┤
│  Schema DSL  │   Blueprints (blueprintsjs GraphEditor)     │  Export                │
│  (schema     │   table = block, field = row,               │  SQL | Laravel         │
│   language)  │   foreign key = wire                        │  migrations            │
└──────────────┴─────────────────────────────────────────────┴────────────────────────┘
```

The built-in example (an online shop) in the light and dark themes, English and Russian UI
(captured in a 2560×1300 window — in a narrow window the graph is fitted to the width of the centre
pane and looks smaller):

| Light theme, EN | Dark theme, EN |
|---|---|
| ![Light theme, English](docs/screenshots/schema-day-en.png) | ![Dark theme, English](docs/screenshots/schema-night-en.png) |
| **Light theme, RU** | **Dark theme, RU** |
| ![Light theme, Russian](docs/screenshots/schema-day-ru.png) | ![Dark theme, Russian](docs/screenshots/schema-night-ru.png) |

The panel borders can be dragged. The text and the position of the tables are kept in `localStorage`
(key `dbschema:v1`); the "Example" button in the top menu restores the example schema. On the right of
the top menu are the language (EN / RU) and theme (light / dark) switches.

Stack: Vite + React 18 + [Primer](https://primer.style/) (`@primer/react` 36). The graph editor is
[`@blueprintsjs/editor`](https://www.npmjs.com/package/@blueprintsjs/editor) and
[`@blueprintsjs/core`](https://www.npmjs.com/package/@blueprintsjs/core) from npm; the schema nodes are the
`@blueprintsjs/db` package from the monorepo; SQL is formatted with `sql-formatter` through code taken from the
`formatter` project.

## Getting started

The blueprints plugin was reworked into a set of packages under the `@blueprintsjs` scope (the monorepo is
`C:\OSPanel6\home\npm\blueprintsjs`; the old unscoped `blueprintsjs` package is 0.x only):

| Package | From | What for |
|---|---|---|
| `@blueprintsjs/core` | npm, `^1.0.0` | the graph model, `GraphState`, the node registry |
| `@blueprintsjs/editor` | npm, `^1.0.0` | the graph editor itself (DOM + SVG) |
| `@blueprintsjs/db` | monorepo, `packages/db` | **the nodes of the schema editor**: the `db.table` node, field pins, reference wires, the editor extension and translations |

`@blueprintsjs/db` is not published yet, so `package.json` points to it by path:
`"@blueprintsjs/db": "file:../../npm/blueprintsjs/packages/db"`, and `.npmrc` contains `install-links=true`
(npm copies the package into `node_modules`, so the app and `db` share one `core` / `editor`). Order:

```
cd C:\OSPanel6\home\npm\blueprintsjs && npm install && npm run build   # builds packages/db/dist
cd C:\OSPanel6\home\web\dbschema-app && npm install
```

After changing `packages/db`, run `npm run build` in the monorepo and `npm install` in the app again. Once the
package is published (`npm run release` in the monorepo), replace the path with `"^1.0.0"` and delete `.npmrc`.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # build into dist/
npm test           # tests (see below)
```

## Language and theme

**The UI language is Russian or English.** The first time it is chosen from the browser language
(`ru*` → Russian, otherwise English); after that it is remembered (`dbschema:lang`). Everything is
translated: menus, panels, hints, button labels, parse and validation messages, and the graph editor itself
(palette, settings panel, "Problems" — the editor's `ru` dictionary plus the `ru` of `@blueprintsjs/db` for the
table block). The editor takes its texts once, when it is created, so changing the language re-creates it from
the current schema (table positions and comments are kept).

**The theme is light or dark.** The first time it follows the system setting (`prefers-color-scheme`); after
that it is remembered (`dbschema:theme`). It switches without re-creating the graph and changes the Primer UI,
the SQL highlighting (the `day` / `night` palettes from the `formatter` project), the colour of the native
scrollbars and the graph. `@blueprintsjs/editor` has its own themes (`dark` / `light`, the `data-theme`
attribute), so the graph is switched with `editor.setTheme()` and the app needs no colours of its own (the light
theme used to be derived from the dark stylesheet; `editorTheme.js` is gone). Colours can be overridden with the
`--bpe-*` CSS variables.

**Adding a language.** You need: a dictionary in `src/i18n/translations.js` (and the language code in
`LOCALES`), message translation rules in `src/i18n/issues.js`, the dictionary of the table block in
`@blueprintsjs/db/locales` (`ru` and `uk` exist; a new language is one more file next to them) and the editor's
own dictionary (`@blueprintsjs/editor/locales` already has `ru` and `uk`); they are combined in
`src/i18n/editorText.js`. `test/i18n.test.js` checks that every key is translated and that every parse and
validation message has a translation.

> Error messages are produced in English (the tests rely on that) and translated when shown, using the
> templates in `issues.js`; a message without a template is shown as it is.

## Working on the graph

The graph is a `GraphEditor` from `@blueprintsjs/editor` in `embedded` mode with the `dbEditor()` extension; its
shortcuts and gestures are described in `docs/editor.md` of the monorepo (pan — right mouse button or `Space` +
drag, zoom — wheel, undo — `Ctrl+Z`, `Ctrl+Y`, a comment around the selection — `C`, and so on).

**A table is one `Table` block.** Add it from the palette on the left, by double-clicking / right-clicking the
canvas (search) or with the "Add table" button in the top menu.

- Every **field** is a row of the block with two pins. On the left (input) is the field name, on the right
  (output) the type and flags: `pk`, `uq` (unique), `nn` (not null), `ai` (increment).
- The block header is the table name, the note (`Note`) is under it.
- The settings of the selected block are in the panel to the right of the graph:
  - **Table name** — the name (letters, digits and `_` are allowed; anything else becomes `_`);
  - **Note** — the table description;
  - **Fields** — one field per line, the same syntax as in the DSL: `name type [pk, unique, …]`;
  - **Indexes** — one index per line: `email [unique]`, `(a, b) [name: 'idx_ab']`.

**A relation (foreign key) is a wire from the parent field to the child field.** Drag a wire from the right
pin (the type) of the referenced field (`categories.id`) to the left pin (the name) of the referencing field
(`products.category_id`). That way a wire reads as "the value goes from here to there":

- a column has exactly one reference: a new wire into the same input replaces the old one;
- one parent field can feed any number of child fields;
- to delete a relation, select the wire and press `Delete`, or `Alt`+click a pin or a wire.

With the automatic layout, parent tables end up to the left of their children.

The editor's "Problems" panel (the `⚠` button at the top) shows schema problems: unreadable lines in
`Fields`, duplicate tables and fields, indexes on missing fields, tables without a primary key. The checks the
old editor made for scripts ("no events", "not connected to an event") do not exist in the new one — the
schema is checked by the app, and the editor only adds its structural checks.

## The schema language (DSL)

A dialect of [DBML](https://dbml.dbdiagram.io/). Parsing is `src/dsl/parser.js`, writing back is
`src/dsl/serializer.js`, checks are `src/dsl/validate.js`.

```dbml
// e-commerce
Table users {
  id int [pk]
  email varchar [unique, note: 'login email, must be unique']
  name varchar
  created_at timestamp
  Note: 'Registered customers'
}

Table products {
  id int [pk]
  name varchar(120) [not null]
  price decimal(10,2) [note: 'unit price in USD']
  category_id int [ref: > categories.id]
  indexes {
    name
    (category_id, price) [name: 'idx_category_price']
  }
  Note: 'Catalog items for sale'
}

Records categories (id, name) {
  1, 'Peripherals'
  2, 'Displays'
}
```

The full example (an online shop) is in `src/dsl/sampleSchema.js` — it is the schema loaded by default.

### Tables and fields

```dbml
Table <name> {
  <field> <type> [attributes]
  indexes { … }          // optional
  Note: 'description'    // optional
}
```

Table and field names are `[A-Za-z0-9_]+`. Attributes go in square brackets, separated by commas:

| Attribute | Meaning |
|---|---|
| `pk` (or `primary key`) | primary key; several `pk` fields in a table make a composite key |
| `unique` | a unique value |
| `not null` | a required field. **Without it the field allows `NULL`** (in both SQL and Laravel) |
| `null` | an explicit "may be NULL" (which is the default anyway) |
| `increment` (or `autoincrement`) | auto-increment |
| `note: 'text'` | a column comment (`COMMENT` in SQL, `->comment()` in Laravel) |
| `ref: > table.field` | a foreign key: **this field references** `table.field` |
| `ref: < table.field` | the opposite: `table.field` references this field |

A field can reference only one other field. When parsed, `ref: <` becomes an ordinary `>` reference on the other
field (`users.id [ref: < posts.user_id]` ≡ `posts.user_id [ref: > users.id]`), so when the text is rewritten
from the graph it is written in the `>` form. A one-to-one relation (`ref: -`) is not supported — the parser
reports an error.

### Types

A type is a name with optional arguments: `varchar`, `varchar(100)`, `decimal(8,2)`. Case does not matter.

| DSL | SQL | Laravel |
|---|---|---|
| `int`, `integer` | `INT` | `integer` |
| `bigint` / `smallint` / `tinyint` | `BIGINT` / `SMALLINT` / `TINYINT` | `bigInteger` / `smallInteger` / `tinyInteger` |
| `varchar`, `varchar(n)` | `VARCHAR(255)` / `VARCHAR(n)` | `string('x')` / `string('x', n)` |
| `char`, `char(n)` | `CHAR(1)` / `CHAR(n)` | `char` |
| `text` / `mediumtext` / `longtext` | the same | `text` / `mediumText` / `longText` |
| `decimal`, `decimal(p,s)` | `DECIMAL(10,2)` / `DECIMAL(p,s)` | `decimal('x')` / `decimal('x', p, s)` |
| `float` / `double` | the same | `float` / `double` |
| `boolean`, `bool` | `TINYINT(1)` | `boolean` |
| `date` / `datetime` / `timestamp` / `time` | the same | `date` / `dateTime` / `timestamp` / `time` |
| `json` | `JSON` | `json` |
| `uuid` | `CHAR(36)` | `uuid` |
| `enum` | `VARCHAR(255)` | `string` |
| anything else | as written, upper-cased | `$table->addColumn('type', 'x')` |

The mapping table is in `src/dsl/types.js`; add a row and it appears in every export.

### Indexes

```dbml
indexes {
  email [unique]                          // one column
  (user_id, created_at)                   // composite
  (a, b) [unique, name: 'uniq_a_b']       // with settings
}
```

Settings: `unique`, `name: '…'`. Without a name an index is called `idx_<table>_<columns>`
(`uniq_…` for unique). The columns of an index must exist in the table.

### Data (`Records`)

```dbml
Records categories (id, name) {
  1, 'Peripherals'
  2, 'Displays'
}
```

Values are comma-separated, in column order: strings in single quotes (`\'` is a quote inside one), numbers,
`true` / `false`, `null`. Data goes only into the `INSERT` statements of the SQL export (it does not reach the
Laravel migrations). Blocks are emitted parent tables first, in whatever order you wrote them.

### Comments

`// until the end of the line`, anywhere except inside a quoted string.

### Grammar

```
schema    = { table | records } ;
table     = "Table" ident "{" { field | indexes | note } "}" ;
field     = ident type [ "[" attr { "," attr } "]" ] ;
type      = ident [ "(" arg { "," arg } ")" ] ;
attr      = "pk" | "unique" | "not null" | "null" | "increment"
          | "note" ":" string
          | "ref" ":" ( ">" | "<" ) ident "." ident ;
indexes   = "indexes" "{" { index } "}" ;
index     = ( ident | "(" ident { "," ident } ")" ) [ "[" iattr { "," iattr } "]" ] ;
iattr     = "unique" | "name" ":" string ;
note      = "Note" ":" string ;
records   = "Records" ident "(" ident { "," ident } ")" "{" { row } "}" ;
row       = value { "," value } ;
value     = string | number | "true" | "false" | "null" ;
```

### Errors

Parsing does not stop at an error: an unreadable line is skipped and the rest of the text is parsed on.
Errors and warnings are listed under the text (a click jumps to the line) and marked with a red line number.
What is checked: syntax, unknown attributes, duplicate tables and fields, references to missing tables and
fields, indexes on missing fields, tables without fields or without a primary key (a warning), `Records` for a
missing table or field, and rows with the wrong number of values. If the schema has errors, a warning is shown
above the export: the result may be incomplete.

## How the text and the graph are connected

The only source of truth is the **DSL text**. A schema is built from it, and the graph from the schema.

- **You type in the text** → after 250 ms the schema is compared with what the graph shows and, if it
  changed, the graph is re-created. Table positions, comment frames and zoom are kept; new tables are placed to
  the right of the others.
- **You edit the graph** (a block, a field, a wire, a name) → the graph is turned into a schema and the schema is
  written to the text. `Records` are kept; when a table is renamed its data moves with it.
- **You only move tables** or draw frames → the text is **not** rewritten.

Worth knowing: when an edit on the graph changes the schema, the text is rewritten in its canonical form and
**`//` comments and your formatting are lost**. As long as the schema on the graph is unchanged (you move
tables, draw frames), your text stays as it is.

How it is built (`src/blueprint/`, `src/App.jsx`):

| Schema | blueprintsjs graph |
|---|---|
| a table | a `db.table` node (`props`: `name`, `note`, `fields`, `indexes`) |
| a field | the node's pins: an input and an output with the id = the field name |
| `field.ref = { table, column }` | `link { type: 'db.ref', from: [parent, field], to: [child, field] }` |
| a table position | `node.pos`, stored by table name |

The node is "display-only": it has no `compile`; the schema is exported by our code, not compiled to JavaScript
by blueprintsjs. The node, its pins and its translations live in the `@blueprintsjs/db` package.

## Export

### SQL — `src/export/toSql.js`

MySQL style: identifiers in backticks, `AUTO_INCREMENT`, `COMMENT` on columns. Order: `CREATE TABLE` →
`CREATE INDEX` → `ALTER TABLE … ADD CONSTRAINT … FOREIGN KEY` → `INSERT`. Foreign keys are added after all
tables are created, so the order of tables in the text does not matter. A table note is a `-- …` comment above
`CREATE TABLE`.

It is shown formatted: the formatter and highlighter code is copied from the `formatter` project
(`src/lib/sqlFormatter.ts`, `highlightSql.ts`, `highlightTypes.ts` — they differ from the originals only by the
declaration of two types instead of an import). The dependency needed is `sql-formatter`. If the formatter could
not parse the SQL, the unformatted text is shown together with the reason. The buttons at the top right copy the
code or download `schema.sql`.

### Laravel migrations — `src/export/toLaravel.js`

Anonymous migration classes (Laravel 9+), one file per table (`2026_11_17_000000_create_users_table.php`, …);
the files have copy and download buttons. Tables are ordered so that a parent is created before its children.

| In the schema | In the migration |
|---|---|
| `id int [pk, increment]` (or `bigint`) | `$table->id()` |
| a field referencing such an `id` | `$table->foreignId('x')->constrained('table')` |
| a field referencing any other field | a column of its own type + `$table->foreign('x')->references('c')->on('t')` |
| no `not null` and not `pk` | `->nullable()` |
| `unique` / `note` | `->unique()` / `->comment('…')` |
| `indexes { … }` | `$table->index([…])` / `$table->unique([…])` |
| composite `pk` | `$table->primary([…])` |

`foreignId()` is an `unsignedBigInteger`, so it is used only for references to an auto-increment `id`; for other
references the column type matches the type of the field it references (otherwise MySQL cannot create the key).
If tables reference each other in a cycle, the foreign keys that cannot be created right away are moved to the
last migration, `…_add_foreign_keys_to_tables.php`. A table referencing itself needs no extra migration.

## Project structure

```
src/
  i18n/
    translations.js    en / ru dictionaries, plural forms, language detection
    LanguageContext.jsx · issues.js (translation of error messages) · editorText.js (graph texts)
  theme/
    ThemeModeContext.jsx   light / dark theme, remembered
  Providers.jsx        language + theme + Primer for the whole app
  dsl/
    parser.js          text → schema (+ parsing of the Fields/Indexes blocks for the graph)
    serializer.js      schema → text
    validate.js        semantic checks of the schema
    types.js           field types: DSL → SQL / Laravel
    sampleSchema.js    the example (an online shop)
  blueprint/
    convert.js         schema ⇄ blueprint, schema fingerprint, layout, graph problems
    schemaEditor.js    building the GraphEditor with @blueprintsjs/db (no React; tested in jsdom)
  export/
    toSql.js · toLaravel.js · order.js
  lib/
    sqlFormatter.ts · highlightSql.ts · highlightTypes.ts   ← from the formatter project
  components/
    TopMenu.jsx · DslEditorPanel.jsx · SchemaCanvas.jsx · ExportPanel.jsx · CodeBlock.jsx
  App.jsx              state, text ⇄ graph sync, panel layout
test/                  node:test (see below)
```

## Tests

```bash
npm test
```

`node --test` + `jsdom`: parsing and writing the DSL, checks, SQL and Laravel (including cycles and
self-references), the schema ⇄ blueprint converters, the real `GraphEditor` from `@blueprintsjs/editor` in jsdom
(field rows, wires, editing fields, renaming, undo, the palette), dictionaries and translations (completeness of
keys, plural forms, translation of every parse message), theme switching of the editor and the Russian editor.
The nodes themselves are tested in the monorepo (`packages/db/test`).

## Limitations and ideas

- The blueprintsjs editor does not let you draw a wire inside one table, so a table referencing itself
  (`parent_id int [ref: > categories.id]` inside `categories`) is written in the DSL: it is drawn on the graph,
  but it cannot be created with the mouse.
- A field name is the id of a pin. Renaming a field in the **Fields** setting removes its wire (draw it again).
  In the DSL text a field keeps its own reference, but references *to* a renamed field have to be fixed by hand
  (the editor will show an error). `Records` columns are not updated when a field is renamed on the graph — that
  also shows up as an error in the DSL.
- Not supported: `ref: -`, standalone `Ref:` and `TableGroup`, `default`, `ON DELETE/UPDATE`, the `PostgreSQL`
  SQL dialect.
- The field list of a table is edited as text (`Fields`), because the built-in `pins` editor of blueprintsjs
  knows only pin types, not column types.
- Things blueprintsjs could use: a setting editor for a list with its own columns, a way to add the app's own
  problems (today `GraphState.diagnostics` is wrapped in `schemaEditor.js`), a method to replace the graph of an
  open editor (today the editor is re-created) and an event for the end of a node drag with a "layout only
  changed" flag.
- Primer: `@primer/react` 36.x is used because 38 removed `Box` / `sx`; React is 18 because Primer 36 declares it
  as a peer dependency.
