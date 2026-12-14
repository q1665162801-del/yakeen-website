/**
 * scripts/gsc/pull.js — 从 Google Search Console API 拉取最新搜索表现，存为快照
 *
 * 一次设置服务账号后，永久无界面一键拉取。
 *
 * 用法:
 *   node scripts/gsc/pull.js                         # 拉最近 28 天，存到 gsc-data/<今天>
 *   node scripts/gsc/pull.js --days 7                # 拉最近 7 天
 *   node scripts/gsc/pull.js --days 90 --compare     # 拉 90 天并自动和上次快照对比
 *   node scripts/gsc/pull.js --no-compare            # 只拉取不对比
 *
 * 凭证: scripts/gsc/credentials.json（服务账号 JSON，已 gitignore）
 *   该服务账号邮箱需在 GSC 后台添加为站点的「受限」用户，详见脚本启动时的指引。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const SCRIPT_DIR = __dirname;
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..', '..');
const CRED_FILE = path.join(SCRIPT_DIR, 'credentials.json');
const DATA_ROOT = path.join(REPO_ROOT, 'gsc-data');
const DEFAULT_SITE = 'https://www.yakeenlighting.com/';
const SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly';

/* ---------------- 参数解析 ---------------- */
function parseArgs(argv) {
  const a = { days: 28, site: DEFAULT_SITE, out: null, compare: true };
  for (let i = 0; i < argv.length; i++) {
    switch (argv[i]) {
      case '--days': a.days = parseInt(argv[++i], 10); break;
      case '--site': a.site = argv[++i]; break;
      case '--out': a.out = argv[++i]; break;
      case '--compare': a.compare = true; break;
      case '--no-compare': a.compare = false; break;
    }
  }
  return a;
}

/* ---------------- 凭证指引 ---------------- */
function printSetupGuide() {
  console.error(`
═══ 缺少 GSC 凭证 ═══
未找到: ${CRED_FILE}

请按以下步骤一次性设置（约 5 分钟，之后永久无界面）：

1. 打开 https://console.cloud.google.com/ ，用管理 GSC 的那个 Google 账号登录
2. 顶部选或新建一个项目 → 搜索 "Google Search Console API" → 点「启用」
3. 左侧菜单「IAM 和管理」→「服务账号」→「创建服务账号」
     - 名称随便填（如 yakeen-gsc），角色选「无」或「Viewer」即可
4. 创建后点进该服务账号 → 「密钥」标签 → 「添加密钥」→「创建新密钥」→ 类型选「JSON」→ 下载
5. 把下载的 JSON 文件重命名为 credentials.json，放到：
     ${CRED_FILE}
6. 打开 https://search.google.com/search-console → 选 yakeenlighting.com 资源
     → 右上角「设置」→「用户和权限」→「添加用户」
     → 粘贴服务账号邮箱（形如 xxx@xxx.iam.gserviceaccount.com，在 JSON 的 client_email 字段）
     → 权限选「受限」（足够读取数据）
7. 回到这里重跑：node scripts/gsc/pull.js

零成本：Search Console API 完全免费，无配额限制。
`);
}

/* ---------------- CSV 序列化 ---------------- */
function csvEscape(v) {
  const s = String(v);
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function toCsv(rows, header) {
  return [header, ...rows].map(r => r.map(csvEscape).join(',')).join('\n') + '\n';
}

/* ---------------- 日期工具 ---------------- */
function fmtDate(d) {
  return d.toISOString().slice(0, 10); // YYYY-MM-DD (UTC)
}

/* ---------------- GSC API 拉取（分页） ---------------- */
async function fetchAll(auth, siteUrl, startDate, endDate, dimension) {
  const token = await auth.getAccessToken();
  const encSite = encodeURIComponent(siteUrl);
  const url = `https://searchconsole.googleapis.com/webmasters/v3/sites/${encSite}/searchAnalytics/query`;
  const all = [];
  let startRow = 0;
  const rowLimit = 25000;
  while (true) {
    const body = { startDate, endDate, dimensions: [dimension], rowLimit, startRow };
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`GSC API ${dimension} 失败 (${res.status}): ${txt.slice(0, 500)}`);
    }
    const data = await res.json();
    const rows = data.rows || [];
    for (const r of rows) {
      all.push({
        key: r.keys[0],
        clicks: r.clicks || 0,
        impressions: r.impressions || 0,
        ctr: r.ctr || 0,
        position: r.position || 0,
      });
    }
    if (rows.length < rowLimit) break;
    startRow += rowLimit;
    if (startRow > 100000) break; // 安全阀
  }
  return all;
}

