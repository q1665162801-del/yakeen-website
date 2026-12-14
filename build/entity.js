/**
 * build/entity.js — 实体事实的单一事实源
 *
 * 为什么：/what-is-yakeen 与 llms.txt 讲的是同一批事实。两处手写就一定漂移，
 * 而互相矛盾的信号对模型比没有信号更糟（模型遇到矛盾会挑它更信的一侧，通常
 * 不是官网）。所以事实只写在 src/data/entity.json，构建时同时渲染成：
 *   1. dist/what-is-yakeen.html 正文（一句一个结论，便于整句引用）
 *   2. dist/llms.txt 的对应段落
 *
 * 两个输出里都留了 <!--ENTITY_FACTS--> 占位符，缺一个就说明模板改漏了，
 * 这里只替换存在的那个并打印实际替换数，不静默通过。
 */

const fs = require('fs');
const path = require('path');
const { ROOT, DIST } = require('./config');

const MARKER = '<!--ENTITY_FACTS-->';
const DATA = path.join(ROOT, 'src', 'data', 'entity.json');

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function renderHtml(data) {
  return data.groups
    .map(
      (g) =>
        `      <h2>${esc(g.title)}</h2>\n      <ul>\n` +
        g.facts.map((f) => `        <li>${esc(f)}</li>`).join('\n') +
        `\n      </ul>`
    )
    .join('\n\n');
}

function renderText(data) {
  return data.groups
    .map((g) => `### ${g.title}\n\n${g.facts.map((f) => `- ${f}`).join('\n')}`)
    .join('\n\n');
}

function buildEntity() {
  const data = JSON.parse(fs.readFileSync(DATA, 'utf8'));
  const facts = data.groups.reduce((n, g) => n + g.facts.length, 0);

  const targets = [
    { file: path.join(DIST, 'what-is-yakeen.html'), body: renderHtml(data) },
    { file: path.join(DIST, 'llms.txt'), body: renderText(data) },
  ];

  let replaced = 0;
  for (const t of targets) {
    if (!fs.existsSync(t.file)) continue;
    const before = fs.readFileSync(t.file, 'utf8');
    if (!before.includes(MARKER)) continue;
    fs.writeFileSync(t.file, before.split(MARKER).join(t.body));
    replaced++;
  }

  console.log(`  ✓ entity: ${facts} 条事实 → 已写入 ${replaced}/${targets.length} 个输出`);
  return { facts, replaced };
}

module.exports = { buildEntity };
