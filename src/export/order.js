// Tables ordered so that a referenced table comes before the tables that reference it
// (used for Laravel migrations and for INSERT order). Cycles do not throw: the order
// falls back to declaration order inside the cycle.

export function sortTablesByRefs(tables) {
  const byName = new Map();
  for (const t of tables) if (!byName.has(t.name)) byName.set(t.name, t);
  const done = new Set();
  const visiting = new Set();
  const out = [];
  const visit = (table) => {
    if (done.has(table) || visiting.has(table)) return;
    visiting.add(table);
    for (const field of table.fields) {
      const parent = field.ref && field.ref.table !== table.name ? byName.get(field.ref.table) : null;
      if (parent) visit(parent);
    }
    visiting.delete(table);
    done.add(table);
    out.push(table);
  };
  tables.forEach(visit);
  return out;
}
