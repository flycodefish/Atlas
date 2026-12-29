$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
if (Select-String -LiteralPath 'dist/shell.js' -SimpleMatch 'window.AtlasImportTools' -Quiet) { throw 'Build the production frontend before packaging.' }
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
# Installed updaters only accept one level below bin and dist.
New-Item -ItemType Directory "$folder/dist" | Out-Null
Get-ChildItem dist -Force | Where-Object { $_.Name -ne 'fonts' } | Copy-Item -Destination "$folder/dist" -Recurse
$cssPath=Join-Path $folder.FullName 'dist/katex.min.css'
$css=[IO.File]::ReadAllText($cssPath)
$fonts=[regex]::Matches($css,'fonts/(KaTeX_[\w.-]+\.(?:woff2?|ttf))')
if(!$fonts.Count){throw 'No KaTeX fonts detected'}
foreach($font in $fonts){
 Copy-Item -LiteralPath "dist/$($font.Value)" -Destination "$folder/dist"
}
[IO.File]::WriteAllText($cssPath,$css.Replace('fonts/KaTeX_','KaTeX_'))
New-Item -ItemType Directory -Force dist-release | Out-Null
Compress-Archive -Path "$folder/bin","$folder/dist" -DestinationPath dist-release/Atlas-Windows-x64.zip -Force
Remove-Item -LiteralPath $folder.FullName -Recurse -Force
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive=[IO.Compression.ZipFile]::OpenRead((Resolve-Path 'dist-release/Atlas-Windows-x64.zip').Path)
try {
 $size=0L
 $names=@{}
 foreach($entry in $archive.Entries){
  $name=$entry.FullName.Replace('\','/')
  $size+=$entry.Length
  if($name -cnotmatch '\A(bin|dist)/[A-Za-z0-9_-][A-Za-z0-9_.-]*\z' -or $size -gt 150000000 -or $names.ContainsKey($name)){throw "Incompatible update entry: $name"}
  $names[$name]=$true
 }
 foreach($font in $fonts){
  if(!$names["dist/$($font.Groups[1].Value)"]){throw "Missing font: $font"}
 }
} finally { $archive.Dispose() }
& "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /platform:x64 /target:winexe /win32icon:src-tauri\icons\icon.ico /resource:dist-release\Atlas-Windows-x64.zip,stable.zip /r:System.IO.Compression.dll /r:Microsoft.CSharp.dll /out:dist-release\Atlas-Setup-x64.exe scripts\Setup.cs bin\Version.cs
if ($LASTEXITCODE) { throw 'Installer build failed' }
