// node test/test.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as E from '../web/engine.js';
const highs = await createRequire(import.meta.url)('../web/vendor/highs.js')();
const check = (name, f) => { f(); console.log('ok  ' + name); };
const p = o => ({ id: 'T', site: 'Head and neck', cat: 1, dose: 2, left: 5, weekend: true, twice: true, ...o });

check('one lost Thursday costs a Monday finisher 1 day and a Friday finisher 3', () => {
  assert.equal(E.extension(p({ left: 3 }), [3]), 1); // Thu, Fri, Mon -> Tue
  assert.equal(E.extension(p({ left: 7 }), [3]), 3); // ends Fri next week -> Mon
});

// The guideline's own worked examples: 35 treatments, Monday start, one week lost.
const week = [0, 1, 2, 3, 4];
check('guideline example 1: 25 left after the gap, 5 weekend days bring it back on time', () => {
  const x = p({ left: 25 });               // 25 left, the lost week was the first of 5 planned weeks
  assert.equal(E.extension(x, week), 7);
  assert.equal(E.extension(x, week, [12, 13, 19, 20, 26]), 0);
});
check('guideline example 1: 5 second visits on separate weekdays also work', () => {
  assert.equal(E.extension(p({ left: 25 }), week, [7, 9, 11, 15, 17]), 0);
});
check('guideline example 2: 10 left in the last 5 days, twice a day', () => {
  assert.equal(E.extension(p({ left: 10 }), week, [7, 8, 9, 10, 11]), 0);
});
check('guideline example 2: with the weekend, second visits only Mon, Wed, Fri', () => {
  assert.equal(E.extension(p({ left: 10 }), week, [5, 6, 7, 9, 11]), 0);
});
check('guideline example 3: last week lost, +7 days; Saturday to Wednesday +5', () => {
  assert.equal(E.extension(p({ left: 5 }), week), 7);
  assert.equal(E.extension(p({ left: 5 }), week, [5, 6]), 5);
});

check('no second visit above 2.2 Gy, no weekend for those who cannot come', () => {
  const s = E.makeSlots([3], { saturday: 1, sunday: 1, evening: 1, weeks: 2 });
  assert.ok(E.catchUpDays(p({ left: 9, dose: 2.67 }), [3], s).every(d => !E.isWeekday(d)));
  assert.ok(E.catchUpDays(p({ left: 9, weekend: false }), [3], s).every(E.isWeekday));
});

function legal(ps, closed, slots, plan) {
  const used = {};
  ps.forEach((x, i) => {
    const ok = E.catchUpDays(x, closed, slots);
    assert.equal(new Set(plan[i]).size, plan[i].length);
    for (const d of plan[i]) {
      assert.ok(ok.includes(d)); used[d] = (used[d] ?? 0) + 1;
      if (E.isWeekday(d)) assert.ok(!plan[i].some(e => e === d + 1 && E.isWeekday(e)), 'two double days in a row');
    }
  });
  for (const d in used) assert.ok(used[d] <= slots[d], 'too many on day ' + d);
}
const key = s => [s.over[1], s.over[2], s.over[3], 6 * s.days[1] + 2 * s.days[2] + s.days[3]];
const less = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i]; return false; };

// Independent check: try every possible plan on small lists.
function everyPlan(ps, closed, slots) {
  let best = null; const left = { ...slots }, plan = ps.map(() => []);
  const options = ps.map(x => { const d = E.catchUpDays(x, closed, slots), out = [[]];
    for (const day of d) for (const s of [...out]) if (s.length < closed.length && !(E.isWeekday(day) && s.includes(day - 1) && E.isWeekday(day - 1))) out.push([...s, day]);
    return out; });
  (function go(i) {
    if (i === ps.length) { const k = key(E.score(ps, closed, plan)); if (!best || less(k, best)) best = k; return; }
    for (const o of options[i]) { if (o.some(d => left[d] < 1)) continue;
      o.forEach(d => left[d]--); plan[i] = o; go(i + 1); o.forEach(d => left[d]++); }
    plan[i] = [];
  })(0);
  return best;
}
check('solver matches trying every plan on 300 small clinics', () => {
  for (let s = 0; s < 300; s++) {
    const r = E.random(s + 900), closed = [[3], [4], [1], [3, 4], [0, 1]][s % 5];
    const ps = E.madeUpPatients(4, s).map(x => ({ ...x, left: Math.min(x.left, 1 + Math.floor(r() * 7)) }));
    const slots = E.makeSlots(closed, { saturday: 1 + (s % 2), sunday: s % 3 ? 0 : 1, evening: s % 4 ? 1 : 0, weeks: 1 });
    const plan = E.solve(highs, ps, closed, slots); legal(ps, closed, slots, plan);
    assert.deepEqual(key(E.score(ps, closed, plan)), everyPlan(ps, closed, slots), 'clinic ' + s);
  }
});
check('plans are legal and never worse than any simple rule on 60 full clinics', () => {
  for (let s = 0; s < 60; s++) {
    const closed = [[3], [3, 4], [1], [0, 1, 2]][s % 4], ps = E.madeUpPatients(60, 5000 + s);
    if (s % 3 === 0) ps.forEach((x, i) => { if (i % 5 === 0) x.missed = closed.slice(1); });
    const slots = E.makeSlots(closed, { saturday: 8, sunday: s % 2 ? 0 : 3, evening: 2, weeks: 2 });
    const k = key(E.score(ps, closed, E.solve(highs, ps, closed, slots)));
    for (const [name, rule] of Object.entries(E.RULES)) {
      const plan = rule(ps, closed, slots); legal(ps, closed, slots, plan);
      assert.ok(!less(key(E.score(ps, closed, plan)), k), name + ' beat the solver on ' + s);
    }
  }
});
