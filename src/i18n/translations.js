// UI texts. Keys are flat; `%s` is replaced by the arguments in order (same convention as
// blueprintsjs). A value that is an object holds plural forms (see `plural`).
//
// The texts of the graph editor itself come from blueprintsjs's own ru dictionary plus
// ./editorText.js; error messages of the DSL are translated in ./issues.js.

export const LOCALES = ['en', 'ru'];

export const dictionaries = {
  en: {
    'app.title': 'DB Schema Designer',
    'app.tables': { one: 'table', other: 'tables' },

    'menu.addTable': 'Add table',
    'menu.open': 'Open a .dbml / .txt schema',
    'menu.openAria': 'Open schema file',
    'menu.download': 'Download the schema as .dbml',
    'menu.downloadAria': 'Download schema',
    'menu.example': 'Replace everything with the example schema',
    'menu.exampleAria': 'Load the example schema',
    'menu.toLight': 'Switch to the light theme',
    'menu.toDark': 'Switch to the dark theme',
    'menu.language': 'Language',

    'dsl.title': 'Schema DSL',
    'dsl.valid': 'Valid',
    'dsl.errors': { one: 'error', other: 'errors' },
    'dsl.warnings': { one: 'warning', other: 'warnings' },
    'dsl.line': 'Line %s: ',

    'export.title': 'Export',
    'export.format': 'Export format',
    'export.sql': 'SQL',
    'export.laravel': 'Laravel migrations',
    'export.hasErrors': 'The schema has errors: the export may be incomplete.',
    'export.formatError': 'The formatter could not read this SQL (%s). Showing it unformatted.',
    'export.noTables': 'No tables yet.',
    'export.foreignKeys': 'foreign keys',

    'code.copy': 'Copy',
    'code.copied': 'Copied!',
    'code.copyAria': 'Copy code',
    'code.download': 'Download %s',
    'code.downloadAria': 'Download file',
  },

  ru: {
    'app.title': 'Конструктор схем БД',
    'app.tables': { one: 'таблица', few: 'таблицы', many: 'таблиц', other: 'таблицы' },

    'menu.addTable': 'Добавить таблицу',
    'menu.open': 'Открыть схему из файла .dbml / .txt',
    'menu.openAria': 'Открыть файл схемы',
    'menu.download': 'Скачать схему как .dbml',
    'menu.downloadAria': 'Скачать схему',
    'menu.example': 'Заменить всё примером схемы',
    'menu.exampleAria': 'Загрузить пример схемы',
    'menu.toLight': 'Включить светлую тему',
    'menu.toDark': 'Включить тёмную тему',
    'menu.language': 'Язык',

    'dsl.title': 'Язык схемы (DSL)',
    'dsl.valid': 'Без ошибок',
    'dsl.errors': { one: 'ошибка', few: 'ошибки', many: 'ошибок', other: 'ошибки' },
    'dsl.warnings': { one: 'предупреждение', few: 'предупреждения', many: 'предупреждений', other: 'предупреждения' },
    'dsl.line': 'Строка %s: ',

    'export.title': 'Экспорт',
    'export.format': 'Формат экспорта',
    'export.sql': 'SQL',
    'export.laravel': 'Миграции Laravel',
    'export.hasErrors': 'В схеме есть ошибки: экспорт может быть неполным.',
    'export.formatError': 'Форматтер не смог разобрать этот SQL (%s). Показан без форматирования.',
    'export.noTables': 'Таблиц пока нет.',
    'export.foreignKeys': 'внешние ключи',

    'code.copy': 'Копировать',
    'code.copied': 'Скопировано!',
    'code.copyAria': 'Копировать код',
    'code.download': 'Скачать %s',
    'code.downloadAria': 'Скачать файл',
  },
};

/** Russian for a Russian browser, English otherwise. */
export function detectLocale() {
  const lang = (typeof navigator !== 'undefined' && navigator.language) || '';
  return lang.toLowerCase().startsWith('ru') ? 'ru' : 'en';
}

export function translate(locale, key, ...args) {
  const value = dictionaries[locale]?.[key] ?? dictionaries.en[key];
  if (typeof value !== 'string') return key;
  let i = 0;
  return value.replace(/%s/g, () => String(args[i++] ?? ''));
}

/** "5 tables" / "5 таблиц": the number followed by the right plural form of `key`. */
export function plural(locale, key, n) {
  const forms = dictionaries[locale]?.[key] ?? dictionaries.en[key];
  if (!forms || typeof forms === 'string') return `${n} ${key}`;
  const form = forms[new Intl.PluralRules(locale).select(n)] ?? forms.other;
  return `${n} ${form}`;
}
