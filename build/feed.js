/**
 * build/feed.js — generate RSS 2.0 feeds for Insights (EN + AR).
 *
 * Why: an RSS feed gives search engines, feed readers and AI agents a single
 * chronological source for new and updated articles. Linked from <head> as
 * rel="alternate" type="application/rss+xml".
 *
 * Source: front-matter of src/pages/blog/*.html (title, description, canonical,
 * datePublished, dateModified, lang, ogImage).
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BLOG = path.join(ROOT, 'src', 'pages', 'blog');
const DIST = path.join(ROOT, 'dist');
const SITE = 'https://www.yakeenlighting.com';

function readFrontMatter(file) {
  const text = fs.readFileSync(file, 'utf8');
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return null;
  const fm = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_]+):\s*"?(.*?)"?\s*$/);
    if (kv) fm[kv[1]] = kv[2];
  }
  return fm;
}

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function rfcDate(d) {
  const dt = new Date(`${d || '2026-01-01'}T00:00:00Z`);
  return Number.isNaN(dt.getTime()) ? new Date().toUTCString() : dt.toUTCString();
}

function buildFeed(lang, outFile) {
  const items = [];
  for (const name of fs.readdirSync(BLOG)) {
    if (!name.endsWith('.html')) continue;
    const fm = readFrontMatter(path.join(BLOG, name));
    if (!fm || !fm.title || !fm.canonical) continue;
    if ((fm.lang || 'en') !== lang) continue;
    if (/noindex/i.test(fm.robots || '')) continue;
    items.push(fm);
  }
  items.sort((a, b) => {
    const da = a.dateModified || a.datePublished || '';
    const db = b.dateModified || b.datePublished || '';
    return db.localeCompare(da);
  });
  const top = items.slice(0, 60);
  const last = top.reduce((mx, it) => {
    const d = it.dateModified || it.datePublished || '';
    return d > mx ? d : mx;
  }, '');
  const title = lang === 'ar' ? 'Yakeen Lighting — الرؤى' : 'Yakeen Lighting — Insights';
  const desc = lang === 'ar'
    ? 'مقالات هندسية ومواصفات إضاءة معمارية لمشاريع الخليج.'
    : 'Engineering notes on architectural lighting specification, GCC compliance and custom fixture delivery.';
  const self = `${SITE}/${outFile}`;

  const parts = [];
  parts.push('<?xml version="1.0" encoding="UTF-8"?>');
  parts.push('<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">');
  parts.push('<channel>');
  parts.push(`  <title>${esc(title)}</title>`);
  parts.push(`  <link>${SITE}/blog/</link>`);
  parts.push(`  <description>${esc(desc)}</description>`);
  parts.push(`  <language>${lang}</language>`);
  parts.push(`  <lastBuildDate>${rfcDate(last)}</lastBuildDate>`);
  parts.push(`  <atom:link href="${self}" rel="self" type="application/rss+xml"/>`);
  for (const it of top) {
    const date = it.dateModified || it.datePublished || '';
    parts.push('  <item>');
    parts.push(`    <title>${esc(it.title)}</title>`);
    parts.push(`    <link>${esc(it.canonical)}</link>`);
    parts.push(`    <guid isPermaLink="true">${esc(it.canonical)}</guid>`);
    parts.push(`    <pubDate>${rfcDate(date)}</pubDate>`);
    if (it.description) parts.push(`    <description>${esc(it.description)}</description>`);
    parts.push('  </item>');
  }
  parts.push('</channel>');
  parts.push('</rss>');

  fs.writeFileSync(path.join(DIST, outFile), parts.join('\n') + '\n', 'utf8');
  return top.length;
}

function buildFeeds() {
  const en = buildFeed('en', 'feed.xml');
  const ar = buildFeed('ar', 'feed-ar.xml');
  console.log(`   ✅ RSS：feed.xml（${en} 条）+ feed-ar.xml（${ar} 条）`);
}

module.exports = { buildFeeds };

if (require.main === module) buildFeeds();
