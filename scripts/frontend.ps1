$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
if (!(Test-Path node_modules/typescript) -and (Test-Path atlas.local.json)) {
 $localBuild=Get-Content -Raw atlas.local.json | ConvertFrom-Json
 if (!$env:ATLAS_TS) { $env:ATLAS_TS=(Get-Item $localBuild.typescript | Select-Object -First 1).FullName }
 if (!$env:ATLAS_REACT) { $env:ATLAS_REACT=$localBuild.react }
}
if ($DevMode) { node scripts/build.mjs --dev } else { node scripts/build.mjs }
if($LASTEXITCODE){throw 'Frontend build failed'}
