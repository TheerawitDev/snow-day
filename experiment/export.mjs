// Copies the experiment's summary to the page, so the page never holds hand-typed results.
import { readFileSync, writeFileSync } from 'node:fs';
const r = JSON.parse(readFileSync(new URL('results.json', import.meta.url)));
const source1 = 'Fekrmandi F, Gill J, Suresh S, Hewson S, Chowdhry VK. Impact of severe winter weather on operations of a radiation oncology department. Advances in Radiation Oncology 2024;9(6):101491. doi.org/10.1016/j.adro.2024.101491';
writeFileSync(new URL('../web/tested.js', import.meta.url), `// Made by experiment/export.mjs from experiment/results.json\nexport const TESTED = ${JSON.stringify({ clinics: r.clinics, all: r.all, versus: r.versus, source1 })};\n`);
