import * as E from './engine.js';
import { TESTED } from './tested.js';

const $ = q => document.querySelector(q);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const DAY = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const GROUP = { 1: ['Fast-growing cancers, treated to cure', 'limit 2 days'],
  2: ['Slower-growing cancers, treated to cure', 'limit 2 days'], 3: ['Relief of symptoms', 'limit 7 days'] };
const WEEKS = 2; // catch-up places run on the first Saturday and the two after it
const START = { seed: 234, n: 24, closed: [3, 4], sat: 5, eve: 1 };

const example = () => E.madeUpPatients(START.n, START.seed);
let S = { patients: example(), closed: [...START.closed], sat: START.sat, eve: START.eve, rule: 'calls', own: false };
let highs, plans = {}, changed = true;

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const people = n => n === 1 ? '1 patient' : `${n} patients`;
const when = d => { const w = Math.floor(d / 7); return DAY[d % 7] + (w === 0 ? ', storm week' : `, week ${w + 1}`); };
const slots = () => E.makeSlots(S.closed, { saturday: S.sat, sunday: 0, evening: S.eve, weeks: WEEKS });

function work() {
  plans = {}; $('#error').hidden = true;
  if (!S.closed.length) return;
  const s = slots();
  for (const r of ['none', 'calls', 'careful']) plans[r] = E.RULES[r](S.patients, S.closed, s);
  if (highs === undefined) { plans.snowday = plans.careful; return; } // still loading
  try {
    if (!highs) throw new Error('not loaded');
    plans.snowday = E.solve(highs, S.patients, S.closed, s);
  } catch (e) {
    console.error(e); plans.snowday = plans.careful;
    $('#error').textContent = 'The exact solver did not start, so this plan uses a simpler rule: fast-growing cancers first, then whoever is over the limit. Reload the page to try again.';
    $('#error').hidden = false;
  }
}

// Every treatment of one patient: { day, kind } where kind is done, t, m (missed), c (catch-up), o (after the planned last day)
function course(p, extras) {
  const missed = p.missed ?? S.closed, first = Math.min(...S.closed), end = E.planned(p, S.closed), last = E.finishDay(p, first, missed, extras), out = [];
  for (let d = 0; d < first; d++) if (E.isWeekday(d)) out.push({ day: d, kind: 'done' });
  for (let d = first; d <= Math.max(end, last); d++) {
    if (E.isWeekday(d) && missed.includes(d)) { if (d <= end) out.push({ day: d, kind: 'm' }); }
    else if (E.isWeekday(d) && d <= last) out.push({ day: d, kind: d > end ? 'o' : 't' });
    if (extras.includes(d)) out.push({ day: d, kind: 'c' });
  }
  return { out, end, last };
}

