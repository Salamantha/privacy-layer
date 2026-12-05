<#
.SYNOPSIS
  Registers (or removes) a Windows Task Scheduler job that runs run-agent.ps1 every N days.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\agent\register-schedule.ps1                         # every 2 days, 13:00 plus a random delay of up to 3 h
  powershell -ExecutionPolicy Bypass -File scripts\agent\register-schedule.ps1 -Time 10:30 -EveryDays 1
  powershell -ExecutionPolicy Bypass -File scripts\agent\register-schedule.ps1 -Unregister
  Start-ScheduledTask -TaskName PrivacyLayer-Agent                                                     # run once now
#>
param(
  [string]$Time = '13:00',
  [int]$EveryDays = 2,
  [int]$RandomDelayMinutes = 180,
  [string]$TaskName = 'PrivacyLayer-Agent',
  [switch]$Unregister
)

if ($Unregister) {
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
  Write-Host "Removed scheduled task '$TaskName'."
  return
}

$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$runner = Join-Path $PSScriptRoot 'run-agent.ps1'

$action = New-ScheduledTaskAction -Execute 'powershell.exe' `
  -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$runner`"" `
  -WorkingDirectory $repo

$firstRun = (Get-Date).Date.AddDays(1).Add([timespan]::Parse($Time))
$trigger = New-ScheduledTaskTrigger -Daily -DaysInterval $EveryDays -At $firstRun `
  -RandomDelay (New-TimeSpan -Minutes $RandomDelayMinutes)

# StartWhenAvailable: if the PC was off or asleep at the scheduled time, run as soon as possible afterwards.
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -RunOnlyIfNetworkAvailable `
  -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Hours 1) -MultipleInstances IgnoreNew

# Interactive: runs only while you are logged in, so no password is stored.
$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited

Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal `
  -Description "Every $EveryDays day(s): Claude Code works on the next task in TASKS.md of $repo and pushes." -Force | Out-Null

$info = Get-ScheduledTaskInfo -TaskName $TaskName
Write-Host "Registered '$TaskName': every $EveryDays day(s) at $Time (+ up to $RandomDelayMinutes min random delay)."
Write-Host "Next run: $($info.NextRunTime)"
