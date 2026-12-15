#!/usr/bin/env node
/**
 * keyword-mine.js — public-data keyword mining for the Arabic (GCC) market.
 *
 * Why this exists:
 *   The site's Arabic page count is already near structural saturation, so the
 *   remaining upside is *term selection*, not page count. Search volume is not
 *   needed to choose terms; "does this query actually exist" is enough, and
 *   that is observable from public endpoints.
 *
 * Three public layers, no paid tool, no account:
 *   1. DEMAND   Bing autocomplete (osjson). Presence in the suggestion list
 *               means the query has been issued often enough for the engine to
 *               surface it. Alphabet soup expands each seed into many real
 *               long-tails.
 *   2. INTENT   Each query is classified retail vs project by the modifiers
 *               that co-occur in its own suggestion cluster. This is the rule
 *               that separates unwinnable B2C words from the project-supply
 *               terms the site can actually own.
 *   3. RIVALS   Competitor sitemaps are public. Their Arabic slugs reveal the
 *               themes they rank with, without any scraping of their content.
 *
 * Every candidate is then cross-checked against the local Arabic corpus
 * (title + description + H1), which is the metric that actually decides
 * whether a page already claims the intent.
 *
 * Usage:
 *   node scripts/keyword-mine.js               # demand + local coverage
 *   node scripts/keyword-mine.js --rivals      # also harvest rival sitemaps
 *   node scripts/keyword-mine.js --out out.json
 *
 * Requires Node 18+ for global fetch. No dependencies.
 */

'use strict';

const fs = require('fs');
const path = require('path');

const SITE = path.resolve(__dirname, '..');
const PAGES = path.join(SITE, 'src', 'pages');

// Seeds are product nouns, not "إضاءة + adjective" compounds: the autocomplete
// data shows Gulf users search an object plus an attribute.
const SEEDS = ['نجف', 'ثريات', 'سبوت لايت', 'كشافات', 'إنارة', 'إضاءة'];

// Arabic alphabet, used to expand each seed into its real long-tails.
const LETTERS = 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي'.split('');

// Retail modifiers. A query cluster dominated by these is B2C: the SERP will be
// stores, fast shipping and instalment plans, which a project supplier cannot win.
const RETAIL = ['متجر', 'شحن', 'تقسيط', 'تابي', 'تمارا', 'سعر', 'رخيص', 'ايكيا', 'حراج', 'امازون', 'نون'];

// Project modifiers. These are the words that appear when the searcher is a
// consultant, contractor or buyer acting for a project.
const PROJECT = ['مورد', 'موردين', 'جملة', 'كميات', 'شهادة', 'مطابقة', 'سعر جملة', 'مشروع', 'مقاول', 'استشاري', 'مواصفات', 'اعتماد', 'فندق', 'مستشفى', 'مسجد', 'مول', 'برج'];

// Noise: consumer-electronics queries and place names that pollute the seed.
// "إضاءة الشاشة" is screen brightness and "نجف اباد" is a town, not a chandelier.
// Without this list they rank as project opportunities and waste the review.
const NOISE = [
  'شاشة', 'لوحة المفاتيح', 'كيبورد', 'تصوير', 'ويندوز', 'مزاج', 'المحتوى المرئي',
  'اباد', 'اشرف', 'العتبه', 'التجمع', 'شيراتون', 'الخط الساخن', 'بالانجليزي',
  'الراموس', 'الدجنة', 'المدينة للمقاولات', 'حمام', 'الكيبورد', 'صفراء', 'حمراء'
];


// Public competitor sitemaps. Arabic slugs in these are their own keyword map.
const RIVALS = [
  'https://www.blackarrowksa.com/sitemap.xml',
  'https://jellyfish-lighting.com/sitemap.xml',
  'https://alektra.sa/sitemap.xml',
  'https://arak-sa.com/sitemap.xml',
  'https://alroufled.com/sitemap.xml'
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; keyword-mine/1.0)' },
        signal: AbortSignal.timeout(15000)
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.text();
    } catch (e) {
      if (i === tries - 1) return null;
      await sleep(600 * (i + 1));
    }
  }
  return null;
}

async function suggest(q, market) {
  const url = `https://api.bing.com/osjson.aspx?query=${encodeURIComponent(q)}&market=${market}`;
  const body = await get(url);
  if (!body) return [];
  try {
    const arr = JSON.parse(body);
    return Array.isArray(arr[1]) ? arr[1].filter(Boolean) : [];
  } catch {
    return [];
  }
}

function classify(query, cluster) {
  // Judge the query first: a cluster's vocabulary does not belong to every
  // query it contains, which is how screen-brightness queries were ranking
  // as project opportunities.
  if (NOISE.some((w) => query.includes(w))) return 'noise';
  const joined = cluster.join(' ');
  const retail = RETAIL.filter((w) => joined.includes(w)).length;
  const project = PROJECT.filter((w) => joined.includes(w)).length;
  if (project > retail) return 'project';
  if (retail > project) return 'retail';
  return 'unclear';
}

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

