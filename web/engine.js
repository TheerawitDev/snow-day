// Snow Day engine. No page code here, so the tests and the experiment use the same file.
//
// Days are whole numbers. Day 0 is the Monday of the storm week, so day 5 is that Saturday.
// A patient is { id, site, cat, left, dose, weekend, twice, missed? }
//   left    treatments still to give, counted from the first storm day
//   dose    Gy per treatment
//   weekend can come on a weekend, twice: can come twice in one day
//   missed  days this patient missed; leave it out to use the clinic's closed days

// Tumour groups from the Royal College of Radiologists, 4th edition (2019), pages 12-13.
export const SITES = {
  'Head and neck': 1, 'Lung': 1, 'Cervix': 1, 'Oesophagus': 1, 'Anus': 1,
  'Breast': 2, 'Prostate': 2, 'Bladder': 2,
  'Pain or symptom relief': 3,
};
// Longest acceptable extension in days. Groups 1 and 2: the audit standard. Group 3: when to consider action.
export const LIMIT = { 1: 2, 2: 2, 3: 7 };
// Page 17: twice a day is not recommended well above 2.2 Gy per treatment.
export const MAX_TWICE_DOSE = 2.2;

const mod = d => ((d % 7) + 7) % 7;
export const isWeekday = d => mod(d) < 5;
const missedBy = (p, closed) => p.missed ?? closed;
const firstDay = closed => Math.min(...closed);

// The day the course ends. extras lists the days with one added treatment.
export function finishDay(p, start, missed, extras = []) {
  let left = p.left, d = start - 1;
  while (left > 0) {
    d++;
    if (isWeekday(d) && !missed.includes(d)) left--;
    if (left > 0 && extras.includes(d)) left--;
  }
  return d;
}

export const planned = (p, closed) => finishDay(p, firstDay(closed), []);
export const extension = (p, closed, extras = []) =>
  finishDay(p, firstDay(closed), missedBy(p, closed), extras) - planned(p, closed);

// Days on which this patient could have an added treatment.
export function catchUpDays(p, closed, slots) {
  const missed = missedBy(p, closed);
  if (!missed.length) return [];
  const last = finishDay(p, firstDay(closed), missed), out = [];
  for (let d = Math.min(...missed) + 1; d <= last; d++) {
    if (!(slots[d] > 0) || closed.includes(d) || missed.includes(d)) continue;
    if (isWeekday(d) ? p.twice && p.dose <= MAX_TWICE_DOSE : p.weekend) out.push(d);
  }
  return out;
}

// Page 27: days with two treatments should not be consecutive.
const clashes = (extras, d) => isWeekday(d) && extras.some(e => isWeekday(e) && Math.abs(e - d) === 1);

// Added places per day: the same number every weekend day and every weekday evening, for some weeks.
export function makeSlots(closed, { saturday, sunday, evening, weeks }) {
  const slots = {}, end = Math.floor(Math.max(...closed) / 7) * 7 + 7 * weeks + 7;
  for (let d = firstDay(closed) + 1; d < end; d++)
    if (!closed.includes(d)) slots[d] = mod(d) === 5 ? saturday : mod(d) === 6 ? sunday : evening;
  return slots;
}

// Simple rules: go down a list and give each patient the earliest places until they are back on time.
export function inOrder(patients, order, closed, slots) {
  const left = { ...slots }, plan = patients.map(() => []);
  for (const i of order) {
    const p = patients[i], days = catchUpDays(p, closed, slots);
    while (extension(p, closed, plan[i]) > 0) {
      const end = finishDay(p, firstDay(closed), missedBy(p, closed), plan[i]);
      const d = days.find(d => left[d] > 0 && d <= end && !plan[i].includes(d) && !clashes(plan[i], d));
      if (d === undefined) break;
      plan[i].push(d); left[d]--;
    }
    // Places that did not bring the finish forward go back to the pool.
    for (const d of [...plan[i]]) {
      const without = plan[i].filter(x => x !== d);
      if (extension(p, closed, without) === extension(p, closed, plan[i])) { plan[i] = without; left[d]++; }
    }
  }
  return plan;
}

export const RULES = {
  none: ps => ps.map(() => []),
  calls: (ps, c, s) => inOrder(ps, ps.map((_, i) => i), c, s),
  group: (ps, c, s) => inOrder(ps, ps.map((_, i) => i).sort((a, b) => ps[a].cat - ps[b].cat || a - b), c, s),
  // A careful planner: urgent group first, then whoever is over the limit, then whoever ends soonest.
  careful: (ps, c, s) => inOrder(ps, ps.map((_, i) => i).sort((a, b) => ps[a].cat - ps[b].cat
    || (extension(ps[b], c) > LIMIT[ps[b].cat]) - (extension(ps[a], c) > LIMIT[ps[a].cat])
    || ps[a].left - ps[b].left || a - b), c, s),
};

