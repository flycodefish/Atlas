$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
$version=(Get-Content package.json -Raw | ConvertFrom-Json).version
$files='Atlas.Desktop.exe','Atlas.Preview.exe','Atlas.exe','Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll','apply-update.ps1'
$folder=New-Item -ItemType Directory -Path (Join-Path $env:TEMP ([guid]::NewGuid()))
New-Item -ItemType Directory "$folder/bin" | Out-Null
foreach($file in $files){
 if($file.EndsWith('.exe')){
  $asm=[Reflection.Assembly]::Load([IO.File]::ReadAllBytes((Resolve-Path "bin/$file")))
  if($asm.GetName().Version.ToString(3) -ne $version -or $asm.GetType('Atlas').GetField('development',[Reflection.BindingFlags]'Static,NonPublic').GetValue($null)){throw 'Expected stable build matching package.json'}
 }
 Copy-Item "bin/$file" "$folder/bin"
}
Copy-Item dist "$folder/dist" -Recurse
New-Item -ItemType Directory -Force dist-release | Out-Null
Compress-Archive -Path "$folder/bin","$folder/dist" -DestinationPath dist-release/Atlas-Windows-x64.zip -Force
Remove-Item -LiteralPath $folder.FullName -Recurse -Force
