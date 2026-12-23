# Start PostgreSQL 18 (local cluster), FastAPI backend, and Vite frontend
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

Write-Host "Starting local PostgreSQL 18 cluster on 127.0.0.1:5433..."
& "C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe" -D "$root\.pgdata" -l "$root\.pgdata.log" start

Write-Host "Starting FastAPI backend on http://127.0.0.1:8000 ..."
Start-Process -FilePath "$root\backend\.venv\Scripts\python.exe" `
  -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000", "--reload" `
  -WorkingDirectory "$root\backend"

Write-Host "Starting Vite React frontend on http://127.0.0.1:5173 ..."
Start-Process -FilePath "npm.cmd" `
  -ArgumentList "run", "dev", "--", "--host", "127.0.0.1", "--port", "5173" `
  -WorkingDirectory "$root\frontend"

Write-Host "Campus Biodiversity Log started. Open http://127.0.0.1:5173/"
