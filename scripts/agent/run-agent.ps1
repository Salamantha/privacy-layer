<#
.SYNOPSIS
  One unattended Claude Code work session on this repo: pull, let Claude do the next 1-3 tasks in TASKS.md
  (random per run unless -Tasks is given), verify with `npm run check`, then push to origin/main.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\agent\run-agent.ps1            # full run
  powershell -ExecutionPolicy Bypass -File scripts\agent\run-agent.ps1 -NoPush     # run, but don't push
#>
param(
  [string]$RepoPath = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path,
  [int]$Tasks = 0,           # 0 = random: 1 (40%), 2 (35%) or 3 (25%)
  [int]$MaxTurns = 0,        # 0 = scaled to the number of tasks
  [int]$TimeoutMinutes = 0,  # 0 = scaled to the number of tasks
  [string]$Model = '',
  [switch]$NoPush
)

$ErrorActionPreference = 'Continue'
Set-Location $RepoPath

$logDir = Join-Path $RepoPath '.agent-logs'
New-Item -ItemType Directory -Force $logDir | Out-Null
$stamp = Get-Date -Format 'yyyy-MM-dd_HHmm'
$log = Join-Path $logDir "run-$stamp.log"

function Log([string]$Message) {
  $line = '[{0}] {1}' -f (Get-Date -Format 'HH:mm:ss'), $Message
  Add-Content -Path $log -Value $line -Encoding UTF8
  Write-Host $line
}

# Runs a command line through cmd so native stderr doesn't turn into PowerShell errors. Returns the exit code.
function Run([string]$CommandLine) {
  Log "> $CommandLine"
  $output = cmd /c "$CommandLine 2>&1"
  $code = $LASTEXITCODE
  foreach ($l in $output) { Add-Content -Path $log -Value "    $l" -Encoding UTF8 }
  return $code
}

function Get-Out([string]$CommandLine) {
  return ((cmd /c "$CommandLine 2>nul") -join "`n").Trim()
}

function Find-Claude {
  # Only real executables or .cmd shims: Start-Process cannot launch npm's claude.ps1 wrapper.
  $cmd = Get-Command claude -CommandType Application -All -ErrorAction SilentlyContinue |
    Where-Object { $_.Source -match '\.(exe|cmd)$' } |
    Sort-Object { if ($_.Source -match '\.exe$') { 0 } else { 1 } } | Select-Object -First 1
  if ($cmd) { return $cmd.Source }
  # Fall back to the binary bundled with the newest VS Code extension.
  $best = Get-ChildItem (Join-Path $env:USERPROFILE '.vscode\extensions') -Directory -Filter 'anthropic.claude-code-*' -ErrorAction SilentlyContinue |
    ForEach-Object {
      $exe = Join-Path $_.FullName 'resources\native-binary\claude.exe'
      $ver = ($_.Name -replace '^anthropic\.claude-code-', '') -replace '-.*$', ''
      if ((Test-Path $exe) -and ($ver -as [version])) { [pscustomobject]@{ Exe = $exe; Version = [version]$ver } }
    } | Sort-Object Version -Descending | Select-Object -First 1
  if ($best) { return $best.Exe }
  return $null
}

function Write-Summary([string]$Result) {
  $head = Get-Out 'git rev-parse --short HEAD'
  Add-Content -Path (Join-Path $logDir 'runs.log') -Value "$stamp`t$Result`t$head" -Encoding UTF8
  Log "Result: $Result"
}

Log "Agent run starting in $RepoPath"

$claude = Find-Claude
if (-not $claude) { Log 'ERROR: claude CLI not found. Install it (npm i -g @anthropic-ai/claude-code) or the VS Code extension.'; Write-Summary 'no-claude'; exit 1 }
Log "Using claude: $claude"

$branch = Get-Out 'git rev-parse --abbrev-ref HEAD'
if ($branch -ne 'main') { Log "ERROR: on branch '$branch', expected main. Skipping."; Write-Summary 'wrong-branch'; exit 1 }

$hasRemote = [bool](Get-Out 'git remote get-url origin')
if (-not $hasRemote) { Log 'No origin remote: will not pull or push.'; $NoPush = $true }

# Never let leftovers from an earlier run block this one; keep them safe in a stash.
if (Get-Out 'git status --porcelain') {
  Run "git stash push -u -m agent-autostash-$stamp" | Out-Null
  Log 'Stashed uncommitted changes (see git stash list).'
}

if ($hasRemote) {
  if ((Run 'git pull --ff-only origin main') -ne 0) { Log 'ERROR: pull failed (diverged?). Needs a human.'; Write-Summary 'pull-failed'; exit 1 }
}

