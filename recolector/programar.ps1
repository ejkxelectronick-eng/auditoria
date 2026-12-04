# Instala una auditoria semanal para el usuario actual
$ErrorActionPreference = 'Stop'
$destino = Join-Path $env:LOCALAPPDATA 'AuditoriaUTESA'
New-Item -ItemType Directory -Force $destino | Out-Null
Copy-Item (Join-Path $PSScriptRoot 'recolector.ps1'), (Join-Path $PSScriptRoot 'config.json') $destino -Force
$accion = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$destino\recolector.ps1`" -Silencioso"
$cuando = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday -At 10:00am
$opciones = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries
Register-ScheduledTask -TaskName 'AuditoriaUTESA' -Action $accion -Trigger $cuando -Settings $opciones -Force | Out-Null
Write-Host 'Auditoria semanal programada (lunes 10:00 a.m.).'
