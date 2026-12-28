// scripts/voice-audit.js — 文风体检：把"读起来像机器"拆成可计数的信号
// 用法: node scripts/voice-audit.js [--top 30] [--only blog]
// 输出每页机械分 + 全站分布。改稿前后各跑一次，分数下降才算真的改了。

const fs = require('fs');
const path = require('path');

const PAGES = path.join(__dirname, '..', 'src', 'pages');
const args = process.argv.slice(2);
const topN = Number((args[args.indexOf('--top') + 1] || 25)) || 25;
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;

const CLICHE = [
  'is the most flexible', 'are created equal', 'is the heart of', 'plays a crucial role',
  'plays a vital role', 'in the world of', 'when it comes to', 'whether you', 'in today',
  'it is important to', "it's important to", 'delve', 'seamless', 'cutting-edge',
  'state-of-the-art', 'elevate', 'unlock', 'in the realm of', 'look no further',
  'nestled', 'boasts', 'a testament to', 'game-changer', 'revolutionize', 'leverage',
  'comprehensive guide', 'essential reading', 'wide range of', 'we understand that',
  'at the end of the day', 'needless to say', 'rest assured',
];
const CITIES = /\b(riyadh|jeddah|dammam|khobar|dubai|abu dhabi|sharjah|doha|kuwait|muscat|manama|neom|qiddiya|diriyah)\b/i;
const REFUSAL = /\b(won'?t|will not|do not specify|don'?t specify|do not use|don'?t use|avoid|instead of|not for|wrong choice|refuse|skip this)\b/i;
const FIRST_PERSON = /\b(we|our|I)\b/;

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}
const strip = (h) => h.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ');
const text = (h) => strip(h).replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim();
const paras = (h) => [...strip(h).matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)]
  .map(m => m[1].replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim())
  .filter(t => t.length > 80);

function scoreFile(file, html) {
  const body = text(html);
  const ps = paras(html);
  const flags = {};

  // 1 数字密度：一段里塞了多少个数值
  const dense = ps.filter(p => (p.match(/\d[\d,.]*/g) || []).length >= 4).length;
  if (dense) flags.numberDensity = dense;

  // 2 套话
  const low = body.toLowerCase();
  const hits = CLICHE.filter(c => low.includes(c));
  if (hits.length) flags.cliche = hits.length;

  // 3 段落起头同构（连续三段同一个词开头）
  let runs = 0;
  for (let i = 2; i < ps.length; i++) {
    const w = (s) => (s.split(' ')[0] || '').toLowerCase().replace(/[^a-z]/g, '');
    if (w(ps[i]) && w(ps[i]) === w(ps[i - 1]) && w(ps[i]) === w(ps[i - 2])) runs++;
  }
  if (runs) flags.patternStart = runs;

  // 4 并列列表同构：4 条以上、条条带破折号解释
  const emLists = [...strip(html).matchAll(/<ul\b[\s\S]*?<\/ul>/g)]
    .map(m => [...m[0].matchAll(/<li\b[\s\S]*?<\/li>/g)].map(x => x[0]))
    .filter(li => li.length >= 4 && li.filter(x => /&mdash;|—/.test(x)).length >= li.length - 1).length;
  if (emLists) flags.uniformList = emLists;

  // 5 没有取舍：全文一句拒绝都没有
  if (!REFUSAL.test(body)) flags.noRefusal = 1;

  // 6 没有现场：没有任何一个真实城市
  if (!CITIES.test(body)) flags.noPlace = 1;

  // 7 没有人称
  if (!FIRST_PERSON.test(body)) flags.noPerson = 1;

  // 8 节奏平：句长标准差太小
  const sents = body.split(/[.!?]\s+/).filter(s => s.split(' ').length > 4);
  if (sents.length >= 8) {
    const lens = sents.map(s => s.split(' ').length);
    const mean = lens.reduce((a, b) => a + b, 0) / lens.length;
    const sd = Math.sqrt(lens.reduce((a, b) => a + (b - mean) ** 2, 0) / lens.length);
    if (sd < 6) flags.flatRhythm = Math.round(sd * 10) / 10;
  }

  const weights = { numberDensity: 2, cliche: 3, patternStart: 2, uniformList: 1, noRefusal: 3, noPlace: 2, noPerson: 2, flatRhythm: 2 };
  const score = Object.entries(flags).reduce((s, [k, v]) => s + (weights[k] || 1) * (typeof v === 'number' ? Math.min(v, 5) : 1), 0);
  return { score, flags, words: body.split(/\s+/).length };
}

const files = walk(PAGES).filter(f => !f.endsWith('-ar.html') && !/index-ar\.html$/.test(f));
const rows = [];
for (const f of files) {
  const rel = path.relative(PAGES, f).replace(/\\/g, '/');
  if (only && !rel.startsWith(only)) continue;
  const html = fs.readFileSync(f, 'utf8');
  const r = scoreFile(f, html);
  rows.push({ rel, ...r });
}
rows.sort((a, b) => b.score - a.score);

const avg = rows.reduce((s, r) => s + r.score, 0) / rows.length;
const tally = {};
for (const r of rows) for (const k of Object.keys(r.flags)) tally[k] = (tally[k] || 0) + 1;

console.log(`\n文风体检 — ${rows.length} 个英文页`);
console.log(`平均机械分 ${avg.toFixed(1)}   最高 ${rows[0].score}   最低 ${rows[rows.length - 1].score}\n`);
console.log('问题分布（命中页数）');
for (const [k, v] of Object.entries(tally).sort((a, b) => b[1] - a[1])) {
  const pct = ((v / rows.length) * 100).toFixed(0);
  console.log(`  ${k.padEnd(14)} ${String(v).padStart(4)} 页  ${pct}%`);
}
console.log(`\n最机械的 ${topN} 页`);
for (const r of rows.slice(0, topN)) {
  console.log(`  ${String(r.score).padStart(3)}  ${r.rel.padEnd(58)} ${Object.keys(r.flags).join(',')}`);
}
console.log('');
