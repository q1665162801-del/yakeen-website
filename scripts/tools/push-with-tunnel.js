/**
 * push-with-tunnel.js — git push 兜底（本机 DNS 把 github.com 解析到不可达 IP 时）
 *
 * 背景：这台机器 DNS 会返回不可用的 github.com A 记录（见过 20.6.7.17、20.247.166.64），
 *       而 git 2.45（schannel）不支持 http.curloptResolve（该选项要求 openssl 后端），
 *       所以只能靠本地 CONNECT 隧道把流量导到实测可达的 GitHub IP。
 *       出口对这些 IP 的连接时通时断（CONNECT aborted / SSL_ERROR_SYSCALL），
 *       因此这里做「多 IP × 多轮」重试；git push 是幂等的，重试安全。
 *
 * 用法：
 *   node scripts/tools/push-with-tunnel.js
 *   node scripts/tools/push-with-tunnel.js --branch master:main --rounds 3
 */

const net = require('net');
const path = require('path');
const { spawn } = require('child_process');

const argv = process.argv.slice(2);
const arg = (n, d) => {
  const i = argv.indexOf('--' + n);
  return i >= 0 ? argv[i + 1] : d;
};

const BRANCH = arg('branch', 'master:main');
const ROUNDS = Number(arg('rounds', '3'));
const REPO = path.join(__dirname, '..', '..');
const IPS = [
  '140.82.114.3',
  '140.82.113.3',
  '20.205.243.166',
  '20.27.177.113',
  '20.200.245.247',
  '140.82.112.3',
];

function push(extra, timeoutMs) {
  return new Promise((resolve) => {
    const cp = spawn('git', [...extra, 'push', 'origin', BRANCH], { cwd: REPO });
    let out = '';
    cp.stdout.on('data', (d) => { out += d; });
    cp.stderr.on('data', (d) => { out += d; });
    const t = setTimeout(() => { try { cp.kill(); } catch {} resolve({ ok: false, out: out + ' [timeout]' }); }, timeoutMs);
    cp.on('close', (code) => { clearTimeout(t); resolve({ ok: code === 0, out }); });
  });
}

function startTunnel(ip) {
  return new Promise((resolve) => {
    const server = net.createServer((c) => {
      c.once('data', (buf) => {
        const head = buf.toString('latin1');
        if (!/^CONNECT\s/i.test(head)) { c.destroy(); return; }
        const u = net.connect(443, ip, () => {
          c.write('HTTP/1.1 200 Connection Established\r\n\r\n');
          const rest = buf.slice(head.indexOf('\r\n\r\n') + 4);
          if (rest.length) u.write(rest);
          c.pipe(u); u.pipe(c);
        });
        u.on('error', () => c.destroy());
        c.on('error', () => u.destroy());
      });
      c.on('error', () => {});
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

(async () => {
  const common = ['-c', 'http.version=HTTP/1.1', '-c', 'http.postBuffer=524288000'];

  console.log('尝试直连 ...');
  const direct = await push(common, 45000);
  if (direct.ok) { process.stdout.write(direct.out); console.log('直连推送成功'); process.exit(0); }

  for (let round = 1; round <= ROUNDS; round++) {
    for (const ip of IPS) {
      process.stdout.write(`\n[轮 ${round}] 隧道 ${ip} ... `);
      const { server, port } = await startTunnel(ip);
      const res = await push([...common, '-c', `http.proxy=http://127.0.0.1:${port}`], 90000);
      server.close();
      if (res.ok) {
        process.stdout.write(res.out);
        console.log(`成功（${ip}）`);
        process.exit(0);
      }
      const line = (res.out.split(/\r?\n/).filter((l) => /fatal|error/i.test(l)).pop() || '').slice(0, 110);
      process.stdout.write('失败 ' + line.trim());
    }
  }
  console.log('\n全部尝试失败，网络到 GitHub 443 当前不可用');
  process.exit(1);
})();
