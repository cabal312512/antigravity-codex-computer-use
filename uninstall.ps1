<#
.SYNOPSIS
    Uninstalls the Codex Computer Use plugin from Google Antigravity.
#>
[CmdletBinding()]
param(
    [string]$PluginDir = (Join-Path $env:USERPROFILE ".gemini\config\plugins\codex-computer-use")
)

$ErrorActionPreference = "Stop"

if (Test-Path $PluginDir) {
    Remove-Item -Path $PluginDir -Recurse -Force
    Write-Host "[OK] Removed plugin directory: $PluginDir" -ForegroundColor Green
} else {
    Write-Host "[INFO] Plugin directory not found (already removed): $PluginDir" -ForegroundColor Yellow
}
Write-Host "Note: Your local OpenAI Codex installation was NOT modified." -ForegroundColor Cyan
