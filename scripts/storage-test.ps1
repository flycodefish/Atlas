Set-Location (Split-Path $PSScriptRoot)
New-Item -ItemType Directory -Force bin | Out-Null
& "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /out:bin\storage-test.exe /resource:database\schema.sql,schema.sql desktop\Workspace.cs tests\StorageTests.cs
if($LASTEXITCODE){throw 'test build failed'}
./bin/storage-test.exe
if($LASTEXITCODE){throw 'storage test failed'}
