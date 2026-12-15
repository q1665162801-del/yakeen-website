/**
 * build/css-groups.js — Give each page group only the stylesheet it uses.
 *
 * Problem: 309 pages shipped one 274 KB stylesheet. Measured with PurgeCSS, a
 * blog article only needs 71 KB of it and a product page 86 KB — the rest is
 * CSS for sections that page does not contain, and it blocks first paint on
 * every one of those pages.
 *
 * Why grouping instead of one file per page:
 *   - PurgeCSS keeps every surviving rule in its original position, so the
 *     cascade is identical to the full bundle (a naive "critical + deferred"
 *     split cannot say that: it moves override layers behind their own base
 *     rules and silently breaks them).
 *   - Eight files still share the immutable cache between pages of the same
 *     group, so a visitor browsing 20 blog articles downloads CSS once.
 *   - Eight purges cost seconds; 309 would cost minutes per build.
 *
 * Runs after hash-assets.js so the URLs inside the CSS are already hashed.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { PurgeCSS } = require('purgecss');

const { DIST, ROOT } = require('./config');
const { minifyCSS, SAFELIST } = require('./css');

function walk(dir, ext, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, ext, out);
    else if (full.endsWith(ext)) out.push(full);
  }
  return out;
}

/** Group key = top-level directory of the built page ('root' for /x.html).
 *  The two home pages get their own group: they are the highest-traffic entry
 *  points and the 'root' bucket mixes 60+ unrelated pages, which keeps its
 *  union close to the full bundle. */
function groupOf(file) {
  const rel = path.relative(DIST, file).split(path.sep);
  if (rel.length === 1 && /^index(-ar)?\.html$/.test(rel[0])) return 'home';
  return rel.length === 1 ? 'root' : rel[0];
}

/** Classes the audit already treats as build-generated, not style hooks. */
const NOT_STYLE_HOOKS = /^(page--|hero-bg-\d+$|bg-img-\d+$|nav-ar-hint$)/;

function classesIn(html) {
  const set = new Set();
  for (const m of html.matchAll(/class="([^"]+)"/g)) {
    for (const c of m[1].split(/\s+/)) if (c) set.add(c);
  }
  return set;
}

function classSetOf(css) {
  const set = new Set();
  for (const m of css.matchAll(/\.(-?[a-zA-Z_][\w-]*)/g)) set.add(m[1]);
  return set;
}

