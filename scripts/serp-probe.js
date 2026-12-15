#!/usr/bin/env node
/**
 * serp-probe.js — public SERP position probe for yakeenlighting.com.
 *
 * Why: every optimisation so far was unmeasured. Without a baseline there is no
 * way to tell an improvement from noise, and no way to decide which terms are
 * worth further work. This records, for a fixed query set, whether the domain
 * appears in the public result set and at what position.
 *
 * It uses the public Bing result page. Google has no equivalent that works
 * without an account, so Bing is the reference engine — a known limitation that
 * is recorded in the output rather than hidden.
 *
 * MEASURED LIMITATION (2026-12-15): from this environment the raw-HTTP path does
 * not work. Bing returns a block page with none of its result markup, Mojeek
 * returns 403, and DuckDuckGo fails at the network layer. A real browser does
 * work, so measurement is currently done through browser automation, and this
 * script is kept for environments where the HTTP path is not filtered.
 *
 * ALWAYS run a brand query ("yakeenlighting") as a control first. If the brand
 * query returns nothing, the parser is broken and any "0 results" reading is
 * invalid — that exact false negative happened once and nearly became a
 * reported baseline.
 *
 * Usage:
 *   node scripts/serp-probe.js
 *   node scripts/serp-probe.js --out baseline.json
 */

'use strict';

const fs = require('fs');
const path = require('path');

const DOMAIN = 'yakeenlighting.com';
const DEPTH = 30;

// The set is deliberately mixed: terms we believe we can win (technical
// attributes), compliance terms (our differentiator), and retail controls we
// expect to lose. The controls are what make the baseline interpretable — a
// probe that only measures hoped-for wins cannot falsify anything.
const QUERIES = [
  { q: 'نجفة مسجد', tag: 'win-expected' },
  { q: 'نجف مطعم', tag: 'win-expected' },
  { q: 'سبوت لايت ضد التوهج', tag: 'win-expected' },
  { q: 'سبوت لايت 7 سم', tag: 'win-expected' },
  { q: 'كشافات طوارئ', tag: 'win-expected' },
  { q: 'كشافات ليد', tag: 'win-expected' },
  { q: 'إنارة خارجية للسور', tag: 'win-expected' },
  { q: 'شهادة مطابقة المواصفات السعودية', tag: 'differentiator' },
  { q: 'SASO 2902 إضاءة', tag: 'differentiator' },
  { q: 'جدول الكميات إضاءة', tag: 'differentiator' },
  { q: 'مورد إضاءة الرياض', tag: 'hard' },
  { q: 'ثريات مودرن', tag: 'control-retail' }
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchWithRetry(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
          'Accept-Language': 'ar-SA,ar;q=0.9'
        },
        signal: AbortSignal.timeout(20000)
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.text();
    } catch (e) {
      if (i === tries - 1) return { error: e.message };
      await sleep(800 * (i + 1));
    }
  }
}

/** Split the result page into per-result blocks and read each block's cite. */
function parseResults(html) {
  const blocks = html.split('class="b_algo"').slice(1);
  const out = [];
  for (const b of blocks) {
    const cite = (b.match(/<cite[^>]*>([\s\S]*?)<\/cite>/) || [])[1] || '';
    const clean = cite.replace(/<[^>]*>/g, '').trim();
    out.push(clean || 'unknown');
  }
  return out.slice(0, DEPTH);
}

(async () => {
  const argv = process.argv.slice(2);
  const outFile = argv.includes('--out')
    ? argv[argv.indexOf('--out') + 1]
    : path.join(process.env.TEMP || '.', 'serp-baseline.json');

  const rows = [];
  for (const item of QUERIES) {
    const url = `https://www.bing.com/search?q=${encodeURIComponent(item.q)}&setmkt=ar-SA&setlang=ar&count=${DEPTH}`;
    const html = await fetchWithRetry(url);
    if (html && html.error) {
      rows.push({ ...item, ok: false, error: html.error });
      console.log(`ERR   ${item.q}  (${html.error})`);
      await sleep(1200);
      continue;
    }
    const domains = parseResults(html);
    const pos = domains.findIndex((d) => d.includes(DOMAIN));
    rows.push({
      ...item,
      ok: true,
      position: pos === -1 ? null : pos + 1,
      resultCount: domains.length,
      top3: domains.slice(0, 3)
    });
    console.log(`${pos === -1 ? '—  ' : '#' + String(pos + 1).padEnd(3)}${item.q}   [${item.tag}]`);
    await sleep(1200);
  }

  const payload = {
    generated: new Date().toISOString(),
    engine: 'bing-public',
    market: 'ar-SA',
    domain: DOMAIN,
    depth: DEPTH,
    caveat: 'Bing is the reference engine because Google has no account-free equivalent. Positions are a directional baseline, not a ranking guarantee.',
    rows
  };
  fs.writeFileSync(outFile, JSON.stringify(payload, null, 1), 'utf8');

  const found = rows.filter((r) => r.ok && r.position);
  console.log(`\nAppearing in top ${DEPTH}: ${found.length}/${rows.filter(r => r.ok).length}`);
  found.forEach((r) => console.log(`  #${r.position}  ${r.q}`));
  console.log(`\nWritten: ${outFile}`);
})();
