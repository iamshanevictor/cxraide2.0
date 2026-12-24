# CXRaide 2.0

CXRaide is currently a public **research demo**, not a clinical service. Results in the web app are simulated; the separately downloaded real models run through a local API with no screen of its own. Do not use identifiable patient images or reports for the public showcase. Radiologist sign-in is a future concept; there is no login.

For the current scope and modernization work, start with [requirements](REQUIREMENTS.md), [architecture](docs/architecture/ARCHITECTURE.md), [decisions](docs/architecture/DECISIONS.md), and the [active task queue](PROJECT_TASKS.md). Setup instructions below describe the existing local application.

Automatic Chest X-Ray Pattern Annotation and Classification.

The web app is a static Vue/Vite site and needs no backend. Visitors annotate the bundled sample or an image from their own device, which never leaves the browser. A small Flask API serves the real models for local research. There is no database.

## Project Structure

```text
client/   Vue 3 + Vite web app (landing, demo, study, metrics, about)
server/   Flask API for local model inference
```

## Web app

```powershell
.\run_frontend.ps1
```

Or manually:

```powershell
cd client
npm install
npm run dev
```

It runs at `http://localhost:5173`.

## Research API (optional)

```powershell
.\run_backend.ps1
```

It runs at `http://localhost:5000`, has no sign-in, and listens on this machine only. Routes:

| Route | Purpose |
|---|---|
| `GET /health` | Server is up |
| `GET /api/model-status` | Whether the models are ready, and why not |
| `GET /api/loading-status` | Uptime, memory and model files present |
| `POST /api/predict` | Form field `image`; optional `model_type=it2` |

Predictions need PyTorch and both model files. Without them `/api/predict` returns an error; it never makes results up.

```powershell
pip install -r server\requirements.local.txt
```

```text
server/models/IT2_model_epoch_300.pth
server/models/IT3_model_epoch_260.pth
```

## Tests

```powershell
node --test client\tests\demo-contract.test.cjs
```

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s server\tests
```

## Vercel deployment

Deploy the `client/` folder as the Vercel project: framework Vite, build command `npm run build`, output `dist`. It needs no environment variables.
