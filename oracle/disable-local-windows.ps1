# Run this ONLY after the Oracle VM is online and players can join.
# It stops the local Paper/playit/watchdog processes and removes the logon
# launcher, so your PC no longer carries the server.
$ErrorActionPreference = 'Continue'

$startup = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Startup\Mightycraft.vbs"
if (Test-Path $startup) {
  Remove-Item $startup -Force
  "Removed startup launcher: $startup"
}

Get-CimInstance Win32_Process | Where-Object {
  $_.CommandLine -like '*start-mightycraft.ps1*' -or
  ($_.Name -eq 'java.exe' -and $_.CommandLine -like '*paper.jar*') -or
  $_.Name -eq 'playit.exe' -or
  $_.Name -eq 'cloudflared.exe' -or
  ($_.Name -eq 'node.exe' -and $_.CommandLine -like '*console.cjs*')
} | ForEach-Object {
  "Stopping PID $($_.ProcessId): $($_.Name)"
  Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
}

'Local Mightycraft services stopped. The cloud VM is now the only backend.'
