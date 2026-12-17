/**
 * build/schema-graph.js — consolidate per-page JSON-LD into a single @graph.
 *
 * Why: pages emit 5–18 separate <script type="application/ld+json"> blocks
 * (Organization, WebSite, WebPage, TechArticle, BreadcrumbList, FAQPage,
 * Service, ImageObject, ...). One @graph keeps the entity graph connected and
 * unambiguous for Google and answer engines, and cuts repeated @context noise.
 *
 * Safety: if any block on a page fails JSON.parse, the page is left untouched.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const DIST = path.join(__dirname, '..', 'dist');
const BLOCK_RE = /<script\s+type=["']application\/ld\+json["']\s*>([\s\S]*?)<\/script>/gi;

function walkHtml(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkHtml(full, acc);
    else if (entry.name.endsWith('.html')) acc.push(full);
  }
  return acc;
}

function mergePage(html) {
  const blocks = [...html.matchAll(BLOCK_RE)];
  if (blocks.length < 2) return { html, merged: false };

  const nodes = [];
  for (const b of blocks) {
    let parsed;
    try {
      parsed = JSON.parse(b[1]);
    } catch (e) {
      return { html, merged: false };
    }
    if (parsed && Array.isArray(parsed['@graph'])) nodes.push(...parsed['@graph']);
    else nodes.push(parsed);
  }

  const seen = new Set();
  const graph = [];
  for (const n of nodes) {
    if (!n || typeof n !== 'object') continue;
    const copy = { ...n };
    delete copy['@context'];
    const key = JSON.stringify(copy);
    if (seen.has(key)) continue;
    seen.add(key);
    graph.push(copy);
  }

  const merged = `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph })}</script>`;

  let out = '';
  let last = 0;
  for (let i = 0; i < blocks.length; i++) {
    out += html.slice(last, blocks[i].index);
    if (i === 0) out += merged;
    last = blocks[i].index + blocks[i][0].length;
  }
  out += html.slice(last);
  return { html: out, merged: true };
}

function consolidateSchemaGraph() {
  const files = walkHtml(DIST);
  let changed = 0;
  let saved = 0;
  for (const f of files) {
    const html = fs.readFileSync(f, 'utf8');
    const res = mergePage(html);
    if (res.merged && res.html !== html) {
      fs.writeFileSync(f, res.html, 'utf8');
      changed++;
      saved += html.length - res.html.length;
    }
  }
  console.log(`   ✅ JSON-LD @graph 合并：${changed} 页（净减 ${(saved / 1024).toFixed(1)} KB）`);
  return { changed, saved };
}

module.exports = { consolidateSchemaGraph };

if (require.main === module) {
  consolidateSchemaGraph();
}