function rowsToCsvRows(rows) {
  return rows.map(r => [r.key, r.clicks, r.impressions, (r.ctr * 100).toFixed(2) + '%', r.position.toFixed(2)]);
}

/* ---------------- main ---------------- */
async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (!fs.existsSync(CRED_FILE)) {
    printSetupGuide();
    process.exit(2);
  }

  let creds;
  try {
    creds = JSON.parse(fs.readFileSync(CRED_FILE, 'utf8'));
  } catch (e) {
    console.error('凭证 JSON 解析失败: ' + e.message);
    process.exit(2);
  }
  const clientEmail = creds.client_email;
  if (!clientEmail) {
    console.error('credentials.json 缺少 client_email 字段，请确认下载的是服务账号 JSON。');
    process.exit(2);
  }

  // GSC 数据通常滞后 2~3 天，endDate 取今天 -3
  const today = new Date();
  const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - 3));
  const start = new Date(end.getTime() - (args.days - 1) * 86400000);
  const startDate = fmtDate(start), endDate = fmtDate(end);

  const outDir = args.out
    ? (path.isAbsolute(args.out) ? args.out : path.resolve(args.out))
    : path.join(DATA_ROOT, fmtDate(today));

  console.log(`拉取 GSC 数据: 站点=${args.site}  范围=${startDate} ~ ${endDate} (${args.days} 天)`);
  console.log(`服务账号: ${clientEmail}`);

  let GoogleAuth;
  try {
    ({ GoogleAuth } = require('google-auth-library'));
  } catch {
    console.error('缺少依赖 google-auth-library，请先运行: npm install google-auth-library --save-dev');
    process.exit(2);
  }
  const auth = new GoogleAuth({ credentials: creds, scopes: [SCOPE] });

  let qRows, pRows;
  try {
    [qRows, pRows] = await Promise.all([
      fetchAll(auth, args.site, startDate, endDate, 'query'),
      fetchAll(auth, args.site, startDate, endDate, 'page'),
    ]);
  } catch (e) {
    console.error('\n拉取失败: ' + e.message);
    console.error('常见原因：服务账号邮箱未在 GSC 后台添加为该站点用户，或权限不足。');
    process.exit(1);
  }

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'queries.csv'), '\uFEFF' + toCsv(rowsToCsvRows(qRows), ['query', 'clicks', 'impressions', 'ctr', 'position']), 'utf8');
  fs.writeFileSync(path.join(outDir, 'pages.csv'), '\uFEFF' + toCsv(rowsToCsvRows(pRows), ['page', 'clicks', 'impressions', 'ctr', 'position']), 'utf8');
  const meta = {
    pulledAt: new Date().toISOString(),
    site: args.site,
    startDate, endDate, days: args.days,
    queryCount: qRows.length, pageCount: pRows.length,
    totalImpressions: qRows.reduce((s, r) => s + r.impressions, 0),
    totalClicks: qRows.reduce((s, r) => s + r.clicks, 0),
  };
  fs.writeFileSync(path.join(outDir, 'meta.json'), JSON.stringify(meta, null, 2), 'utf8');
  console.log(`\n✅ 已写入快照: ${outDir}`);
  console.log(`   查询 ${qRows.length} 条 / 页面 ${pRows.length} 条 / 总展示 ${meta.totalImpressions} / 总点击 ${meta.totalClicks}`);

  /* ---------------- 自动对比上次快照 ---------------- */
  if (args.compare) {
    const dirs = fs.readdirSync(DATA_ROOT, { withFileTypes: true })
      .filter(d => d.isDirectory())
      .map(d => d.name)
      .filter(n => n !== path.basename(outDir))
      .sort();
    if (dirs.length) {
      const prev = dirs[dirs.length - 1];
      console.log(`\n── 自动对比上次快照 ${prev} → ${path.basename(outDir)} ──`);
      try {
        const out = execSync(`node "${path.join(SCRIPT_DIR, 'compare.js')}" "${path.join(DATA_ROOT, prev)}" "${outDir}"`, { encoding: 'utf8' });
        console.log(out);
      } catch (e) {
        console.error('对比失败: ' + (e.stderr || e.message));
      }
    } else {
      console.log('\n（无历史快照可对比，这是第一个快照。下次拉取会自动对比。）');
      console.log('手动对比示例: node scripts/gsc/compare.js gsc-data/2026-12-04 ' + outDir);
    }
  }
}

main().catch(e => { console.error(e); process.exit(1); });
