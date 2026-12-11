<#
.SYNOPSIS
    Installs the Codex Computer Use MCP plugin into Google Antigravity on Windows.
.DESCRIPTION
    Auto-detects the user's local OpenAI Codex installation (Node runtime, codex.exe, and @oai/sky),
    copies the Antigravity plugin bundle into %USERPROFILE%\.gemini\config\plugins\codex-computer-use,
    writes a user-specific mcp_config.json (UTF-8 without BOM), and runs a stdio MCP handshake smoke test.
#>
[CmdletBinding()]
param(
    [string]$PluginDir = (Join-Path $env:USERPROFILE ".gemini\config\plugins\codex-computer-use"),
    [switch]$SkipSmokeTest
)

$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host "=== Antigravity x Codex Computer Use Plugin Installer ===" -ForegroundColor Cyan

$repoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$sourcePlugin = Join-Path $repoRoot "plugin"
if (-not (Test-Path (Join-Path $sourcePlugin "plugin.json"))) {
    throw "Could not locate plugin/ directory next to install.ps1 (expected: $sourcePlugin)"
}

# 1. Auto-detect local OpenAI Codex installation (cua_node + @oai/sky + codex.exe)
$cuaRoot = Join-Path $env:LOCALAPPDATA "OpenAI\Codex\runtimes\cua_node"
$nodeExe = $null
$skySrcDir = $null

if (Test-Path $cuaRoot) {
    $candidates = Get-ChildItem -Path $cuaRoot -Directory -ErrorAction SilentlyContinue |
        Sort-Object LastWriteTime -Descending
    foreach ($dir in $candidates) {
        $n = Join-Path $dir.FullName "bin\node.exe"
        $s = Join-Path $dir.FullName "bin\node_modules\@oai\sky\dist\project\cua\sky_js\src"
        $internalClient = Join-Path $s "targets\windows\internal\computer_use_client.js"
        if ((Test-Path $n) -and (Test-Path $internalClient)) {
            $nodeExe = $n
            $skySrcDir = $s
            break
        }
    }
}

# Fallback: check Microsoft Store AppxPackage for OpenAI.Codex
$appxLoc = $null
try {
    $pkg = Get-AppxPackage -Name "*OpenAI.Codex*" -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($pkg -and $pkg.InstallLocation) {
        $appxLoc = $pkg.InstallLocation
    }
} catch {}

if (-not $nodeExe -and $appxLoc) {
    $n = Join-Path $appxLoc "app\resources\cua_node\bin\node.exe"
    $s = Join-Path $appxLoc "app\resources\cua_node\bin\node_modules\@oai\sky\dist\project\cua\sky_js\src"
    if (Test-Path $n) { $nodeExe = $n }
    if (-not $skySrcDir -and (Test-Path (Join-Path $s "targets\windows\internal\computer_use_client.js"))) {
        $skySrcDir = $s
    }
}

if (-not $nodeExe) {
    $sysNode = Get-Command node.exe -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Source
    if ($sysNode) { $nodeExe = $sysNode }
}

if (-not $skySrcDir) {
    Write-Host ""
    Write-Host "[ERROR] Could not find OpenAI Codex's local @oai/sky runtime." -ForegroundColor Red
    Write-Host "Please install and launch OpenAI Codex Desktop for Windows at least once first," -ForegroundColor Yellow
    Write-Host "so that %LOCALAPPDATA%\OpenAI\Codex\runtimes\cua_node is initialized." -ForegroundColor Yellow
    exit 1
}

if (-not $nodeExe) {
    throw "Could not locate node.exe (neither Codex's bundled Node nor system Node was found)."
}

# Detect codex.exe
$codexExe = $null
$codexBinRoot = Join-Path $env:LOCALAPPDATA "OpenAI\Codex\bin"
if (Test-Path $codexBinRoot) {
    $binDirs = Get-ChildItem -Path $codexBinRoot -Directory -ErrorAction SilentlyContinue |
        Sort-Object LastWriteTime -Descending
    foreach ($d in $binDirs) {
        $c = Join-Path $d.FullName "codex.exe"
        if (Test-Path $c) { $codexExe = $c; break }
    }
}
if (-not $codexExe -and $appxLoc) {
    $c = Join-Path $appxLoc "app\resources\codex.exe"
    if (Test-Path $c) { $codexExe = $c }
}

Write-Host "[OK] Detected Node.js : $nodeExe" -ForegroundColor Green
Write-Host "[OK] Detected @oai/sky: $skySrcDir" -ForegroundColor Green
if ($codexExe) {
    Write-Host "[OK] Detected Codex   : $codexExe" -ForegroundColor Green
} else {
    Write-Host "[WARN] codex.exe not found; desktop & UIA modes will still work, window_list may require Codex CLI." -ForegroundColor Yellow
}

