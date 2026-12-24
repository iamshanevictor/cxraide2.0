# Run the CXRaide research API locally. It has no sign-in, so it listens on this machine only.

if (-not (Test-Path -Path ".\.venv")) {
    Write-Host "Creating Python virtual environment..." -ForegroundColor Green
    python -m venv .venv
}

Write-Host "Activating virtual environment..." -ForegroundColor Green
.\.venv\Scripts\Activate.ps1

Write-Host "Installing backend dependencies..." -ForegroundColor Green
pip install -r server\requirements.txt

$env:PORT = "5000"
$env:FRONTEND_URL = "http://localhost:5173"

Set-Location -Path ".\server"

Write-Host "Starting Flask server at http://localhost:5000" -ForegroundColor Green
flask run --host=127.0.0.1 --port=5000 --reload
