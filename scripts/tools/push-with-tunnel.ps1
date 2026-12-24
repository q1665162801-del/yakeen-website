# push-with-tunnel.ps1 — 本机 DNS 把 github.com 解析到不可达 IP 时的推送兜底
#
# 症状：git push 报 "Failed to connect to github.com port 443 after 21000 ms"，
#       但同一个 IP 的 443 端口 TCP 实测可达（Test-NetConnection 返回 True）。
# 原因：系统 DNS 返回了一个被污染/不可用的 A 记录（见过 20.6.7.17、20.247.166.64），
#       而这台机器的 git 只带 schannel 后端，不支持 http.curloptResolve
#       （该选项强制要求 openssl 后端），所以没法像 curl 那样用 --resolve 指定 IP。
# 做法：起一个本地 CONNECT 隧道指向可达的 GitHub IP，让 git 走 http.proxy。
#       TLS 仍是端到端（SNI = github.com，证书正常校验），不关闭 sslVerify。
#
# 用法： powershell -ExecutionPolicy Bypass -File scripts/tools/push-with-tunnel.ps1
#        可选参数： -Branch "master:main"  -Upstream "140.82.114.3"

param(
  [string]$Branch = "master:main",
  [string]$Upstream = "140.82.114.3",
  [int]$Port = 8899
)

$ErrorActionPreference = "Stop"
$repo = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$tunnel = Join-Path $env:TEMP "yakeen-gh-tunnel.js"

if (-not (Test-Path $tunnel)) {
  @"
const net = require('net');
const UP = { host: '$Upstream', port: 443 };
net.createServer((c) => {
  c.once('data', (buf) => {
    const head = buf.toString('latin1');
    if (!/^CONNECT\s/i.test(head)) { c.destroy(); return; }
    const u = net.connect(UP.port, UP.host, () => {
      c.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      const rest = buf.slice(head.indexOf('\r\n\r\n') + 4);
      if (rest.length) u.write(rest);
      c.pipe(u); u.pipe(c);
    });
    u.on('error', () => c.destroy());
    c.on('error', () => u.destroy());
  });
  c.on('error', () => {});
}).listen($Port, '127.0.0.1');
"@ | Set-Content -Path $tunnel -Encoding UTF8
}

# 先直连试一次，通了就不折腾隧道
Push-Location $repo
try {
  git push origin $Branch 2>&1 | Out-Host
  if ($LASTEXITCODE -eq 0) { Write-Host "直连推送成功"; return }
} catch { }

Write-Host "直连失败，改用本地隧道 $Upstream ..."
$p = Start-Process node -ArgumentList "`"$tunnel`"" -WindowStyle Hidden -PassThru
Start-Sleep -Seconds 2
try {
  git -c "http.proxy=http://127.0.0.1:$Port" push origin $Branch 2>&1 | Out-Host
  Write-Host "隧道推送退出码：$LASTEXITCODE"
} finally {
  Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
  Pop-Location
}