/** className → every selector in the full bundle that references it. */
function selectorIndex(css) {
  const index = new Map();
  for (const m of css.matchAll(/([^{}]+)\{/g)) {
    const selector = m[1].trim();
    if (!selector || selector.startsWith('@')) continue;
    for (const c of new Set([...selector.matchAll(/\.(-?[a-zA-Z_][\w-]*)/g)].map((x) => x[1]))) {
      if (!index.has(c)) index.set(c, []);
      index.get(c).push(selector);
    }
  }
  return index;
}

/**
 * A class is only a real loss if some rule in the full bundle could actually
 * match this page. Page-scoped leftovers (e.g. `.reveal` only ever styled
 * under `.gcc-country-page`) can be dropped anywhere else with no visual
 * effect, so they are not regressions.
 */
function reachableOnPage(cls, selectors, pageClasses) {
  return selectors.some((selector) => {
    const required = new Set(
      [...selector.matchAll(/\.(-?[a-zA-Z_][\w-]*)/g)].map((x) => x[1])
    );
    for (const need of required) {
      if (need !== cls && !pageClasses.has(need)) return false;
    }
    return true;
  });
}

async function applyCSSGroups(mainCssFile) {
  const cssDir = path.join(DIST, 'css');
  const cssPath = path.join(cssDir, mainCssFile);
  if (!fs.existsSync(cssPath)) {
    console.warn(`  ⚠️  CSS 分组跳过：找不到 ${mainCssFile}`);
    return null;
  }

  const fullCSS = fs.readFileSync(cssPath, 'utf-8');
  const htmlFiles = walk(DIST, '.html');

  // Every runtime class name must survive, whatever page it is added to.
  const jsContent = walk(path.join(ROOT, 'js'), '.js').map((p) => ({
    raw: fs.readFileSync(p, 'utf-8'),
    extension: 'js',
  }));

  const groups = new Map();
  for (const file of htmlFiles) {
    const key = groupOf(file);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(file);
  }

  const written = new Map(); // group key → { name, kb }
  const selectorCache = new Map();

  for (const [key, files] of groups) {
    const content = [
      ...files.map((f) => ({ raw: fs.readFileSync(f, 'utf-8'), extension: 'html' })),
      ...jsContent,
    ];

    const result = await new PurgeCSS().purge({
      content,
      css: [{ raw: fullCSS }],
      safelist: SAFELIST,
      fontFace: true,
      keyframes: true,
      variables: false,
    });

    const minified = minifyCSS(result[0].css);
    const hash = crypto.createHash('md5').update(minified).digest('hex').slice(0, 8);
    const name = `yakeen.${hash}.css`;
    fs.writeFileSync(path.join(cssDir, name), minified);
    written.set(key, { name, kb: minified.length / 1024, pages: files.length });
    selectorCache.set(key, classSetOf(minified));
  }

  // Rewrite each page's stylesheet link, and verify it still covers every
  // class that page actually ships. A purge that drops a class is invisible in
  // production until someone sees the page unstyled, so it fails the build here.
  const byClass = selectorIndex(fullCSS);
  let rewritten = 0;
  const uncovered = [];

  for (const file of htmlFiles) {
    const key = groupOf(file);
    const { name } = written.get(key);
    let html = fs.readFileSync(file, 'utf-8');

    const before = html;
    html = html.replace(/css\/yakeen\.[a-f0-9]{8}\.css/g, `css/${name}`);
    if (html !== before) {
      fs.writeFileSync(file, html);
      rewritten++;
    }

    const known = selectorCache.get(key);
    const pageClasses = classesIn(html);
    for (const cls of pageClasses) {
      if (NOT_STYLE_HOOKS.test(cls)) continue;
      if (cls.startsWith('js-') || cls.startsWith('is-')) continue;
      if (known.has(cls)) continue;
      const selectors = byClass.get(cls);
      if (!selectors) continue; // never styled anywhere — pre-existing dead markup
      if (!reachableOnPage(cls, selectors, pageClasses)) continue; // page-scoped elsewhere
      uncovered.push(`${path.relative(DIST, file).replace(/\\/g, '/')} → .${cls}`);
    }
  }

  if (uncovered.length) {
    const uniq = [...new Set(uncovered)];
    console.log(`\n❌ CSS 分组丢掉了 ${uniq.length} 个仍在使用的类：`);
    for (const u of uniq.slice(0, 20)) console.log(`     ${u}`);
    throw new Error(`CSS grouping dropped ${uniq.length} in-use class(es)`);
  }

  // The full bundle is no longer referenced by any page.
  try {
    fs.unlinkSync(cssPath);
  } catch (_) {}

  const total = [...written.values()].reduce((s, g) => s + g.kb, 0);
  console.log(`\n🎯 CSS 分组（PurgeCSS 保持规则原序，级联不变）`);
  for (const [key, g] of [...written.entries()].sort((a, b) => b[1].pages - a[1].pages)) {
    console.log(
      `   ${key.padEnd(15)} ${String(g.pages).padStart(3)} 页 · ${g.kb.toFixed(1).padStart(6)} KB · ${g.name}`
    );
  }
  console.log(`   合计 ${written.size} 个文件 / ${total.toFixed(1)} KB，改写 ${rewritten} 页引用`);

  return { groups: written.size, rewritten, totalKB: total };
}

module.exports = { applyCSSGroups };
