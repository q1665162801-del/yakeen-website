#!/usr/bin/env node
/**
 * build-ies-pack.js — 把原始 .ies / .ldt / LM-79 文件组装成可交付的 IES 包
 *
 * 背景：工厂发来的文件命名五花八门（中文名、空格、大写、无功率无角度），
 * 直接转给顾问等于把退件理由一起转过去。这个脚本把「命名 → 校验 → 清单 → 压缩包」
 * 四步固定成一条命令，产出发给客户（或随投标文件提交）的那个 zip。
 *
 * 用法：
 *   node scripts/tools/build-ies-pack.js <pack-dir> [--out <dir>]
 *   node scripts/tools/build-ies-pack.js --selftest
 *
 * <pack-dir> 里需要 pack.json：
 * {
 *   "pack": "yakeen-downlights-dl1-2026",
 *   "revision": "R0",
 *   "issueDate": "2026-12-25",
 *   "variants": [
 *     { "typeMark": "DL-1", "watt": 8, "cct": 3000, "beam": 36, "nominalLumens": 720,
 *       "ies": "raw/DL1 8W.ies", "ldt": "raw/DL1.LDT", "lm79": "raw/DL1-LM79.pdf" }
 *   ]
 * }
 * ies / ldt / lm79 三个字段至少要有一个光度文件（ies 或 ldt）。
 *
 * 产出（默认 <pack-dir>/_build）：
 *   ies/<type-mark>-<watt>w-<cct>k-<beam>d.ies
 *   lm79/<type-mark>-<watt>w-<cct>k-<beam>d-lm79.pdf
 *   00-ies-request-sheet.pdf
 *   manifest.csv   ← 每个文件的字节数、SHA-256、声明/积分流明、偏差
 *   <pack>.zip
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { parseIes, TOLERANCE } = require('./check-ies-pack');

const REQUEST_SHEET = path.join(__dirname, '..', '..', 'assets', 'downloads', 'yakeen-ies-request-sheet-2026.pdf');

function slug(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function rel(packDir, p) {
  return path.isAbsolute(p) ? p : path.join(packDir, p);
}

function readPack(packDir) {
  const file = path.join(packDir, 'pack.json');
  if (!fs.existsSync(file)) throw new Error('找不到 pack.json：' + file);
  const pack = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!pack.pack) throw new Error('pack.json 缺少 pack 字段（压缩包名）');
  if (!Array.isArray(pack.variants) || !pack.variants.length) throw new Error('pack.json 的 variants 为空');
  return pack;
}

function variantBase(v) {
  const missing = ['typeMark', 'watt', 'cct', 'beam'].filter((k) => v[k] === undefined || v[k] === '');
  if (missing.length) throw new Error('变体缺少字段：' + missing.join(', ') + '（' + JSON.stringify(v) + '）');
  return slug(v.typeMark + '-' + v.watt + 'w-' + v.cct + 'k-' + v.beam + 'd');
}

function copyInto(srcPath, destDir, destName, log) {
  const buf = fs.readFileSync(srcPath);
  fs.writeFileSync(path.join(destDir, destName), buf);
  log.push({ file: destName, bytes: buf.length, sha256: sha256(buf) });
  return buf;
}

function build(packDir, outDir) {
  const pack = readPack(packDir);
  const errors = [];
  const rows = [];
  const copied = [];

  fs.rmSync(outDir, { recursive: true, force: true });
  const iesDir = path.join(outDir, 'ies');
  const lm79Dir = path.join(outDir, 'lm79');
  fs.mkdirSync(iesDir, { recursive: true });
  fs.mkdirSync(lm79Dir, { recursive: true });

  for (const v of pack.variants) {
    let base;
    try {
      base = variantBase(v);
    } catch (e) {
      errors.push(e.message);
      continue;
    }

    if (!v.ies && !v.ldt) {
      errors.push(base + '：没有 ies 或 ldt 文件');
      continue;
    }

    const row = {
      typeMark: v.typeMark,
      watt: v.watt,
      cct: v.cct,
      beam: v.beam,
      nominal: v.nominalLumens || '',
      declared: '',
      integrated: '',
      delta: '',
      grid: '',
      file: '',
      bytes: '',
      sha256: '',
    };

    if (v.ies) {
      const src = rel(packDir, v.ies);
      if (!fs.existsSync(src)) {
        errors.push(base + '：找不到 ' + v.ies);
      } else {
        const destName = base + '.ies';
        const buf = copyInto(src, iesDir, destName, copied);
        row.file = 'ies/' + destName;
        row.bytes = buf.length;
        row.sha256 = sha256(buf);
        try {
          const info = parseIes(buf.toString('utf8'));
          row.declared = info.absolute ? '' : Math.round(info.declaredFlux);
          row.integrated = Math.round(info.integratedFlux);
          row.grid = info.numVert + 'x' + info.numHoriz;
          if (info.numVert < 2 || info.numHoriz < 2) {
            errors.push(base + '：角度网格不足（' + row.grid + '）');
          }
          if (info.declaredFlux) {
            const diff = Math.abs(info.integratedFlux - info.declaredFlux) / info.declaredFlux;
            row.delta = (diff * 100).toFixed(1) + '%';
            if (diff > TOLERANCE) errors.push(base + '：积分与声明差 ' + row.delta + '（>5%）');
          } else if (!info.absolute) {
            errors.push(base + '：头部既无有效流明也不是绝对光度');
          }
          if (v.nominalLumens) {
            const d2 = Math.abs(info.integratedFlux - v.nominalLumens) / v.nominalLumens;
            if (d2 > TOLERANCE) {
              errors.push(base + '：积分 ' + Math.round(info.integratedFlux) + ' lm 与标称 ' + v.nominalLumens + ' lm 差 ' + (d2 * 100).toFixed(1));
            }
          }
        } catch (e) {
          errors.push(base + '：IES 解析失败（' + e.message + '）');
        }
      }
    }

    if (v.ldt) {
      const src = rel(packDir, v.ldt);
      if (!fs.existsSync(src)) errors.push(base + '：找不到 ' + v.ldt);
      else copyInto(src, iesDir, base + '.ldt', copied);
    }

    if (v.lm79) {
      const src = rel(packDir, v.lm79);
      if (!fs.existsSync(src)) errors.push(base + '：找不到 ' + v.lm79);
      else copyInto(src, lm79Dir, base + '-lm79' + path.extname(src).toLowerCase(), copied);
    } else {
      errors.push(base + '：缺 LM-79 报告（顾问会要求光度与报告同源）');
    }

    rows.push(row);
  }

  if (fs.existsSync(REQUEST_SHEET)) {
    copyInto(REQUEST_SHEET, outDir, '00-ies-request-sheet.pdf', copied);
  }

  if (errors.length) {
    console.error('未通过 ' + errors.length + ' 项：');
    errors.forEach((e) => console.error('  ✗ ' + e));
    console.error('\n未生成压缩包。修掉上面几项再跑一次。');
    return { ok: false, errors, rows };
  }

  // manifest.csv —— 发给客户的那份「每个文件是什么、多少字节、哈希多少」
  const header = ['type_mark', 'watt', 'cct_k', 'beam_deg', 'nominal_lm', 'declared_lm', 'integrated_lm', 'delta_pct', 'grid', 'file', 'bytes', 'sha256'];
  const lines = [header.join(',')];
  for (const r of rows) {
    lines.push([r.typeMark, r.watt, r.cct, r.beam, r.nominal, r.declared, r.integrated, r.delta, r.grid, r.file, r.bytes, r.sha256].join(','));
  }
  lines.push('');
  lines.push(['# pack', pack.pack].join(','));
  lines.push(['# revision', pack.revision || 'R0'].join(','));
  lines.push(['# issue_date', pack.issueDate || new Date().toISOString().slice(0, 10)].join(','));
  fs.writeFileSync(path.join(outDir, 'manifest.csv'), lines.join('\n') + '\n', 'utf8');

  fs.copyFileSync(path.join(packDir, 'pack.json'), path.join(outDir, 'pack.json'));

  const zipPath = path.join(outDir, slug(pack.pack) + '.zip');
  const psZip = zipPath.replace(/'/g, "''");
  execFileSync('powershell', [
    '-NoProfile',
    '-Command',
    "Compress-Archive -Path '" + path.join(outDir, '*').replace(/'/g, "''") + "' -DestinationPath '" + psZip + "' -Force",
  ], { stdio: 'pipe' });

  return { ok: true, rows, copied, zipPath, outDir };
}

// ---------- 自测：用合成文件跑通整条流水线（合成文件用完即删，不对外发布） ----------

function synthIes(totalLumens, beamFwhm) {
  const numLamps = 1;
  const vert = [0, 10, 20, 30, 40, 50, 60, 75, 90];
  const horiz = [0, 22.5, 45, 67.5, 90];
  const h2 = beamFwhm / 2;
  const shape = (deg) => Math.pow(Math.cos(Math.min(deg, 90) * Math.PI / 180), 2) * Math.exp(-Math.pow(deg / h2, 2) * 0.6);
  const grid = [];
  let raw = 0;
  const toRad = (d) => (d * Math.PI) / 180;
  const val = (v, h) => (vert[v] > 90 ? 0 : shape(vert[v]) * (1 - 0.15 * Math.abs(horiz[h] - 45) / 45));
  for (let h = 0; h < horiz.length - 1; h++) {
    for (let v = 0; v < vert.length - 1; v++) {
      const dOmega = Math.abs(Math.cos(toRad(vert[v])) - Math.cos(toRad(vert[v + 1]))) * Math.abs(toRad(horiz[h + 1] - horiz[h]));
      raw += ((val(v, h) + val(v, h + 1) + val(v + 1, h) + val(v + 1, h + 1)) / 4) * dOmega;
    }
  }
  const k = totalLumens / raw;
  for (let h = 0; h < horiz.length; h++) {
    for (let v = 0; v < vert.length; v++) grid.push((val(v, h) * k).toFixed(1));
  }
  return [
    'IESNA:LM-63-2002',
    '[TEST] SELFTEST SYNTHETIC — not for design',
    '[MANUFAC] Yakeen Lighting',
    'TILT=NONE',
    '1 -1 1 ' + vert.length + ' ' + horiz.length + ' 1 1 0.09 0.09 0',
    '1 1 8.0',
    vert.join(' '),
    horiz.join(' '),
    grid.join(' '),
  ].join('\n') + '\n';
}

function selftest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iespack-'));
  const rawDir = path.join(tmp, 'raw');
  fs.mkdirSync(rawDir);
  const specs = [
    { typeMark: 'DL-1', watt: 8, cct: 3000, beam: 36, nominal: 720 },
    { typeMark: 'DL-2', watt: 12, cct: 4000, beam: 24, nominal: 1150 },
    { typeMark: 'ST-1', watt: 15, cct: 2700, beam: 15, nominal: 950 },
  ];
  const variants = specs.map((s, i) => {
    const f = path.join(rawDir, 'RAW FILE ' + (i + 1) + '.ies');
    fs.writeFileSync(f, synthIes(s.nominal, s.beam));
    const pdf = path.join(rawDir, 'LM79-' + (i + 1) + '.pdf');
    fs.writeFileSync(pdf, '%PDF-1.4 synthetic placeholder for pipeline test\n');
    return { typeMark: s.typeMark, watt: s.watt, cct: s.cct, beam: s.beam, nominalLumens: s.nominal, ies: 'raw/' + path.basename(f), lm79: 'raw/' + path.basename(pdf) };
  });
  fs.writeFileSync(path.join(tmp, 'pack.json'), JSON.stringify({ pack: 'selftest-pack', revision: 'R0', issueDate: '2026-01-01', variants }, null, 2));

  const res = build(tmp, path.join(tmp, '_build'));
  if (res.ok) {
    console.log('自测通过：' + res.rows.length + ' 个变体，压缩包 ' + path.basename(res.zipPath));
    console.log(fs.readFileSync(path.join(res.outDir, 'manifest.csv'), 'utf8').split('\n').slice(0, 4).join('\n'));
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  return res.ok ? 0 : 1;
}

function main() {
  if (process.argv.includes('--selftest')) process.exit(selftest());

  const packDir = process.argv[2];
  if (!packDir || !fs.existsSync(packDir)) {
    console.error('用法: node scripts/tools/build-ies-pack.js <pack-dir> [--out <dir>]');
    console.error('      node scripts/tools/build-ies-pack.js --selftest');
    process.exit(1);
  }
  const outIdx = process.argv.indexOf('--out');
  const outDir = outIdx > 0 ? path.resolve(process.argv[outIdx + 1]) : path.join(path.resolve(packDir), '_build');

  const res = build(path.resolve(packDir), outDir);
  if (!res.ok) process.exit(1);

  console.log('变体 ' + res.rows.length + ' 个，文件 ' + res.copied.length + ' 个');
  for (const r of res.rows) {
    console.log('  - ' + r.file + ' → 标称 ' + (r.nominal || '—') + ' lm，积分 ' + r.integrated + ' lm，网格 ' + r.grid);
  }
  console.log('\n压缩包：' + res.zipPath);
  console.log('清单：' + path.join(res.outDir, 'manifest.csv'));
}

if (require.main === module) main();

module.exports = { build };
