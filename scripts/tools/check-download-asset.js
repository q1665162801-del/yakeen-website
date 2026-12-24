/**
 * check-download-asset.js — 下载资产（PDF/PPTX）上线前校验
 *
 * 起因：2026-12 收到一本 260 页 / 208 MB 的花灯画册，里面有 3 处 "factory"、
 * 1 处 "manufacturing"、1 处美元金额，且 0 页技术参数。这类问题不能靠人眼看，
 * 必须在资产上线前跑一遍。
 *
 * 校验项：
 *  1. 体积上限（PDF 默认 12 MB；超过就不适合放在站点上）
 *  2. 文件名规范（全小写 kebab-case，且含年份）
 *  3. 禁词：factory / manufacturer / مصنع / USD / 价格符号
 *  4. 必备词（PPTX 文本可读时）：SASO、G-Mark、ECAS、warranty、IP
 *
 * 用法：
 *   node scripts/tools/check-download-asset.js <file> [--max-mb 12]
 *   PPTX 走内置 zip 解析（Windows 用 PowerShell Expand-Archive），PDF 只校验体积与文件名。
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const file = process.argv[2];
const maxIdx = process.argv.indexOf('--max-mb');
const MAX_MB = maxIdx >= 0 ? Number(process.argv[maxIdx + 1]) : 12;

if (!file || !fs.existsSync(file)) {
  console.error('用法: node scripts/tools/check-download-asset.js <file.pdf|file.pptx> [--max-mb 12]');
  process.exit(1);
}

const problems = [];
const name = path.basename(file);
const sizeMb = fs.statSync(file).size / 1048576;

// 1. 体积
if (sizeMb > MAX_MB) problems.push(`体积 ${sizeMb.toFixed(1)} MB，超过上限 ${MAX_MB} MB（手机端加载与索引都会吃亏）`);

// 2. 文件名
if (!/^[a-z0-9]+(-[a-z0-9]+)*\.(pdf|pptx|zip)$/.test(name)) problems.push(`文件名不合规：${name}（应为全小写 kebab-case，如 yakeen-chandelier-catalogue-2026.pdf）`);
if (!/20\d{2}/.test(name)) problems.push('文件名缺少年份（如 -2026）');

// 3/4. 文本检查（仅 PPTX）
const FORBIDDEN = [/factory/i, /manufacturer/i, /manufacturing/i, /مصنع/, /USD/i, /\$\s?\d/];
const REQUIRED = [/SASO/i, /G-Mark/i, /ECAS/i, /warrant/i, /\bIP\d{2}\b/i];

let text = '';
if (/\.pptx$/i.test(name)) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'asset-'));
  const zip = path.join(tmp, 'a.zip');
  fs.copyFileSync(file, zip);
  execFileSync('powershell', ['-NoProfile', '-Command', `Expand-Archive -LiteralPath "${zip}" -DestinationPath "${path.join(tmp, 'x')}" -Force`], { stdio: 'ignore' });
  const slidesDir = path.join(tmp, 'x', 'ppt', 'slides');
  const slides = fs.readdirSync(slidesDir).filter((f) => f.endsWith('.xml'));
  text = slides.map((f) => [...fs.readFileSync(path.join(slidesDir, f), 'utf8').matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join(' ')).join('\n');
  console.log(`幻灯片数：${slides.length}`);
}

if (text) {
  const found = FORBIDDEN.filter((re) => re.test(text));
  if (found.length) problems.push(`含禁词：${found.map((r) => r.source).join(', ')}（对外不自称工厂、不出现金额）`);
  const missing = REQUIRED.filter((re) => !re.test(text));
  if (missing.length) problems.push(`缺必备词：${missing.map((r) => r.source.replace(/\\b|\//g, '')).join(', ')}`);
}

console.log(`文件：${name}  ${sizeMb.toFixed(2)} MB`);
if (problems.length) {
  console.log('\n未通过：');
  problems.forEach((p) => console.log('  - ' + p));
  process.exit(1);
}
console.log('\n通过：体积、命名、用词检查全部合格');