export function score(patients, closed, plan) {
  const over = { 1: 0, 2: 0, 3: 0 }, days = { 1: 0, 2: 0, 3: 0 };
  patients.forEach((p, i) => {
    const e = extension(p, closed, plan[i]);
    if (e > LIMIT[p.cat]) over[p.cat]++;
    days[p.cat] += e;
  });
  return { over, days, late: over[1] + over[2] + over[3], used: plan.reduce((n, x) => n + x.length, 0) };
}

// The exact answer, as a mixed-integer programme solved four times, each step keeping the one before:
//   1 fewest group 1 patients over the limit   2 fewest group 2   3 fewest group 3
//   4 fewest added days (group 1 counts 6, group 2 counts 2, group 3 counts 1), then fewest places used
export function solve(highs, patients, closed, slots) {
  const z = [], x = [], rows = [], bySlot = {};
  patients.forEach((p, i) => {
    const missed = missedBy(p, closed), start = firstDay(closed);
    const plan = planned(p, closed), last = finishDay(p, start, missed), days = catchUpDays(p, closed, slots);
    if (last === plan) return;
    const pick = [];
    for (let end = plan; end <= last; end++) {
      let given = 0;
      for (let d = start; d <= end; d++) if (isWeekday(d) && !missed.includes(d)) given++;
      const need = Math.max(p.left - given, 0), usable = days.filter(d => d <= end);
      if (usable.length < need) continue;
      const name = `z${i}_${end}`;
      z.push({ name, cat: p.cat, late: end - plan }); pick.push(name);
      if (need) rows.push(`${usable.map(d => `x${i}_${d}`).join(' + ')} - ${need} ${name} >= 0`);
    }
    rows.push(`${pick.join(' + ')} = 1`);
    for (const d of days) {
      x.push(`x${i}_${d}`); (bySlot[d] ??= []).push(`x${i}_${d}`);
      if (isWeekday(d) && isWeekday(d + 1) && days.includes(d + 1)) rows.push(`x${i}_${d} + x${i}_${d + 1} <= 1`);
    }
  });
  const plan = patients.map(() => []);
  if (!z.length) return plan;
  for (const d in bySlot) rows.push(`${bySlot[d].join(' + ')} <= ${slots[d]}`);
  const vars = [...z.map(v => v.name), ...x];
  const run = objective => {
    const text = `Minimize\n obj: ${objective}\nSubject To\n${rows.map((r, n) => ` c${n}: ${r}`).join('\n')}\nBinary\n ${vars.join('\n ')}\nEnd`;
    const s = highs.solve(text, { mip_rel_gap: 0, mip_abs_gap: 1e-6 });
    if (s.Status !== 'Optimal') throw new Error('Solver: ' + s.Status);
    return s;
  };
  for (const cat of [1, 2, 3]) {
    const over = z.filter(v => v.cat === cat && v.late > LIMIT[cat]).map(v => v.name);
    if (over.length) rows.push(`${over.join(' + ')} <= ${Math.round(run(over.join(' + ')).ObjectiveValue)}`);
  }
  const weight = { 1: 600, 2: 200, 3: 100 };
  const s = run([...z.filter(v => v.late).map(v => `${weight[v.cat] * v.late} ${v.name}`), ...x].join(' + ') || z[0].name);
  for (const name of x) if (s.Columns[name].Primal > .5) {
    const [i, d] = name.slice(1).split('_').map(Number); plan[i].push(d);
  }
  return plan.map(e => e.sort((a, b) => a - b));
}

// Repeatable made-up patient lists. The mix is our assumption, not data from a clinic.
export function random(seed) {
  return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const MIX = [ // site, treatments in the course, Gy each, share of new patients
  ['Head and neck', 35, 2, .12], ['Lung', 30, 2, .06], ['Lung', 20, 2.75, .10], ['Cervix', 25, 1.8, .05],
  ['Oesophagus', 25, 2, .05], ['Anus', 28, 1.8, .02], ['Breast', 15, 2.67, .28], ['Prostate', 20, 3, .14],
  ['Bladder', 32, 2, .03], ['Pain or symptom relief', 5, 4, .10], ['Pain or symptom relief', 10, 3, .05]];
export function madeUpPatients(n, seed) {
  const r = random(seed), on = MIX.map(m => m[1] * m[3]), total = on.reduce((a, b) => a + b);
  return Array.from({ length: n }, (_, i) => {
    let t = r() * total, k = 0; while (k < on.length - 1 && (t -= on[k]) > 0) k++;
    const [site, course, dose] = MIX[k];
    return { id: 'P' + String(i + 1).padStart(2, '0'), site, cat: SITES[site], dose,
      left: 1 + Math.floor(r() * course), weekend: r() < .7, twice: r() < .7 };
  });
}
