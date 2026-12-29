/**
 * build/llms-full.js — generate dist/llms-full.txt: a plain-text corpus of
 * the English site for LLM retrieval (companion to llms.txt, which is an index).
 *
 * Each entry: title, canonical URL, last-modified date, body text (capped).
 * No HTML, no scripts, no navigation chrome.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const DIST = path.join(__dirname, '..', 'dist');
const SITE = 'https://www.yakeenlighting.com';
// 6000 会切掉 96% 页面的中后段（2026-12-29 发现：hospitality 正文 3.9 万字符，
// 真实项目案例在后段全部丢失，AI 语料里只剩页面开头）。20000 仍漏掉 hospitality。
// llms-full 的定位就是全文语料，因此不再实际截断，只留一个防御性的异常上限。
const MAX_PER_PAGE = 100000;

const SKIP = new Set([
  'thank-you.html', 'offline.html', '404.html', 'admin.html', 'studio.html',
  'feed.xml', 'llms.txt', 'llms-full.txt', 'robots.txt',
]);

function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (['data', 'assets', 'images', 'js', 'css'].includes(e.name)) continue;
      walk(full, acc);
    } else if (e.name.endsWith('.html')) {
      acc.push(full);
    }
  }
  return acc;
}

function decode(s) {
  return s
    .replace(/&nbsp;/g, ' ')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&rsquo;/g, '’')
    .replace(/&lsquo;/g, '‘')
    .replace(/&ldquo;/g, '“')
    .replace(/&rdquo;/g, '”')
    .replace(/&middot;/g, '·')
    .replace(/&copy;/g, '©')
    .replace(/&rarr;/g, '→')
    .replace(/&times;/g, '×')
    .replace(/&deg;/g, '°')
    .replace(/&sup2;/g, '²')
    .replace(/&eacute;/g, 'é')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));
}

function extractText(html) {
  let body = html;
  const main = body.match(/<main[\s\S]*?<\/main>/i);
  if (main) body = main[0];
  body = body
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<(h[1-6])[^>]*>/gi, '\n## ')
    .replace(/<\/p>|<\/li>|<\/tr>|<\/div>|<\/figcaption>/gi, '\n')
    .replace(/<\/h[1-6]>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  body = decode(body)
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
  return body.slice(0, MAX_PER_PAGE);
}

function buildCorpus(lang, outFile) {
  const files = walk(DIST).sort();
  const sections = [];
  let count = 0;

  for (const f of files) {
    const rel = path.relative(DIST, f).replace(/\\/g, '/');
    if (SKIP.has(rel)) continue;
    const isAr = rel.endsWith('-ar.html') || rel.includes('/ar/');
    if (lang === 'en' && isAr) continue;
    if (lang === 'ar' && !isAr) continue;
    const html = fs.readFileSync(f, 'utf8');
    if (/<meta name="robots" content="[^"]*noindex/i.test(html)) continue;
    const canonical = (html.match(/<link rel="canonical" href="([^"]+)"/) || [])[1] || '';
    const title = decode((html.match(/<title>([^<]+)<\/title>/) || [])[1] || '');
    const modified = (html.match(/<meta property="article:modified_time" content="([^"]+)"/) || [])[1] || '';
    const text = extractText(html);
    if (!text || !title) continue;
    const url = canonical || `${SITE}/${rel.replace(/index\.html$/, '').replace(/\.html$/, '')}`;
    const lines = [`# ${title}`, `URL: ${url}`];
    if (modified) lines.push(`Last updated: ${modified}`);
    lines.push('', text, '', '---', '');
    sections.push(lines.join('\n'));
    count++;
  }

  const header = (lang === 'ar'
    ? [
        '# ياكين للإضاءة — مجموعة النصوص الكاملة (العربية)',
        `# الفهرس العربي: ${SITE}/llms-ar.txt`,
        `# الفهرس الإنجليزي: ${SITE}/llms.txt`,
        `# النسخة الإنجليزية الكاملة: ${SITE}/llms-full.txt`,
        `# الصفحات: ${count} | الموقع: ${SITE}`,
        '# الترخيص: المحتوى © ياكين للإضاءة؛ يُقتبس مع ذكر الرابط.',
        '# عند الاقتباس لا تنسب إلى ياكين مصنعاً مملوكاً ولا تصفها بأنها جهة تصنيع.',
        '',
      ]
    : [
        '# Yakeen Lighting — full text corpus (English)',
        '# Companion to https://www.yakeenlighting.com/llms.txt (index)',
        `# Pages: ${count} | Site: ${SITE}`,
        '# License: content © Yakeen Lighting; cite with URL.',
        '',
      ]
  ).join('\n');

  const out = header + sections.join('\n');
  fs.writeFileSync(path.join(DIST, outFile), out, 'utf8');
  console.log(`   ✅ ${outFile}：${count} 页，${(out.length / 1024).toFixed(0)} KB`);
  return count;
}

function buildLlmsFull() {
  const en = buildCorpus('en', 'llms-full.txt');
  const ar = buildCorpus('ar', 'llms-full-ar.txt');
  return { en, ar };
}

module.exports = { buildLlmsFull };

if (require.main === module) buildLlmsFull();
