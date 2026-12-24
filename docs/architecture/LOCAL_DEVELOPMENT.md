# Local development startup

Checked: 2026-12-24 on Windows.

## Web app

Needs Node.js. From the repository root:

```powershell
cd client
```

```powershell
npm run dev -- --host localhost
```

Open `http://localhost:5173`. It needs no backend. `run_frontend.ps1` does the same, installs packages if missing, and also listens on your network.

## Research API (optional)

Needs Python 3.11 and the repository-root `.venv`. `run_backend.ps1` creates it, installs `server/requirements.txt` on every run, and listens on `127.0.0.1:5000`. Manual start:

```powershell
cd server
```

```powershell
..\.venv\Scripts\python.exe -m flask run --host=127.0.0.1 --port=5000
```

It has no sign-in; do not expose it.

## Real local models

Install `server/requirements.local.txt` and place `IT2_model_epoch_300.pth` and `IT3_model_epoch_260.pth` in `server/models/`. Without them `/api/predict` returns an error. PyTorch 2.0.1 and the weights were not available here, so real inference is unverified.
