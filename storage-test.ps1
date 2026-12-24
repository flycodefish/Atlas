& "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /out:bin\storage-test.exe /resource:schema.sql,schema.sql Workspace.cs StorageTests.cs
if($LASTEXITCODE){throw 'test build failed'}
./bin/storage-test.exe
if($LASTEXITCODE){throw 'storage test failed'}