function draw() {
  $('#closed').innerHTML = DAY.slice(0, 5).map((d, i) => `<button type="button" data-d="${i}" aria-pressed="${S.closed.includes(i)}" aria-label="${d}">${d.slice(0, 3)}</button>`).join('');
  document.querySelectorAll('[data-rule]').forEach(b => b.setAttribute('aria-pressed', b.dataset.rule === S.rule));
  if (!S.closed.length) {
    $('#result').textContent = 'Choose at least one day the clinic was closed.';
    $('#board').innerHTML = $('#list').innerHTML = $('#note').innerHTML = ''; return;
  }
  const plan = plans[S.rule], score = E.score(S.patients, S.closed, plan), calls = E.score(S.patients, S.closed, plans.calls), best = E.score(S.patients, S.closed, plans.snowday);
  const total = S.patients.length;
  let small;
  if (S.rule === 'none') small = 'Every missed treatment goes on the end of the course.';
  else if (S.rule === 'calls') small = `${plural(score.used, 'catch-up visit')} given in the order people are listed. ` + (best.late < score.late ? 'The same places could do more.' : '');
  else {
    const d = calls.late - best.late;
    small = `${plural(score.used, 'catch-up visit')}. ` + (d > 0 ? `${d} fewer ${d === 1 ? 'patient' : 'patients'} over the limit than first to call, with the same places on offer.` : 'First to call does equally well here on this count.');
  }
  $('#result').innerHTML = `${score.late === 0 ? 'Everyone finishes within the limit.' : `${score.late} of ${people(total)} ${score.late === 1 ? 'runs' : 'run'} over the limit${score.over[1] ? `, ${score.over[1] === score.late ? (score.late === 1 ? 'a fast-growing cancer' : 'all with fast-growing cancers') : score.over[1] + ' with a fast-growing cancer'}` : ''}.`}<small>${small}</small>`;

  // One scale for all three choices, so the rows can be compared.
  const lastDay = Math.max(...S.patients.map((p, i) => course(p, plans.none[i]).last), 13), cols = Math.min((Math.floor(lastDay / 7) + 1) * 7, 70);
  const cell = parseFloat(getComputedStyle($('#board')).getPropertyValue('--cell')), r = cell * .34, X = d => (d + .5) * cell, H = 24;
  let html = S.closed.map(d => `<div class="snow" style="left:calc(var(--name) + ${d * cell}px);width:${cell}px"></div>`).join('');
  html += `<svg class="scale" width="${cols * cell}" height="42" aria-hidden="true">` + Array.from({ length: cols }, (_, d) =>
    (d % 7 === 0 ? `<text x="${d * cell + 3}" y="15" font-size="13.5" font-weight="600" fill="#17303d">${d === 0 ? 'Storm week' : 'Week ' + (d / 7 + 1)}</text>` : '')
    + `<text x="${X(d)}" y="36" text-anchor="middle" font-size="12" fill="${d % 7 > 4 ? '#6d8591' : '#17303d'}">${DAY[d % 7][0]}</text>`).join('') + '</svg>';
  for (const cat of [1, 2, 3]) {
    const list = S.patients.map((p, i) => ({ p, i })).filter(x => x.p.cat === cat).sort((a, b) => a.p.left - b.p.left);
    if (!list.length) continue;
    html += `<h3>${GROUP[cat][0]} <span>${GROUP[cat][1]}</span></h3>`;
    for (const { p, i } of list) {
      const c = course(p, plan[i]), late = c.last - c.end, over = late > E.LIMIT[p.cat];
      const dots = c.out.filter(x => x.day < cols).map(x => {
        const two = x.kind === 'c' && E.isWeekday(x.day);
        const pair = plan[i].includes(x.day) && E.isWeekday(x.day);
        return `<circle class="${x.kind}" cx="${X(x.day)}" cy="${H / 2 + (pair ? (two ? -1 : 1) * 5.4 : 0)}" r="${pair ? Math.min(r, 4.9) : x.kind === 'c' ? r * 1.18 : r}"/>`;
      }).join('');
      const text = late === 0 ? 'on time' : `${late} ${late === 1 ? 'day' : 'days'} late`;
      html += `<button type="button" class="row${over ? ' over' : ''}" data-i="${i}" aria-label="${esc(p.id)}, ${esc(p.site)}, ${text}${over ? ', over the limit' : ''}. Show details"><span><b>${esc(p.id)}</b> ${esc(p.site)}</span>`
        + `<svg class="${changed ? '' : 'pop'}" width="${cols * cell}" height="${H}" aria-hidden="true"><rect x="${(c.end + 1) * cell - 1.5}" y="2" width="3" height="${H - 4}" fill="#17303d"/>${dots}</svg><span class="end">${text}</span></button>`;
    }
  }
  const board = $('#board'); board.style.setProperty('--cols', cols);
  if (!changed) html = html.replaceAll('class="snow"', 'class="snow" data-still');
  board.innerHTML = html; board.querySelectorAll('[data-still]').forEach(e => e.style.animation = 'none');
  $('#note').innerHTML = (S.own ? '' : 'The patients are made up. This example was chosen because the two ways differ a lot. “Is it better?” below shows the average. ')
    + (S.rule === 'snowday' && highs ? 'With these places, no other plan leaves fewer fast-growing cancers over the limit. ' : '') + 'Extra places are offered on the first Saturday and the two after it. Choose a patient to see their calendar, change a detail or move them to another group.';
  drawCalls(plan); changed = false;
}

function drawCalls(plan) {
  const by = {}; plan.forEach((e, i) => e.forEach(d => (by[d] ??= []).push(S.patients[i].id)));
  const days = Object.keys(by).map(Number).sort((a, b) => a - b);
  $('#list').innerHTML = days.length ? `<dl>${days.map(d => `<dt>${when(d)}</dt><dd>${esc(by[d].join(', '))}${E.isWeekday(d) ? ' (second visit)' : ''}</dd>`).join('')}</dl>` : '<p>No catch-up visits in this plan.</p>';
  $('#copy').disabled = !days.length;
  $('#copy').dataset.text = days.map(d => `${when(d)}: ${by[d].join(', ')}${E.isWeekday(d) ? ' (second visit)' : ''}`).join('\n');
}

