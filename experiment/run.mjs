// node experiment/run.mjs   Made-up clinics, not real patients. Settings were fixed before this run.
// 1,000 clinics, 70 patients each. Five kinds of closure, four levels of catch-up places, 50 clinics for each pair.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import * as E from '../web/engine.js';
const highs = await createRequire(import.meta.url)('../web/vendor/highs.js')();
const closures = { Tue: [1], Thu: [3], Fri: [4], 'Mon-Tue': [0, 1], 'Thu-Fri': [3, 4] };
const places = { none_at_weekend: [0, 3], small: [6, 2], medium: [10, 3], large: [14, 4] };
const rows = []; let seed = 20270106, slow = 0;
for (const [when, closed] of Object.entries(closures)) for (const [size, [saturday, evening]] of Object.entries(places))
  for (let k = 0; k < 50; k++) {
    const ps = E.madeUpPatients(70, seed++), slots = E.makeSlots(closed, { saturday, sunday: 0, evening, weeks: 2 });
    const row = { when, size, seed: seed - 1 };
    for (const [name, rule] of Object.entries(E.RULES)) row[name] = E.score(ps, closed, rule(ps, closed, slots));
    const t = performance.now(); row.snowday = E.score(ps, closed, E.solve(highs, ps, closed, slots));
    slow = Math.max(slow, performance.now() - t); rows.push(row);
  }
const names = ['none', 'calls', 'group', 'careful', 'snowday'];
const sum = (r, f) => r.reduce((a, x) => a + f(x), 0);
const table = r => names.map(n => ({ method: n, group1_over: sum(r, x => x[n].over[1]) / r.length, group2_over: sum(r, x => x[n].over[2]) / r.length,
  all_over: sum(r, x => x[n].late) / r.length, group1_days: sum(r, x => x[n].days[1]) / r.length, places: sum(r, x => x[n].used) / r.length }));
const versus = n => ({ fewer_over: rows.filter(x => x.snowday.late < x[n].late).length, same: rows.filter(x => x.snowday.late === x[n].late).length,
  more_over: rows.filter(x => x.snowday.late > x[n].late).length, fewer_group1: rows.filter(x => x.snowday.over[1] < x[n].over[1]).length });
const out = { clinics: rows.length, slowest_solve_ms: Math.round(slow), all: table(rows), versus: { calls: versus('calls'), group: versus('group'), careful: versus('careful') },
  by: Object.fromEntries([...Object.keys(closures).map(w => [w, table(rows.filter(x => x.when === w))]), ...Object.keys(places).map(s => [s, table(rows.filter(x => x.size === s))])]) };
writeFileSync(new URL('results.json', import.meta.url), JSON.stringify(out, null, 1));
console.table(out.all); console.log(out.versus, out.slowest_solve_ms);
for (const k in out.by) console.log(k, out.by[k].map(t => `${t.method} ${t.group1_over.toFixed(2)}/${t.group2_over.toFixed(2)}`).join('  '));
