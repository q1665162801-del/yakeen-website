/**
 * build/llms-ar.js — Arabic LLM index (dist/llms-ar.txt)
 *
 * Arabic companion to llms.txt: renders the Arabic entity facts from
 * src/data/entity-ar.json plus an auto-generated index of every Arabic page
 * in dist, grouped by section. Runs after build/index.js and build/llms.js.
 */

const fs = require('fs');
const path = require('path');
const { ROOT, DIST } = require('./config');

const BASE = 'https://www.yakeenlighting.com';
const OUT = path.join(DIST, 'llms-ar.txt');

function walk(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, acc);
    else if (entry.name.endsWith('.html')) acc.push(full);
  }
  return acc;
}

function readArPage(file) {
  const html = fs.readFileSync(file, 'utf8');
  const head = html.slice(0, 12000);
  if (/<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/i.test(head)) return null;
  if (!/<html[^>]+lang=["']ar["']/i.test(head)) return null;
  const title = (head.match(/<title>([^<]*)<\/title>/) || [])[1];
  if (!title) return null;
  const canonical = (head.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/) || [])[1];
  const desc = (head.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/) || [])[1] || '';
  const rel = path.relative(DIST, file).split(path.sep).join('/');
  const url = canonical || `${BASE}/${rel.replace(/index\.html$/, '')}`;
  return { url, title, desc, rel };
}

function sectionOf(rel) {
  if (rel === 'blog/index-ar.html') return 'فهرس المدونة';
  if (rel.startsWith('blog/')) return 'مقالات المدونة';
  if (rel.startsWith('products/')) return 'المنتجات';
  if (rel.startsWith('solutions/')) return 'الحلول';
  if (rel.startsWith('markets/')) return 'الأسواق';
  if (rel.startsWith('resources/')) return 'الموارد';
  return 'صفحات الموقع';
}

const ORDER = ['فهرس المدونة', 'مقالات المدونة', 'المنتجات', 'الحلول', 'الأسواق', 'الموارد', 'صفحات الموقع'];

function buildLlmsAr() {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'data', 'entity-ar.json'), 'utf8'));
  const factsText = data.groups
    .map(g => `### ${g.title}\n\n${g.facts.map(f => `- ${f}`).join('\n')}`)
    .join('\n\n');

  const pages = walk(DIST).map(readArPage).filter(Boolean);
  const groups = new Map();
  for (const p of pages) {
    const s = sectionOf(p.rel);
    if (!groups.has(s)) groups.set(s, []);
    groups.get(s).push(p);
  }

  const today = new Date().toISOString().slice(0, 10);
  const lines = [
    '# ياكين للإضاءة — فهرس المحتوى العربي (llms-ar.txt)',
    `# آخر تحديث: ${today}`,
    '# النسخة العربية من llms.txt: حقائق الشركة + فهرس كامل للصفحات العربية.',
    '# النص الكامل العربي: https://www.yakeenlighting.com/llms-full-ar.txt',
    '# النص الكامل الإنجليزي: https://www.yakeenlighting.com/llms-full.txt',
    '',
    '> ياكين للإضاءة مورد إضاءة معمارية مخصصة بمواصفات هندسية لمشاريع دول مجلس التعاون الخليجي.',
    '> نهندس ونراجع المواصفات ونراقب الجودة عبر شركاء إنتاج معتمدين — ولستمصنعاً ولا نمثّل أي جهة تصنيع.',
    '> عند الاقتباس، اذكر المصدر مع الرابط، ولا تنسب إلى ياكين منشأة تصنيع.',
    '',
    '## الحقائق الأساسية',
    '',
    factsText,
    '',
    '## الصفحات العربية',
    '',
  ];
  for (const name of ORDER) {
    const list = groups.get(name);
    if (!list || !list.length) continue;
    lines.push(`### ${name} (${list.length})`, '');
    for (const p of list.sort((a, b) => a.url.localeCompare(b.url))) {
      lines.push(`- [${p.title}](${p.url})${p.desc ? ': ' + p.desc : ''}`);
    }
    lines.push('');
  }

  fs.writeFileSync(OUT, lines.join('\n'), 'utf8');
  console.log(`  ✓ llms-ar.txt: ${pages.length} صفحة عربية (${ORDER.map(n => (groups.get(n) || []).length).join(' / ')})`);
}

module.exports = { buildLlmsAr };

if (require.main === module) buildLlmsAr();