function detail(i) {
  const p = S.patients[i], plan = plans[S.rule][i], c = course(p, plan), late = c.last - c.end, without = E.extension(p, S.closed), limit = E.LIMIT[p.cat];
  const weeks = Math.floor(Math.max(c.end, c.last) / 7) + 1;
  let cal = DAY.map(d => `<b>${d.slice(0, 3)}</b>`).join('');
  for (let d = 0; d < weeks * 7; d++) cal += `<div class="${S.closed.includes(d) ? 'closed ' : ''}${d === c.end ? 'plan' : ''}">${c.out.filter(x => x.day === d).map(x => `<i class="${x.kind}"></i>`).join('')}</div>`;
  const days = n => n === 0 ? 'on time' : plural(n, 'day') + ' late';
  const alone = E.extension(p, S.closed, highs ? E.solve(highs, [p], S.closed, slots())[0] : E.RULES.careful([p], S.closed, slots())[0]);
  let why;
  if (without === 0) why = 'The closure does not delay this patient.';
  else if (!plan.length) why = without <= limit ? `Without a catch-up visit they finish ${days(without)}, within the ${limit}-day limit.`
    : `Without a catch-up visit they finish ${days(without)}, over the ${limit}-day limit. ` + (alone > limit ? `Even with first pick of every place they would be ${days(alone)}. A clinician should look at other options for this patient.` : 'The places went to other patients. A clinician should look at this patient.');
  else why = `Without catch-up visits they would finish ${days(without)}. With ${plural(plan.length, 'visit')}, they finish ${days(late)}${late > limit ? `, still over the ${limit}-day limit. A clinician should look at this patient` : ''}.`;
  $('#dBody').innerHTML = `<h2 id="dName">${esc(p.id)}, ${esc(p.site.toLowerCase())}</h2><p>${why}</p><div class="cal" aria-hidden="true">${cal}</div>
    <p>${plan.length ? 'Catch-up: ' + plan.map(when).join('; ') + '. ' : ''}Planned last day: ${when(c.end)}. New last day: ${when(c.last)}.</p>
    <form class="edit"><label>Group, set by the clinician<select name="cat">${[1, 2, 3].map(k => `<option value="${k}"${k === p.cat ? ' selected' : ''}>${GROUP[k][0]}</option>`).join('')}</select></label>
    <label>Treatments left<input type="number" name="left" min="1" max="45" value="${p.left}"></label>
    <label class="tick"><input type="checkbox" name="weekend"${p.weekend ? ' checked' : ''}>Can come on a Saturday</label>
    <label class="tick"><input type="checkbox" name="twice"${p.twice ? ' checked' : ''}${p.dose > E.MAX_TWICE_DOSE ? ' disabled' : ''}>Can come twice in a day${p.dose > E.MAX_TWICE_DOSE ? ` (not at ${p.dose} Gy)` : ''}</label></form>`;
  $('#dBody form').onsubmit = e => e.preventDefault();
  $('#dBody form').onchange = e => {
    const t = e.target, q = { ...p };
    if (t.name === 'cat') q.cat = +t.value;
    else if (t.name === 'left') q.left = Math.min(45, Math.max(1, Math.round(+t.value) || p.left));
    else q[t.name] = t.checked;
    S.patients = S.patients.map((x, k) => k === i ? q : x); work(); draw(); detail(i);
    $(`#dBody [name=${t.name}]`).focus();
  };
  if (!$('#detail').open) $('#detail').showModal();
}

const yes = v => /^(y|yes|true|1)$/i.test(v) ? true : /^(n|no|false|0)$/i.test(v) ? false : null;
const toText = ps => ps.map(p => [p.id, p.site, p.left, p.dose, p.weekend ? 'yes' : 'no', p.twice ? 'yes' : 'no'].join(', ')).join('\n');
export function parse(text) {
  const out = [], bad = [], sites = Object.keys(E.SITES);
  text.split(/\r?\n/).forEach((line, n) => {
    if (!line.trim()) return;
    const [id, site = '', left, dose, w = '', t = ''] = line.split(/[,\t]/).map(x => x.trim());
    const key = sites.find(s => s.toLowerCase() === site.toLowerCase()), say = m => bad.push(`Line ${n + 1}: ${m}`);
    if (!id) say('the code is missing.');
    else if (!key) say(`“${site}” is not a tumour on the list. Use one of: ${sites.join(', ')}.`);
    else if (!(Number.isInteger(+left) && +left >= 1 && +left <= 45)) say('treatments left should be a whole number from 1 to 45.');
    else if (!(+dose > 0 && +dose <= 20)) say('Gy per treatment should be a number from 0 to 20.');
    else if (+dose >= 5 && E.SITES[key] < 3) say('this looks like a course of a few high doses, which Snow Day does not plan.');
    else if (yes(w) === null || yes(t) === null) say('the last two answers should be yes or no.');
    else out.push({ id, site: key, cat: E.SITES[key], left: +left, dose: +dose, weekend: yes(w), twice: yes(t) });
  });
  if (!bad.length && !out.length) bad.push('Add at least one patient.');
  if (out.length > 150) bad.push('Plan up to 150 patients at a time.');
  return { out, bad };
}

