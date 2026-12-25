param([switch]$Dev)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
$DevMode=$Dev -or (Test-Path '.atlas-dev') -or ((Split-Path (Get-Location) -Leaf) -eq 'Atlas-Dev')
if (!$DevMode -and (Test-Path .git) -and (Get-Command git -ErrorAction SilentlyContinue)) {
 $DevMode=(git branch --show-current) -eq 'develop'
}
& ./scripts/frontend.ps1
$lib="$env:ProgramFiles\Microsoft Office\root\Office16\ADDINS\Microsoft Power Query for Excel Integrated\bin"
if ($env:ATLAS_WEBVIEW_SDK) { $lib=$env:ATLAS_WEBVIEW_SDK }
New-Item -ItemType Directory -Force bin | Out-Null
foreach ($dll in 'Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll') {
 if ((Test-Path "bin\$dll") -and (Get-FileHash "bin\$dll").Hash -eq (Get-FileHash "$lib\$dll").Hash) { continue }
 Copy-Item -LiteralPath "$lib\$dll" -Destination bin
}
$version=(Get-Content package.json -Raw | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+$'){throw 'Invalid version'}
'[assembly:System.Reflection.AssemblyVersion("'+$version+'")]' | Set-Content bin/Version.cs -Encoding ASCII
Copy-Item scripts/apply-update.ps1 bin/apply-update.ps1 -Force
$flags=@('/win32icon:src-tauri\icons\icon.ico')
if ($DevMode) {
 & ./src-tauri/icons/render.ps1 -Dev
 $flags=@('/define:ATLAS_DEV','/win32icon:bin\dev.ico')
}
& "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe @flags /platform:x64 /out:bin\Atlas.Preview.exe /r:bin\Microsoft.Web.WebView2.Core.dll /r:bin\Microsoft.Web.WebView2.WinForms.dll /r:System.Net.Http.dll /r:System.Security.dll /r:System.Web.Extensions.dll /resource:database\schema.sql,schema.sql /r:System.IO.Compression.dll bin\Version.cs desktop\ReleaseUpdate.cs desktop\GithubSync.cs desktop\Atlas.cs desktop\Workspace.cs
if ($LASTEXITCODE) { throw 'Build failed' }




# Keep old shortcuts on the same borderless host.
foreach ($name in 'Atlas.exe','Atlas.Desktop.exe') {
 try { Copy-Item -LiteralPath 'bin\Atlas.Preview.exe' -Destination "bin\$name" -Force } catch { if ($_.Exception.Message -notmatch "Atlas.exe|Atlas.Desktop.exe"){throw}; Write-Warning "Close $name and rebuild to update this shortcut." }
}




if ($DevMode) { Copy-Item bin/Atlas.Preview.exe bin/Atlas.Dev.exe -Force }