if (-not (Test-Path (Join-Path $RepoPath 'node_modules'))) { Run 'npm ci' | Out-Null }

$before = Get-Out 'git rev-parse HEAD'

# --- Claude session --------------------------------------------------------
if ($Tasks -le 0) {
  $roll = Get-Random -Minimum 0 -Maximum 100
  $Tasks = if ($roll -lt 40) { 1 } elseif ($roll -lt 75) { 2 } else { 3 }
}
if ($MaxTurns -le 0) { $MaxTurns = 40 + 40 * $Tasks }
if ($TimeoutMinutes -le 0) { $TimeoutMinutes = [Math]::Min(100, 20 + 25 * $Tasks) }
Log "This run: up to $Tasks task(s)"

$prompt = Join-Path $logDir "prompt-$stamp.md"
$template = Get-Content (Join-Path $PSScriptRoot 'prompt.md') -Raw
Set-Content -Path $prompt -Value $template.Replace('{{TASKS}}', "$Tasks") -Encoding ASCII -NoNewline
$outFile = Join-Path $logDir "claude-$stamp.out.txt"
$errFile = Join-Path $logDir "claude-$stamp.err.txt"
$claudeArgs = @('-p', '--permission-mode', 'acceptEdits', '--max-turns', "$MaxTurns", '--output-format', 'text')
if ($Model) { $claudeArgs += @('--model', $Model) }
# Commits are authored by the repo owner only: no Co-Authored-By trailer.
$claudeArgs += @('--settings', (Join-Path $PSScriptRoot 'agent-settings.json'))

# Project settings are ignored until the folder is trusted interactively, so pass the
# allow/deny rules from .claude/settings.json explicitly on the command line.
$perm = (Get-Content (Join-Path $RepoPath '.claude\settings.json') -Raw | ConvertFrom-Json).permissions
if ($perm.allow) { $claudeArgs += '--allowedTools'; $claudeArgs += @($perm.allow | ForEach-Object { '"' + $_ + '"' }) }
if ($perm.deny) { $claudeArgs += '--disallowedTools'; $claudeArgs += @($perm.deny | ForEach-Object { '"' + $_ + '"' }) }

if (-not $env:CLAUDE_CODE_OAUTH_TOKEN) {
  Log 'Warning: CLAUDE_CODE_OAUTH_TOKEN is not set; relying on the interactive login, which expires. Run: claude setup-token'
}

Log "Starting Claude (max $MaxTurns turns, timeout $TimeoutMinutes min)"
$proc = Start-Process -FilePath $claude -ArgumentList $claudeArgs -RedirectStandardInput $prompt `
  -RedirectStandardOutput $outFile -RedirectStandardError $errFile -NoNewWindow -PassThru
$null = $proc.Handle  # cache the handle so ExitCode is available after exit (PowerShell 5.1 quirk)
if (-not $proc.WaitForExit($TimeoutMinutes * 60 * 1000)) {
  Log 'Claude timed out; stopping it.'
  cmd /c "taskkill /T /F /PID $($proc.Id) >nul 2>&1"  # whole tree: a .cmd shim starts node as a child
}
Log "Claude exited with code $($proc.ExitCode)"
Get-Content $outFile, $errFile -ErrorAction SilentlyContinue | ForEach-Object { Add-Content -Path $log -Value "    $_" -Encoding UTF8 }

# --- Verify and push -------------------------------------------------------
$after = Get-Out 'git rev-parse HEAD'
if (Get-Out 'git status --porcelain') { Log 'Note: Claude left uncommitted changes; they will be stashed next run.' }

$ahead = 0
if ($hasRemote) { $ahead = [int](Get-Out 'git rev-list --count origin/main..HEAD') }
elseif ($after -ne $before) { $ahead = 1 }

if ($ahead -eq 0) {
  if ($proc.ExitCode -ne 0) { Write-Summary "claude-failed (exit '$($proc.ExitCode)', see $errFile)"; exit 1 }
  Write-Summary 'no-commits'; exit 0
}

Log "$ahead commit(s) to publish. Verifying with npm run check."
if ((Run 'npm run check') -ne 0) { Log 'Check FAILED: not pushing. The next run will fix it first.'; Write-Summary 'check-failed'; exit 1 }

if ($NoPush) { Write-Summary "committed-not-pushed ($ahead)"; exit 0 }
if ((Run 'git push origin main') -ne 0) { Log 'ERROR: push failed (auth?).'; Write-Summary 'push-failed'; exit 1 }
Write-Summary "pushed ($ahead)"

# Keep the log folder small.
Get-ChildItem $logDir -File | Where-Object { $_.Name -ne 'runs.log' -and $_.LastWriteTime -lt (Get-Date).AddDays(-60) } | Remove-Item -Force
