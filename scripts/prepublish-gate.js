// scripts/prepublish-gate.js — 发布前门禁（在 dist 上运行）
// 用法: npm run gate   （先 npm run build）
// 覆盖 build/audit.js 未包含、且历史上踩过坑的四类问题：
//   1. 可见 FAQ 数量 vs FAQPage schema 实体数（曾因 10 条静默截断而丢失 FAQ）
//   2. 阿语页面深度（AR 正文字数 < EN 65% 视为薄页；EN 有 Short answer 而 AR 没有）
//   3. 非照明内容混入（鞋类/机械/纺织/皮革等无关品类不得进入标题/描述/标题层级）
//   4. 身份表述（不得把 Yakeen 写成 manufacturer / 第一人称制造表述）
//   5. 阿语术语（SASO 2902 等标准号必须拉丁写法，不得用阿语字母拼写标准号）

const fs = require('fs');
const path = require('path');

const DIST = path.join(__dirname, '..', 'dist');

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

const files = walk(DIST).map(f => ({
  file: f,
  rel: path.relative(DIST, f).replace(/\\/g, '/'),
  html: fs.readFileSync(f, 'utf8'),
}));
const byRel = new Map(files.map(p => [p.rel, p]));

const results = [];
function check(name, hits) {
  results.push({ name, ok: hits.length === 0, hits });
}

// 1. Title 20-60 / Description 80-160
{
  const hits = [];
  for (const p of files) {
    const t = p.html.match(/<title>([^<]+)<\/title>/);
    if (!t) { hits.push(`${p.rel}: 缺 title`); continue; }
    if (t[1].length < 20 || t[1].length > 60) hits.push(`${p.rel}: title 长度 ${t[1].length}`);
    const d = p.html.match(/<meta name="description" content="([^"]+)"/);
    if (!d) { hits.push(`${p.rel}: 缺 description`); continue; }
    if (d[1].length < 80 || d[1].length > 160) hits.push(`${p.rel}: description 长度 ${d[1].length}`);
  }
  check('Title/Description 长度', hits);
}

