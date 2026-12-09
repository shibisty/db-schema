// Central mapping between DSL field types, SQL column types and Laravel
// Blueprint column methods. Add a type here and every exporter picks it up.
//
// A DSL type is a base name with optional arguments: `varchar`, `varchar(100)`,
// `decimal(8,2)`. Base names are case-insensitive.

export function splitType(type) {
  const text = String(type || '').trim();
  const m = text.match(/^([A-Za-z_]\w*)\s*(?:\(([^)]*)\))?$/);
  if (!m) return { base: text.toLowerCase(), args: [] };
  return {
    base: m[1].toLowerCase(),
    args: m[2] ? m[2].split(',').map((s) => s.trim()).filter(Boolean) : [],
  };
}

// sql:      SQL type name
// defaults: arguments used when the DSL gives none
// laravel:  Blueprint method; `args` says which DSL arguments it accepts
export const TYPES = {
  int: { sql: 'INT', laravel: 'integer' },
  integer: { sql: 'INT', laravel: 'integer' },
  bigint: { sql: 'BIGINT', laravel: 'bigInteger' },
  smallint: { sql: 'SMALLINT', laravel: 'smallInteger' },
  tinyint: { sql: 'TINYINT', laravel: 'tinyInteger' },
  varchar: { sql: 'VARCHAR', defaults: ['255'], laravel: 'string', args: 1 },
  char: { sql: 'CHAR', defaults: ['1'], laravel: 'char', args: 1 },
  text: { sql: 'TEXT', laravel: 'text' },
  mediumtext: { sql: 'MEDIUMTEXT', laravel: 'mediumText' },
  longtext: { sql: 'LONGTEXT', laravel: 'longText' },
  decimal: { sql: 'DECIMAL', defaults: ['10', '2'], laravel: 'decimal', args: 2 },
  float: { sql: 'FLOAT', laravel: 'float' },
  double: { sql: 'DOUBLE', laravel: 'double' },
  boolean: { sql: 'TINYINT(1)', laravel: 'boolean' },
  bool: { sql: 'TINYINT(1)', laravel: 'boolean' },
  date: { sql: 'DATE', laravel: 'date' },
  datetime: { sql: 'DATETIME', laravel: 'dateTime' },
  timestamp: { sql: 'TIMESTAMP', laravel: 'timestamp' },
  time: { sql: 'TIME', laravel: 'time' },
  json: { sql: 'JSON', laravel: 'json' },
  uuid: { sql: 'CHAR(36)', laravel: 'uuid' },
  enum: { sql: 'VARCHAR(255)', laravel: 'string' },
};

export function isKnownType(type) {
  return splitType(type).base in TYPES;
}

/** SQL column type, e.g. `varchar(100)` -> `VARCHAR(100)`, `decimal` -> `DECIMAL(10,2)`. */
export function sqlType(type) {
  const { base, args } = splitType(type);
  const def = TYPES[base];
  if (!def) return String(type).trim().toUpperCase();
  if (def.sql.includes('(')) return def.sql;
  const a = args.length ? args : def.defaults || [];
  return a.length ? `${def.sql}(${a.join(',')})` : def.sql;
}

/**
 * Laravel column: `{ method, args }` (args are numbers/strings placed after the column name),
 * or `{ custom: 'rawtype' }` for a type Laravel has no method for.
 */
export function laravelColumn(type) {
  const { base, args } = splitType(type);
  const def = TYPES[base];
  if (!def) return { custom: String(type).trim() };
  const take = def.args ? args.slice(0, def.args).filter((a) => /^\d+$/.test(a)).map(Number) : [];
  return { method: def.laravel, args: take };
}

/** Whether a type is an integer type (candidates for `$table->id()` / `foreignId()`). */
export function isIntegerType(type) {
  return ['int', 'integer', 'bigint'].includes(splitType(type).base);
}
