# Stop local PostgreSQL 18 cluster
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
& "C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe" -D "$root\.pgdata" stop
