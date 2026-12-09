// Translation of the messages produced by the DSL parser, the schema validator and the
// graph's problem list. They are generated in English (tests and logs rely on that), so the
// UI translates them by pattern. A message nothing matches is shown as it is.

const RU = [
  // parser
  [/^Invalid ref "([\s\S]*)", expected: ref: > table\.column$/, (m) => `Неверная ссылка «${m[1]}», нужно: ref: > таблица.поле`],
  [/^Unknown attribute "([\s\S]*)"$/, (m) => `Неизвестный атрибут «${m[1]}»`],
  [/^A field can have only one ref$/, () => 'У поля может быть только одна ссылка (ref)'],
  [/^Cannot parse field: "([\s\S]*)" \(expected: name type \[attributes\]\)$/, (m) => `Не удалось разобрать поле «${m[1]}» (ожидается: имя тип [атрибуты])`],
  [
    /^"([\s\S]*)": references are wires between fields \(or ref: in the DSL panel\), remove "ref:" here$/,
    (m) => `«${m[1]}»: ссылки задаются проводами между полями (или через ref: в тексте DSL), уберите здесь «ref:»`,
  ],
  [
    /^Cannot parse index: "([\s\S]*)" \(expected: column {2}or {2}\(a, b\) \[unique, name: 'x'\]\)$/,
    (m) => `Не удалось разобрать индекс «${m[1]}» (ожидается: поле  или  (a, b) [unique, name: 'x'])`,
  ],
  [/^Index without columns: "([\s\S]*)"$/, (m) => `Индекс без полей: «${m[1]}»`],
  [/^Unknown index attribute "([\s\S]*)"$/, (m) => `Неизвестный атрибут индекса «${m[1]}»`],
  [/^Reference direction "-" is not supported, use ">" \(many-to-one\) or "<"$/, () => 'Направление ссылки «-» не поддерживается, используйте «>» (многие к одному) или «<»'],
  [/^Unknown reference target (\S+)$/, (m) => `Неизвестная цель ссылки ${m[1]}`],
  [/^(\S+) already has a reference$/, (m) => `У ${m[1]} уже есть ссылка`],
  [/^Expected "\{" after Table (\S+)$/, (m) => `Ожидается «{» после Table ${m[1]}`],
  [/^Table (\S+) is not closed \(missing "\}"\)$/, (m) => `Таблица ${m[1]} не закрыта (нет «}»)`],
  [/^Expected "\{" after Records (\S+)\(\.\.\.\)$/, (m) => `Ожидается «{» после Records ${m[1]}(...)`],
  [/^Records (\S+) is not closed \(missing "\}"\)$/, (m) => `Records ${m[1]} не закрыт (нет «}»)`],
  [/^Unrecognized statement: "([\s\S]*)"$/, (m) => `Нераспознанная конструкция: «${m[1]}»`],
  // validator
  [/^Duplicate table "([\s\S]*)"$/, (m) => `Повторяющаяся таблица «${m[1]}»`],
  [/^Duplicate field "([\s\S]*)"$/, (m) => `Повторяющееся поле «${m[1]}»`],
  [/^Table "([\s\S]*)" has no fields$/, (m) => `В таблице «${m[1]}» нет полей`],
  [/^Table "([\s\S]*)" has no primary key$/, (m) => `В таблице «${m[1]}» нет первичного ключа`],
  [/^(\S+) references unknown table "([\s\S]*)"$/, (m) => `${m[1]} ссылается на несуществующую таблицу «${m[2]}»`],
  [/^(\S+) references unknown field (\S+)$/, (m) => `${m[1]} ссылается на несуществующее поле ${m[2]}`],
  [/^Index on unknown field "([\s\S]*)"$/, (m) => `Индекс по несуществующему полю «${m[1]}»`],
  [/^Records for unknown table "([\s\S]*)"$/, (m) => `Records для несуществующей таблицы «${m[1]}»`],
  [/^Records for (\S+): unknown field "([\s\S]*)"$/, (m) => `Records для ${m[1]}: несуществующее поле «${m[2]}»`],
  [/^Records for (\S+): (\d+) values, (\d+) columns$/, (m) => `Records для ${m[1]}: значений ${m[2]}, столбцов ${m[3]}`],
];

const WHERE = { fields: 'поля', indexes: 'индексы' };

/** `message` in `locale` ('en' returns it unchanged). */
export function translateIssue(message, locale) {
  if (locale !== 'ru') return message;
  // problems of the graph: "<table>, fields|indexes, line N: <message>"
  const wrapped = message.match(/^(\w+), (fields|indexes), line (\d+): ([\s\S]*)$/);
  if (wrapped) return `${wrapped[1]}, ${WHERE[wrapped[2]]}, строка ${wrapped[3]}: ${translateIssue(wrapped[4], locale)}`;
  for (const [pattern, build] of RU) {
    const m = message.match(pattern);
    if (m) return build(m);
  }
  return message;
}
