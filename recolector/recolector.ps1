param([switch]$Silencioso, [switch]$SoloLeer)
$ErrorActionPreference = 'Stop'
$cfg = Get-Content (Join-Path $PSScriptRoot 'config.json') -Raw | ConvertFrom-Json

function Intentar([scriptblock]$b) { try { & $b } catch { Write-Warning $_.Exception.Message; $null } }

# MAC: adaptador fisico, priorizando Ethernet interno (estable aunque se use Wi-Fi)
$mac = Intentar {
  $a = Get-NetAdapter -Physical |
    Where-Object { $_.MacAddress -and $_.Name -notmatch 'Bluetooth' -and $_.InterfaceDescription -notmatch 'Bluetooth|Virtual' } |
    Sort-Object @{e={ if ($_.PnPDeviceID -like 'USB*') {1} else {0} }},
                @{e={ if ($_.PhysicalMediaType -eq '802.3') {0} else {1} }},
                PnPDeviceID |
    Select-Object -First 1
  $a.MacAddress -replace '-', ':'
}

$cpu = Intentar { (@(Get-CimInstance Win32_Processor) | ForEach-Object { ($_.Name -replace '\s+', ' ').Trim() }) -join ' + ' }

$modulos = @(Intentar { Get-CimInstance Win32_PhysicalMemory })
$modulos = @($modulos | Where-Object { $_ })
if ($modulos.Count) {
  $bytes = ($modulos | Measure-Object Capacity -Sum).Sum
  $dimms = "$($modulos.Count)"
} else {
  $bytes = Intentar { (Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory }
  $dimms = ''
}
$ram = if ($bytes) { "$([math]::Round($bytes / 1GB)) GB" } else { '' }

$discos = @(Intentar { Get-PhysicalDisk | Where-Object { $_.BusType -notin 'USB','SD','File Backed Virtual' } | Sort-Object DeviceId })
$discos = @($discos | Where-Object { $_ })
$tecnologia = ''
if ($discos.Count) {
  $total = ($discos | Measure-Object Size -Sum).Sum
  $lista = foreach ($d in $discos) {
    $t = if ("$($d.BusType)" -eq 'NVMe') { 'SSD NVMe' }
         elseif ("$($d.MediaType)" -eq 'SSD') { "SSD $($d.BusType)" }
         elseif ("$($d.MediaType)" -eq 'HDD') { "HDD $($d.BusType)" }
         else { '' }
    if ($t) { "$t $([math]::Round($d.Size / 1e9)) GB" }
  }
  # solo se informa si se identificaron todos los discos
  if (@($lista).Count -eq $discos.Count) { $tecnologia = @($lista) -join ' + ' }
} else {
  $total = Intentar { (Get-CimInstance Win32_DiskDrive | Where-Object { $_.InterfaceType -ne 'USB' } | Measure-Object Size -Sum).Sum }
}
$discoTotal = if ($total) { "$([math]::Round($total / 1e9)) GB" } else { '' }

# Monitores (tamano fisico informado por el propio monitor)
$dimensiones = @(); $conexiones = @()
$monitores = @(Intentar { Get-CimInstance -Namespace root\wmi -ClassName WmiMonitorBasicDisplayParams | Where-Object Active })
$puertos = @(Intentar { Get-CimInstance -Namespace root\wmi -ClassName WmiMonitorConnectionParams })
foreach ($m in ($monitores | Where-Object { $_ })) {
  $h = [double]$m.MaxHorizontalImageSize; $v = [double]$m.MaxVerticalImageSize
  if ($h -gt 0 -and $v -gt 0) {
    $pulg = [math]::Round([math]::Sqrt($h*$h + $v*$v) / 2.54, 1)
    $dimensiones += "$pulg pulg ($h x $v cm)"
  }
  $p = $puertos | Where-Object { $_ -and $_.InstanceName -eq $m.InstanceName } | Select-Object -First 1
  if ($p) {
    $conexiones += switch ([int64]$p.VideoOutputTechnology) {
      0 {'Externo VGA'} 4 {'Externo DVI'} 5 {'Externo HDMI'} 6 {'Integrado'} 10 {'Externo DisplayPort'}
      11 {'Integrado'} 2147483648 {'Integrado'} default {'Otro'}
    }
  }
}

$datos = [ordered]@{
  nombre          = $env:COMPUTERNAME
  mac             = "$mac"
  procesador      = "$cpu"
  ramTotal        = $ram
  dimms           = $dimms
  discoTotal      = $discoTotal
  discoTecnologia = $tecnologia
  monitorDim      = $dimensiones -join ' | '
  monitorConexion = $conexiones -join ' | '
  serie           = "$(Intentar { (Get-CimInstance Win32_BIOS).SerialNumber })".Trim()
  fechaLectura    = (Get-Date -Format 'yyyy-MM-dd HH:mm')
}
$json = $datos | ConvertTo-Json -Compress

if ($SoloLeer) { $datos | Format-List; return }
if (-not $mac) { throw 'No se encontro un adaptador de red fisico.' }

if ($Silencioso) {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $cuerpo = @{ token = $cfg.TOKEN; datos = $datos } | ConvertTo-Json -Depth 4 -Compress
  $log = Join-Path $PSScriptRoot 'auditoria.log'
  try {
    $r = Invoke-RestMethod -Uri $cfg.API_URL -Method Post -ContentType 'text/plain; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($cuerpo))
    Add-Content $log "$(Get-Date -Format s) ok=$($r.ok) $($r.accion) $($r.error)"
    if (-not $r.ok) { exit 1 }
  } catch {
    Add-Content $log "$(Get-Date -Format s) ERROR $($_.Exception.Message)"
    exit 1
  }
  return
}

$archivo = Join-Path ([Environment]::GetFolderPath('Desktop')) "auditoria-$($env:COMPUTERNAME).json"
[IO.File]::WriteAllText($archivo, $json, (New-Object Text.UTF8Encoding($false)))
$b64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json)).TrimEnd('=').Replace('+','-').Replace('/','_')
Start-Process "$($cfg.PWA_URL)#hw=$b64"
Write-Host "Lectura completada. Copia guardada en: $archivo"
