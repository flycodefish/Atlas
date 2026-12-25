param([int]$ParentId)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
if((Split-Path $PSScriptRoot -Leaf) -notmatch '^\.atlas-update-[0-9a-f]{32}$'){throw 'Invalid staging directory'}
$parent=Get-Process -Id $ParentId -ErrorAction SilentlyContinue
if($parent -and !$parent.WaitForExit(60000)){throw 'Atlas is still open'}
$old=Join-Path $PSScriptRoot 'previous'
$changed=@()
$ok=$false
try {
 foreach($dir in 'bin','dist'){
  New-Item -ItemType Directory -Path "$old/$dir" | Out-Null
  foreach($file in Get-ChildItem -LiteralPath "$PSScriptRoot/$dir" -File){
   $rel="$dir/$($file.Name)"
   if(Test-Path -LiteralPath "$root/$rel"){Copy-Item -LiteralPath "$root/$rel" -Destination "$old/$rel"}
   $changed+=$rel
   Copy-Item -LiteralPath $file.FullName -Destination "$root/$rel" -Force
  }
 }
 $ok=$true
} catch {
 $failure=$_.Exception.Message
 foreach($rel in $changed){
  if(Test-Path -LiteralPath "$old/$rel"){Copy-Item -LiteralPath "$old/$rel" -Destination "$root/$rel" -Force -ErrorAction Continue}
  else{Remove-Item -LiteralPath "$root/$rel" -ErrorAction Continue}
 }
 Add-Type -AssemblyName System.Windows.Forms
 [Windows.Forms.MessageBox]::Show("Update failed. Check files in $old. $failure","Atlas") | Out-Null
}
Start-Process -FilePath "$root/bin/Atlas.Desktop.exe" -WorkingDirectory "$root/bin"
if($ok){Remove-Item -LiteralPath $PSScriptRoot -Recurse -Force}