// 2. FAQ 可见数量 vs FAQPage schema 实体数 + JSON-LD 合法性
// 可见条数用 build/jsonld.js 的 collectFaqPairs 统计（h3/h4+p、faq-question、
// summary、accordion 四种结构全覆盖），与 schema 提取器同源；只数 .faq-item
// 会漏掉整站多数 h3+p 版式的 FAQ 页（2026-12-24 复核发现）。
{
  const { collectFaqPairs } = require('../build/jsonld');
  const hits = [];
  for (const p of files) {
    const visible = Math.max(
      collectFaqPairs(p.html).length,
      (p.html.match(/class="faq-item\b/g) || []).length
    );
    let entities = 0;
    let hasFaqPage = false;
    for (const m of p.html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
      try {
        const data = JSON.parse(m[1]);
        // 页面可能输出单对象、数组，或 @graph 包裹
        const roots = Array.isArray(data) ? data : (Array.isArray(data['@graph']) ? data['@graph'] : [data]);
        for (const item of roots) {
          if (item && item['@type'] === 'FAQPage') {
            hasFaqPage = true;
            entities += (item.mainEntity || []).length;
          }
        }
      } catch (e) {
        hits.push(`${p.rel}: JSON-LD 解析失败 (${e.message})`);
      }
    }
    if (visible > 0 && !hasFaqPage) hits.push(`${p.rel}: 可见 FAQ ${visible} 条但无 FAQPage schema`);
    if (visible !== entities && (visible > 0 || hasFaqPage)) {
      hits.push(`${p.rel}: 可见 FAQ ${visible} 条 ≠ schema ${entities} 条`);
    }
  }
  check('FAQ 可见/Schema 一致性', hits);
}

// 3. 阿语页面深度（与 EN 配对比较正文词数）
{
  const wordCount = (html) => {
    const body = html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ');
    return body.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(s => /[\u0600-\u06FFA-Za-z0-9]/.test(s)).length;
  };
  const hits = [];
  for (const p of files) {
    if (!p.rel.endsWith('-ar.html')) continue;
    const enRel = p.rel.endsWith('/index-ar.html')
      ? p.rel.replace(/\/index-ar\.html$/, '/index.html')
      : p.rel.replace(/-ar\.html$/, '.html');
    const en = byRel.get(enRel);
    if (!en) continue;
    const arW = wordCount(p.html);
    const enW = wordCount(en.html);
    if (enW >= 300 && arW / enW < 0.65) hits.push(`${p.rel}: AR ${arW} 词 / EN ${enW} 词 = ${(arW / enW).toFixed(2)}`);
    if (/Short answer\./.test(en.html) && !/الإجابة المختصرة|باختصار|الخلاصة/.test(p.html)) {
      hits.push(`${p.rel}: EN 有 Short answer，AR 缺「الإجابة المختصرة」`);
    }
  }
  check('阿语深度（薄页/短答案对齐）', hits);
}

// 4. 非照明内容混入 — 标题/描述/H1/H2/H3/FAQ 问题不得出现无关品类
// （通用合规文章里作为对比举例的一句话不拦截；成段/成章节/成 FAQ 才违规）
// 白名单：照明语境里的合法用法——零售照明细分「Fashion and apparel」、
// HS 第 85 章官方名称「Electrical machinery and equipment」。
{
  const offTopic = /\b(shoes?|footwear|machinery|leather|textiles?|apparel|garments?)\b/i;
  const whitelist = [
    /fashion and apparel/i,
    /electrical machinery and equipment/i,
  ];
  const hits = [];
  for (const p of files) {
    const title = (p.html.match(/<title>([^<]+)<\/title>/) || [])[1] || '';
    const desc = (p.html.match(/<meta name="description" content="([^"]+)"/) || [])[1] || '';
    const h1 = (p.html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || '';
    const h2s = [...p.html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map(m => m[1]);
    const h3s = [...p.html.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>/g)].map(m => m[1]);
    const faqQ = [...p.html.matchAll(/<div[^>]*class="faq-question"[^>]*>([\s\S]*?)<\/div>/g)].map(m => m[1]);
    const groups = [['title', [title]], ['description', [desc]], ['h1', [h1]], ['h2', h2s], ['h3', h3s], ['faq-question', faqQ]];
    for (const [label, texts] of groups) {
      for (const raw of texts) {
        const text = raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if (whitelist.some(re => re.test(text))) continue;
        const m = text.match(offTopic);
        if (m) hits.push(`${p.rel}: ${label} 含非照明品类 "${m[0]}"（${text.slice(0, 60)}）`);
      }
    }
  }
  check('非照明内容混入', hits);
}

// 5. 身份表述 — 不得把 Yakeen 写成 manufacturer / 第一人称制造
{
  const hits = [];
  const phrases = [
    'we manufacture', 'we produce', 'we fabricate', 'we build in our',
    'our factory', 'our own factory', 'our facility', 'our plant',
    'our workshop', 'our production line',
    'in-house manufacturing', 'manufactured in-house',
    'نصنع', 'مصنعنا', 'منشأتنا', 'منشأة إنتاج',
  ];
  for (const p of files) {
    const body = p.html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ');
    for (const m of body.matchAll(/\byakeen\b[^<>\n]{0,40}\bmanufacturers?\b|\bmanufacturers?\b[^<>\n]{0,20}\byakeen\b/gi)) {
      // 与 build/audit.js 一致：仅豁免问题标题 + 紧邻答案明确否认的 FAQ。
      const headingOpen = body.lastIndexOf('<h3', m.index);
      const previousHeadingClose = body.lastIndexOf('</h3>', m.index);
      const headingClose = body.indexOf('</h3>', m.index);
      if (headingOpen > previousHeadingClose && headingClose !== -1) {
        const heading = body.slice(headingOpen, headingClose);
        const answer = body.slice(headingClose + 5).match(/^\s*<p\b[^>]*>([\s\S]*?)<\/p>/i);
        const answerText = answer && answer[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if (/[?؟]/.test(heading) && answerText && /^(?:no\b|لا(?=\s|،|\.|,|:)|ليست?(?=\s|،|\.|,|:))/i.test(answerText)) continue;
      }
      hits.push(`${p.rel}: "${m[0].replace(/\s+/g, ' ').trim().slice(0, 80)}"`);
    }
    const lower = p.html.toLowerCase();
    for (const phrase of phrases) {
      if (lower.includes(phrase)) hits.push(`${p.rel}: 第一人称 "${phrase}"`);
    }

    // 表格里的「责任方 = 工厂」形态。第一人称列表抓不到这种，但它在合规页面
    // 里最常见（交付流程表、文件清单表把签发方写成 Factory / المصنع）。
    // 官方文件名称（Manufacturer DoC / إعلان مطابقة المصنع）和审核流程
    // （factory audit / تدقيق المصنع）不在此列，所以只匹配「整格只有工厂」和
    // 「工厂 + 机构」两种形态。
    const bare = /\<td[^>]*\>\s*(?:<[^>]+>\s*)*(?:Factor(?:y|ies)|المصنع|المصانع)(?:\s*<[^>]+>)*\s*\<\/td\>/gi;
    for (const m of body.matchAll(bare)) {
      hits.push(`${p.rel}: 责任方被写成工厂 "${m[0].replace(/<[^>]+>/g, '').trim()}"`);
    }
    const plus = /(?:Factor(?:y|ies)|المصنع)\s*\+\s*(?:test|lab|جهة|مختبر)/gi;
    for (const m of body.matchAll(plus)) {
      hits.push(`${p.rel}: 自称工厂 "${m[0].replace(/\s+/g, ' ').trim()}"`);
    }
  }
  check('身份表述（非制造商）', hits);
}

// 6. 阿语术语 — 标准编号必须拉丁写法（AR-SEO内容原则.md §1）
// 违规形态：阿语字母拼写的机构名 + 标准号（如「ساسو 2902」）；机构名单独出现
// （"شهادة ساسو"）是该机构的阿语名称，属允许写法，这里不拦。
{
  const hits = [];
  for (const p of files) {
    if (!p.rel.endsWith('-ar.html')) continue;
    for (const m of p.html.matchAll(/[\u0621-\u064A]{0,3}ساسو\s*\d+/g)) {
      hits.push(`${p.rel}: "${m[0]}" → 应写 SASO 2902`);
    }
    if (/علامة جي/.test(p.html)) hits.push(`${p.rel}: "علامة جي" → 应写 علامة G-Mark`);
  }
  check('阿语术语（标准号拉丁写法）', hits);
}

// 7. 结构化数据交期周数（2026-12-29 新增）
// 正文删掉交期后，FAQPage schema 可能因手写 JSON-LD 或旧模板残留而不同步。
// Google 直接抓 JSON-LD，残留等于把交期公开承诺出去，且客户截图无法解释。
// 正文与 schema 必须同时为零，故在门禁设卡。
{
  const hits = [];
  const re = /\d+\s*(?:(?:&ndash;|&mdash;|–|—|-)\s*\d+\s*)?(?:weeks?|days?|أسابيع|أسبوعاً|أسبوع|أيام|يوماً)/gi;
  // 认证测试周期属客观行业信息（CB report / SASO testing / 实验室排期），
  // 不是我方交期承诺，按 A 方案保留；仅当上下文出现这些词时放行。
  const CERT = /\bCB report\b|\bSASO testing\b|\blaborator|\bfactory audit\b|\btest report\b|\bcertificat|\baccredited\b|\bG-Mark test|شهادة|اختبار|مختبر|تسجيل|اعتماد|مواصفة|فحص|الميناء|الموانئ|جمركي|تخليص|وثائق|وثيقة|مطابقة|لائحة|تأخير/i;
  for (const p of files) {
    const blocks = [...p.html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)];
    for (const b of blocks) {
      const body = b[1];
      const seen = new Set();
      for (const m of body.matchAll(re)) {
        const s = m[0].replace(/\s+/g, ' ');
        if (seen.has(s)) continue;
        // 只在「同一句」内检查认证语境，避免相邻句的「测试报告」误放行交期承诺
        let a = m.index, b = m.index + m[0].length;
        while (a > 0 && !/[.؟!؛\n]/.test(body[a - 1])) a--;
        while (b < body.length && !/[.؟!؛\n]/.test(body[b])) b++;
        const ctx = body.slice(a, b);
        if (CERT.test(ctx)) continue;
        seen.add(s);
        hits.push(`${p.rel}: JSON-LD 出现 "${s}"`);
      }
    }
  }
  check('结构化数据无交期周数', hits);
}

// 8. Product 结构化数据必填字段（2026-12-29 GSC 报错后新增）
// 空壳 {"@type":"Product","@id":"..."} 会被 Google 当成缺 name/image 的实体，
// 触发「产品摘要」严重错误并导致页面无法出现在搜索结果。@id 引用不应带 @type。
{
  const hits = [];
  const walkObj = (o, rel, p) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach((x, i) => walkObj(x, rel, p + '[' + i + ']')); return; }
    const t = o['@type'];
    const ts = Array.isArray(t) ? t : (t ? [t] : []);
    if (ts.includes('Product')) {
      const miss = [];
      if (!o.name || !String(o.name).trim()) miss.push('name');
      if (!o.image) miss.push('image');
      if (miss.length) hits.push(`${rel}: Product${p} 缺 ${miss.join('/')}`);
    }
    for (const k of Object.keys(o)) {
      if (k === '@type') continue;
      walkObj(o[k], rel, p + '.' + k);
    }
  };
  for (const p of files) {
    for (const b of p.html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
      let data;
      try { data = JSON.parse(b[1].trim()); } catch (e) { continue; }
      walkObj(data, p.rel, '');
    }
  }
  check('Product 结构化数据必填字段', hits);
}

console.log('\n🚦 发布前门禁（dist）\n' + '='.repeat(50));
let pass = 0, fail = 0;
for (const r of results) {
  console.log(`${r.ok ? '✅' : '❌'} ${r.name}: ${r.ok ? '通过' : r.hits.length + ' 处问题'}`);
  if (!r.ok) r.hits.slice(0, 12).forEach(h => console.log('   - ' + h));
  if (r.ok) pass++; else fail++;
}
console.log('='.repeat(50));
console.log(`通过: ${pass}/${results.length}`);
if (fail > 0) {
  console.log('\n❌ 门禁未通过，禁止部署。修复后重新 npm run build && npm run gate');
  process.exit(1);
}
console.log('\n✅ 门禁通过，可以部署');