function tested() {
  const row = Object.fromEntries(TESTED.all.map(r => [r.method, r])), f = x => x.toFixed(1), v = TESTED.versus;
  const names = { none: 'Do nothing', calls: 'First to call', group: 'Fast-growing cancers first', careful: 'Careful planner', snowday: 'Snow Day' };
  const max = row.none.all_over;
  $('#testedText').textContent = `The test used ${TESTED.clinics.toLocaleString('en')} made-up clinics with 70 patients each, closed for one or two days. Every method was offered the same extra places. On average ${f(row.calls.all_over)} patients ran over the limit with first to call and ${f(row.snowday.all_over)} with Snow Day.`;
  $('#chart').innerHTML = `<div class="lk"><span><i></i>Fast-growing cancer</span><span><i></i>Other patients</span></div>` + ['none', 'calls', 'group', 'careful', 'snowday'].map(k => {
    const a = row[k].group1_over, b = row[k].all_over - a;
    return `<div class="bar"><span>${names[k]}</span><div><i style="width:${a / max * 82}%"></i><i style="width:${b / max * 82}%"></i><em>${f(a + b)}</em></div></div>`; }).join('');
  $('#testedNote').textContent = `Patients over the limit, per clinic of 70. “Careful planner” takes fast-growing cancers first, then whoever is over the limit, then whoever finishes soonest. That is a strong rule for fast-growing cancers (${row.careful.group1_over.toFixed(2)} over the limit, against ${row.snowday.group1_over.toFixed(2)}). Snow Day’s gain over it is mostly in the other groups. Snow Day had fewer patients over the limit than first to call in ${v.calls.fewer_over} of ${TESTED.clinics} clinics, the same number in ${v.calls.same}, and ${v.calls.more_over ? 'more in ' + v.calls.more_over : 'never more'}. It also filled more of the places on offer (${Math.round(row.snowday.places)} on average, against ${Math.round(row.calls.places)}). The mix of patients is an assumption, and the simulation knows nothing about staff, transport or side effects.`;
}

$('#sat').value = S.sat; $('#eve').value = S.eve;
$('#settings').onsubmit = e => e.preventDefault();
$('#closed').onclick = e => { const b = e.target.closest('button'); if (!b) return; const d = +b.dataset.d;
  S.closed = S.closed.includes(d) ? S.closed.filter(x => x !== d) : [...S.closed, d].sort(); changed = true; work(); draw(); $(`[data-d="${d}"]`).focus(); };
for (const [id, k, max] of [['#sat', 'sat', 60], ['#eve', 'eve', 40]]) $(id).onchange = e => { S[k] = Math.min(max, Math.max(0, Math.round(+e.target.value) || 0)); e.target.value = S[k]; work(); draw(); };
document.querySelectorAll('[data-rule]').forEach(b => b.onclick = () => { S.rule = b.dataset.rule; draw(); });
$('#board').onclick = e => { const b = e.target.closest('.row'); if (b) detail(+b.dataset.i); };
document.querySelectorAll('dialog .close').forEach(b => b.onclick = () => b.closest('dialog').close());
document.querySelectorAll('dialog').forEach(d => d.onclick = e => { if (e.target === d) d.close(); });
$('#own').onclick = () => { $('#text').value = toText(S.patients); $('#pasteError').hidden = true; $('#paste').showModal(); };
$('#usePaste').onclick = () => { const { out, bad } = parse($('#text').value); $('#pasteError').hidden = !bad.length;
  if (bad.length) { $('#pasteError').textContent = bad.slice(0, 3).join(' '); return; }
  S.patients = out; S.own = true; S.rule = 'snowday'; $('#paste').close(); changed = true; work(); draw(); };
$('#example').onclick = () => { S.patients = example(); S.own = false; $('#paste').close(); changed = true; work(); draw(); };
$('#copy').onclick = async e => { const b = e.target; try { await navigator.clipboard.writeText(b.dataset.text); b.textContent = 'Copied'; } catch { b.textContent = 'Copying was blocked. Select the list instead'; } setTimeout(() => b.textContent = 'Copy the call list', 2500); };
let width = innerWidth; addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; draw(); } });

$('#src1').textContent = TESTED.source1;
tested(); work(); draw();
try { highs = await window.Module({ locateFile: f => 'vendor/' + f }); } catch (e) { console.error(e); highs = null; }
work(); draw();
document.documentElement.dataset.ready = '1';
