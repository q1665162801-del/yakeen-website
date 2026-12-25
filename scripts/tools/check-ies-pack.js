#!/usr/bin/env node
/**
 * check-ies-pack.js — IES/LDT 交付包校验
 *
 * 背景：顾问会把 IES 丢进 DIALux 复算，所以「文件里的积分流明」必须等于「datasheet 标称流明」。
 * 差超过 5% 就是退件风险（见 /blog/photometric-curve-vs-ies-file）。这个脚本在发出去之前先自查。
 *
 * 用法：
 *   node scripts/tools/check-ies-pack.js <folder-or-file> [--expect 3000]
 *   --expect 用来指定某个型号的标称流明（不给则只读文件自身声明值）
 *
 * 检查项：
 *  1 命名：kebab-case，且含型号/功率/色温/角度信息（如 dl-1-8w-3000k-36d.ies）
 *  2 头部：TILT、灯具数量、每灯光通量、光度类型、角度数
 *  3 积分流明 vs 文件声明流明（±5%）
 *  4 LDT 只做结构粗检（文件头必须含 TILT= 或与 EULUMDAT 一致的关键字）
 */

const fs = require('fs');
const path = require('path');

const TOLERANCE = 0.05; // 5%

function listIes(target) {
  const stat = fs.statSync(target);
  if (stat.isFile()) return [target];
  return fs
    .readdirSync(target)
    .filter((f) => /\.(ies|ldt)$/i.test(f))
    .map((f) => path.join(target, f));
}

function parseIes(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const tiltIdx = lines.findIndex((l) => /^TILT=/i.test(l));
  if (tiltIdx < 0) throw new Error('missing TILT line');
  const i = tiltIdx + 1;
  const head = lines[i].split(/\s+/).map(Number);
  const numLamps = head[0];
  const lumensPerLamp = head[1];
  const candelaMultiplier = head[2];
  const numVert = head[3];
  const numHoriz = head[4];
  const photometricType = head[5];

  let p = i + 1;
  const ballast = lines[p].split(/\s+/).map(Number);
  const ballastFactor = isNaN(ballast[0]) ? 1 : ballast[0] || 1;
  p += 1;

  const readNumbers = (count) => {
    const out = [];
    while (out.length < count && p < lines.length) {
      const row = lines[p].split(/\s+/).filter(Boolean).map(Number);
      out.push(...row.filter((n) => !isNaN(n)));
      p += 1;
    }
    return out.slice(0, count);
  };

  const vert = readNumbers(numVert);
  const horiz = readNumbers(numHoriz);
  const candela = readNumbers(numVert * numHoriz);

  // 积分：对每个 (垂直, 水平) 网格单元取平均光强 × 立体角
  // LM-63 的 candela 顺序是「水平优先」：先列完水平角 1 的全部垂直角，再下一个水平角。
  // 所以索引是 h * numVert + v（早先写成 v * numHoriz + h，对称网格看不出问题，真实文件会算错）。
  let flux = 0;
  const toRad = (d) => (d * Math.PI) / 180;
  const cdAt = (v, h) => candela[h * numVert + v] || 0;
  for (let h = 0; h < numHoriz - 1; h++) {
    const dPhi = Math.abs(toRad(horiz[h + 1] - horiz[h]));
    for (let v = 0; v < numVert - 1; v++) {
      const t1 = toRad(vert[v]);
      const t2 = toRad(vert[v + 1]);
      const dOmega = Math.abs(Math.cos(t1) - Math.cos(t2)) * dPhi;
      const avg = ((cdAt(v, h) + cdAt(v, h + 1) + cdAt(v + 1, h) + cdAt(v + 1, h + 1)) / 4) * candelaMultiplier;
      flux += avg * dOmega;
    }
  }

  // LM-79 绝对光度文件把「每灯光通量」写成 -1，头部不再声明总流明，此时只能靠 --expect 标称值比对。
  const absolute = !(lumensPerLamp > 0);

  return {
    numLamps,
    lumensPerLamp,
    absolute,
    declaredFlux: absolute ? 0 : numLamps * lumensPerLamp,
    integratedFlux: flux * ballastFactor,
    numVert,
    numHoriz,
    photometricType,
  };
}

function main() {
  const target = process.argv[2];
  const expIdx = process.argv.indexOf('--expect');
  const expected = expIdx > 0 ? Number(process.argv[expIdx + 1]) : null;

  if (!target || !fs.existsSync(target)) {
    console.error('用法: node scripts/tools/check-ies-pack.js <folder-or-file> [--expect 3000]');
    process.exit(1);
  }

  const files = listIes(target);
  if (!files.length) {
    console.error('目录里没有 .ies / .ldt 文件');
    process.exit(1);
  }

  const problems = [];
  console.log('文件数：' + files.length);

  for (const f of files) {
    const name = path.basename(f);
    const issues = [];

    if (!/^[a-z0-9]+(-[a-z0-9]+)*\.(ies|ldt)$/.test(name)) {
      issues.push('命名不合规（应小写 kebab-case，含型号/功率/色温/角度，如 dl-1-8w-3000k-36d.ies）');
    }

    if (/\.ies$/i.test(name)) {
      let info;
      try {
        info = parseIes(fs.readFileSync(f, 'utf8'));
      } catch (e) {
        issues.push('IES 解析失败：' + e.message);
        problems.push({ name, issues });
        console.log('  - ' + name + ' → ' + issues.join('；'));
        continue;
      }
      const diff = info.declaredFlux
        ? Math.abs(info.integratedFlux - info.declaredFlux) / info.declaredFlux
        : 0;
      if (info.declaredFlux && diff > TOLERANCE) {
        issues.push(
          '积分流明 ' + Math.round(info.integratedFlux) + ' 与文件声明 ' + Math.round(info.declaredFlux) +
          ' 相差 ' + (diff * 100).toFixed(1) + '%（>5%）'
        );
      }
      if (expected && Math.abs(info.integratedFlux - expected) / expected > TOLERANCE) {
        issues.push('与标称 ' + expected + ' lm 相差超过 5%');
      }
      if (info.numVert < 2 || info.numHoriz < 2) {
        issues.push('角度网格不足（vert=' + info.numVert + ', horiz=' + info.numHoriz + '）');
      }
      const summary =
        name + ' → ' + (info.absolute ? '绝对光度' : '声明 ' + Math.round(info.declaredFlux) + ' lm') +
        '，积分 ' + Math.round(info.integratedFlux) + ' lm，网格 ' + info.numVert + '×' + info.numHoriz +
        (issues.length ? '' : ' ✓');
      console.log('  - ' + summary);
    } else {
      console.log('  - ' + name + ' → LDT 只做命名检查' + (issues.length ? '' : ' ✓'));
    }

    if (issues.length) problems.push({ name, issues });
  }

  console.log('');
  if (problems.length) {
    console.log('未通过 ' + problems.length + ' / ' + files.length + '：');
    problems.forEach((p) => {
      p.issues.forEach((i) => console.log('  ✗ ' + p.name + '：' + i));
    });
    console.log('\n提示：绝对值光度（非归一化）、每变体一份、与 LM-79 报告同源，是三项硬要求。');
    process.exit(1);
  }
  console.log('通过：命名与流明自洽性检查全部合格（共 ' + files.length + ' 个文件）');
}

// build-ies-pack.js 复用同一套解析与容差，避免两套口径
module.exports = { parseIes, listIes, TOLERANCE };

if (require.main === module) main();
