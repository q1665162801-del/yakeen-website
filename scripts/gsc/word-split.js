/**
 * scripts/gsc/word-split.js — split GSC queries by word count.
 *
 * Usage:
 *   node scripts/gsc/word-split.js [snapshotDir]
 *   (defaults to the newest folder under gsc-data/)
 *
 * Rationale: long prompts (>=10 words) are mostly AI/assistant retrieval
 * queries; short queries (<=5 words) are mostly human searches. Tracking
 * both buckets separately shows where the site is being cited vs. clicked.
 */
'use strict';

const fs = require('fs');
const path = require('path');

function parseCsv(text) {
  text = text.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [], field = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQ = false;
      } else field += c;
    } else {
      if (c === '"') inQ = true;
      else if (c === ',') { row.push(field); field = ''; }
      else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
      else if (c === '\r') { /* skip */ }
      else field += c;
    }
  }
  if (field.length || row.length) row.push(field);
  return rows.filter(r => r.length > 1);
}

function newestSnapshot() {
  const base = path.join(__dirname, '..', '..', 'gsc-data');
  const dirs = fs.readdirSync(base).filter(d => fs.statSync(path.join(base, d)).isDirectory()).sort();
  if (!dirs.length) throw new Error('No snapshots under gsc-data/');
  return path.join(base, dirs[dirs.length - 1]);
}

const dir = process.argv[2] ? path.resolve(process.argv[2]) : newestSnapshot();
const rows = parseCsv(fs.readFileSync(path.join(dir, 'queries.csv'), 'utf8'))
  .slice(1)
  .map(r => ({ q: r[0].replace(/\s+/g, ' ').trim(), clicks: +r[1], impressions: +r[2], position: +r[4] }));

const words = s => s.split(' ').filter(Boolean).length;
const buckets = [
  ['>=10 words (machine-type)', r => words(r.q) >= 10],
  ['6-9 words', r => words(r.q) >= 6 && words(r.q) <= 9],
  ['<=5 words (human-type)', r => words(r.q) <= 5],
];

console.log(`Snapshot: ${path.basename(dir)}`);
for (const [name, fn] of buckets) {
  const rs = rows.filter(fn);
  const imp = rs.reduce((s, r) => s + r.impressions, 0);
  const clk = rs.reduce((s, r) => s + r.clicks, 0);
  console.log(`${name}: queries ${rs.length}, impressions ${imp}, clicks ${clk}`);
}

console.log('\n>=10-word queries (all):');
rows.filter(r => words(r.q) >= 10).sort((a, b) => b.impressions - a.impressions)
  .forEach(r => console.log(`${String(r.impressions).padStart(4)} imp  ${String(r.clicks).padStart(2)} clk  pos ${r.position.toFixed(1).padStart(5)}  | ${r.q}`));