# 2. Copy plugin bundle into Antigravity plugins directory
New-Item -ItemType Directory -Force -Path $PluginDir | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $PluginDir "assets") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $PluginDir "server") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $PluginDir "skills\codex-computer-use") | Out-Null

Copy-Item (Join-Path $sourcePlugin "plugin.json") (Join-Path $PluginDir "plugin.json") -Force
Copy-Item (Join-Path $sourcePlugin "README.md") (Join-Path $PluginDir "README.md") -Force
Copy-Item (Join-Path $sourcePlugin "assets\logo.svg") (Join-Path $PluginDir "assets\logo.svg") -Force
Copy-Item (Join-Path $sourcePlugin "server\mcp-server.mjs") (Join-Path $PluginDir "server\mcp-server.mjs") -Force
Copy-Item (Join-Path $sourcePlugin "server\uia-helper.ps1") (Join-Path $PluginDir "server\uia-helper.ps1") -Force
Copy-Item (Join-Path $sourcePlugin "skills\codex-computer-use\SKILL.md") (Join-Path $PluginDir "skills\codex-computer-use\SKILL.md") -Force

# 3. Generate user-specific mcp_config.json (UTF-8 without BOM)
$serverEntry = Join-Path $PluginDir "server\mcp-server.mjs"
$envMap = [ordered]@{
    CODEX_HOME      = (Join-Path $env:USERPROFILE ".codex")
    OAI_SKY_SRC_DIR = $skySrcDir
}
if ($codexExe) {
    $envMap["CODEX_CLI_PATH"] = $codexExe
}

$mcpObj = [ordered]@{
    mcpServers = [ordered]@{
        "codex-computer-use" = [ordered]@{
            command = $nodeExe
            args    = @($serverEntry)
            env     = $envMap
        }
    }
}

$mcpJson = $mcpObj | ConvertTo-Json -Depth 6
$mcpConfigPath = Join-Path $PluginDir "mcp_config.json"
[System.IO.File]::WriteAllText($mcpConfigPath, $mcpJson + "`n", [System.Text.UTF8Encoding]::new($false))
Write-Host "[OK] Installed plugin to: $PluginDir" -ForegroundColor Green

# 4. Run stdio MCP handshake smoke test
if (-not $SkipSmokeTest) {
    Write-Host "[..] Running MCP stdio smoke test..." -ForegroundColor Cyan
    $env:OAI_SKY_SRC_DIR = $skySrcDir
    $env:CODEX_HOME = Join-Path $env:USERPROFILE ".codex"
    if ($codexExe) { $env:CODEX_CLI_PATH = $codexExe }

    $smokeJs = @"
import { spawn } from 'node:child_process';
const child = spawn(process.execPath, [process.argv[1]], { stdio: ['pipe', 'pipe', 'pipe'] });
let stderr = '';
child.stderr.on('data', d => stderr += d.toString());
let buf = '';
const waiters = new Map();
child.stdout.on('data', d => {
  buf += d.toString();
  while (buf.includes('\n')) {
    const i = buf.indexOf('\n');
    const line = buf.slice(0, i).trim();
    buf = buf.slice(i + 1);
    if (!line) continue;
    const msg = JSON.parse(line);
    if (waiters.has(msg.id)) { waiters.get(msg.id)(msg); waiters.delete(msg.id); }
  }
});
const rpc = (id, method, params = {}) => new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error('Timeout on ' + method)), 15000);
  waiters.set(id, m => { clearTimeout(t); res(m); });
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
});
const init = await rpc(1, 'initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'installer', version: '1.0' } });
const list = await rpc(2, 'tools/list');
console.log('SMOKE_OK', init.result.serverInfo.name, init.result.serverInfo.version, 'tools=' + list.result.tools.length);
child.stdin.end();
await new Promise(r => child.on('exit', r));
if (stderr.trim()) console.error(stderr.trim());
"@
    & $nodeExe --input-type=module -e $smokeJs $serverEntry
    if ($LASTEXITCODE -ne 0) {
        throw "MCP smoke test failed (exit code $LASTEXITCODE)."
    }
}

Write-Host ""
Write-Host "Installation complete!" -ForegroundColor Green
Write-Host "Next step in Antigravity:" -ForegroundColor Cyan
Write-Host "  1. Open Plugins -> 'Codex Computer Use' (codex-computer-use) and ensure it is enabled (toggle off/on if upgrading)."
Write-Host "  2. In any chat, mention @codex-computer-use or ask Antigravity to inspect/control a Windows app."
Write-Host ""