/** Build the Arabic corpus: title + description + H1, which is the intent layer. */
function loadArabicCorpus() {
  const rows = [];
  for (const f of walk(PAGES)) {
    const raw = fs.readFileSync(f, 'utf8').replace(/^\ufeff/, '');
    const lang = (raw.match(/^lang:\s*"([^"]*)"/m) || [])[1] || '';
    if (lang !== 'ar') continue;
    const title = (raw.match(/^title:\s*"([^"]*)"/m) || [])[1] || '';
    const desc = (raw.match(/^description:\s*"([^"]*)"/m) || [])[1] || '';
    const h1 = (raw.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || '';
    rows.push({
      file: path.relative(PAGES, f).split(path.sep).join('/'),
      intent: title + ' ' + desc + ' ' + h1,
      body: raw.replace(/<[^>]*>/g, ' ')
    });
  }
  return rows;
}

function coverage(corpus, term) {
  let intent = 0, body = 0;
  const owners = [];
  for (const p of corpus) {
    if (p.intent.includes(term)) { intent++; owners.push(p.file); }
    if (p.body.includes(term)) body++;
  }
  return { intent, body, owners };
}

async function harvestRivals() {
  const found = [];
  for (const url of RIVALS) {
    const xml = await get(url);
    if (!xml) { found.push({ sitemap: url, ok: false, slugs: [] }); continue; }
    // Arabic slugs arrive percent-encoded, so decode before reading them.
    const slugs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
      .map((m) => {
        try { return decodeURIComponent(m[1]); } catch { return m[1]; }
      })
      .filter((u) => /[\u0600-\u06FF]/.test(u));
    found.push({ sitemap: url, ok: true, count: slugs.length, slugs: [...new Set(slugs)].slice(0, 400) });
    await sleep(500);
  }
  return found;
}

(async () => {
  const argv = process.argv.slice(2);
  const market = 'ar-SA';
  const outFile = argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : path.join(process.env.TEMP || '.', 'keyword-mine.json');
  const doRivals = argv.includes('--rivals');

  const corpus = loadArabicCorpus();
  console.log(`Arabic corpus: ${corpus.length} pages`);

  // Probe once and fail fast: without this, a blocked or offline run grinds
  // through every seed and letter before telling you nothing works.
  const probe = await suggest(SEEDS[0], market);
  if (!probe.length) {
    console.error(`\nNo suggestions returned for "${SEEDS[0]}" (${market}).`);
    console.error('The endpoint is unreachable from this machine, or outbound HTTPS is filtered.');
    console.error('Run this script where api.bing.com is reachable, then re-run.');
    process.exit(2);
  }

  const clusters = [];
  for (const seed of SEEDS) {
    // Base query returns the richest single list, then one call per letter.
    const base = await suggest(seed, market);
    clusters.push({ seed, prefix: seed, items: base });
    if (base.length) console.log(`  ${seed}: ${base.length}`);
    await sleep(350);
    for (const l of LETTERS) {
      const prefix = `${seed} ${l}`;
      const items = await suggest(prefix, market);
      if (items.length) clusters.push({ seed, prefix, items });
      await sleep(300);
    }
  }

  const seen = new Map();
  for (const c of clusters) {
    for (const q of c.items) {
      if (!seen.has(q)) seen.set(q, { query: q, seed: c.seed, intent: classify(q, c.items), from: c.prefix });
    }
  }

  const candidates = [...seen.values()].map((r) => {
    const cov = coverage(corpus, r.query);
    return { ...r, intentHits: cov.intent, bodyHits: cov.body, owners: cov.owners.slice(0, 3) };
  });

  // Ranking: a real query that no page claims at the intent layer, and that is
  // not a retail dead end, is the only thing worth building or editing for.
  candidates.sort((a, b) =>
    (a.intentHits - b.intentHits) ||
    (a.intent === 'project' ? -1 : 1) - (b.intent === 'project' ? -1 : 1)
  );

  const payload = { generated: new Date().toISOString(), market, corpusPages: corpus.length, rivals: null, candidates };
  if (doRivals) payload.rivals = await harvestRivals();

  fs.writeFileSync(outFile, JSON.stringify(payload, null, 1), 'utf8');

  const zero = candidates.filter((c) => c.intentHits === 0 && c.intent !== 'retail' && c.intent !== 'noise');
  console.log(`\nDiscovered queries: ${candidates.length}`);
  console.log(`Unclaimed at intent layer (non-retail): ${zero.length}`);
  console.log('\nTop 25 to act on:');
  for (const c of zero.slice(0, 25)) {
    console.log(`  [${c.intent}] ${c.query}  (body:${c.bodyHits})`);
  }
  if (doRivals && payload.rivals) {
    console.log('\nRival sitemaps:');
    for (const r of payload.rivals) {
      console.log(`  ${r.ok ? r.count + ' Arabic URLs' : 'unreachable'}  ${r.sitemap}`);
    }
  }
  console.log(`\nWritten: ${outFile}`);
})();
