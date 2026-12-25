param([string]$Destination=[Environment]::GetFolderPath('Desktop'))
$ErrorActionPreference='Stop'
$exe=(Resolve-Path (Join-Path $PSScriptRoot '../bin/Atlas.Dev.exe')).Path
$path=Join-Path $Destination 'Atlas Dev.lnk'
$link=(New-Object -ComObject WScript.Shell).CreateShortcut($path)
if ((Test-Path $path) -and $link.TargetPath -ne $exe) {throw 'Atlas Dev shortcut already exists for another project'}
$link.TargetPath=$exe
$link.WorkingDirectory=Split-Path $exe
$link.Arguments='--dev'
$link.IconLocation="$exe,0"
$link.Save()
Get-Item -LiteralPath $path | Select-Object FullName
