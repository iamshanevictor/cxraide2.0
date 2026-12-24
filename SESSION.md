# Session handoff

Updated: 2026-10-27. This is a concise working note, not an authorization to deploy.

## 2026-12-24: review fixes

The owner approved a fix batch after a whole-codebase review; this section supersedes older notes below where they differ.

- Removed the login, home, upload and annotate screens and their client code (ADR-005). Removed the backend login routes, mock model and `python-jose`. Terms are in `GLOSSARY.md`.
- Demo: annotations stored in image pixels; delete, resize, hidden drawing, stale report count, PDF colours, local time with offset, shortcuts and sample reload fixed. Page copy matches features. Frontend and Python web packages upgraded; PyTorch still pinned.
- Verified: 10 client and 8 server tests, lint, build, `npm audit` 0 findings; in the browser: draw, delete, mobile width, PDF canvas render, five routes. Not verified: a downloaded PDF/CSV file, real inference, hosted behavior.
- Open: real checkpoints may not load into the server's `ssd300_vgg16(weights=None)` model (class count unchecked); Google Fonts/icon CDN and the 1 MB demo chunk were deferred; CX-020 must deploy a new commit, not `340c294`.
- Suggested commit title: `fix: retire legacy workspace and repair demo`.

## 2026-12-24: annotate your own images

Owner asked for no complex backend or database and a tool visitors can try (ADR-006). Branch `feat/annotate-own-images`.

- Demo opens a visitor's PNG/JPEG/WebP in the browser only; simulated findings stay sample-only. Added resize, relabel, annotation list, undo/redo, zoom and pan. Annotation logic moved to `client/src/annotation/` and `client/src/components/annotation/`.
- The live site is on Render (`cxraide.onrender.com`), not Vercel, and still serves an April 2025 build although `main` was pushed. Owner must change the frontend service settings: root `client`, build `npm install && npm run build`, publish `dist`, `NODE_VERSION` 22, rewrite `/*` to `/index.html`.
- Urgent, owner only: the old `cxraide-backend` service is still online and connected to MongoDB Atlas, and a database password is in the public Git history. Change or delete the database user, then suspend the service.
- Verified: 15 client tests, lint, build; in the browser: draw, resize, move, relabel, undo/redo, zoom, pan, own image with no network request, CSV text, report, PDF canvas render, 375px width. Not verified: a real touch device, a downloaded PDF/CSV file, hosted behavior.
- Suggested commit title: `feat: annotate your own images`.

## Current state

- CX-001 discovery is complete locally in documentation. At the start of this task, `main` was one commit ahead of `origin/main`, with pre-existing changes in `PROJECT_TASKS.md` and `SESSION.md`. No application code, schemas, dependencies, configuration, or deployment were changed by CX-001.
- Owner clarified: public research demo; local real weights; hosted simulated output; no authoritative legacy data; no identifiable patient image/report storage; free hosting preferred; radiologist login is a future concept. The separate [model-training repository](https://github.com/iamshanevictor/CXRaide2.0-Model_Training) is verified; CX-017 mapped the supported UI values and identified the unsupported ones.
- Current code is Vue/Vite plus Flask; no active database or durable jobs. Existing development login and browser offline token are not production identity. See `docs/architecture/ARCHITECTURE.md`.
- Python source syntax parsing passed for the two server files. CX-003 added dependency-free Node/Python contract tests, passing 5/5 each. CX-004/005 client tests passed 7/7; CX-011's updated demo contract tests pass 8/8 and targeted ESLint passes. The local virtual environment and client packages are present; PyTorch and model weights remain unavailable. Real inference and deployed behavior remain unverified.
- [Demo contract](docs/architecture/DEMO_CONTRACT.md) records sample, annotation, export, prediction, and retention paths. The public page now bundles the owner-provided chest X-ray sample and fixed browser-simulated findings; prediction does not send the image to Flask. CX-004 stopped automatic image storage/restore and clears legacy keys. The separate public API endpoint still accepts images if directly called or exposed. CX-019 completed a local browser pass; actual request-log inspection remains a preview gate.
- CX-006 reviewed NIH ChestX-ray14, CheXpert, PadChest, and MIMIC-CXR sources. CX-012/013 reviewed and integrated the owner-selected sample, linked the two owner-identified project datasets, and recorded source terms and image-level limitations in [sample provenance](docs/architecture/SAMPLE_PROVENANCE.md). The owner states the sample contains no PII; its original dataset ID is not preserved in the flattened rendering.
- [CX-003 tests](client/tests/demo-contract.test.cjs) and [server route tests](server/tests/test_prediction_contract.py) characterize these paths with synthetic files and stubs. They confirm both UI modes use combined prediction, exact `it2` is overwritten, only the named PyTorch error triggers client fallback, and response provenance is dropped. Model status labels mock/real objects but can claim real in its explanation when the environment flag and object disagree. Synthetic CSV and report HTML were asserted; actual PDF rendering was not verified.

## Decisions and gates

- ADR-001 records owner-stated scope. The owner approved D1–D7 on 2026-10-27; [ADR-002/003/004](docs/architecture/DECISIONS.md) and [CX-002's decision package](docs/architecture/CX002_DECISION_PACKAGE.md) record the accepted public-demo, hosting-evaluation, incremental-change, and browser-simulation direction. CX-004 implements D2; CX-005 implements D1; CX-011 implements the public `/demo` simulation. A sample image and public backend exposure remain open.
- Still unverified: the sample's exact source record/metadata and publication permission position, unsupported metric values, Vercel Hobby account eligibility, and deployment preview. D6 gates exact metric publication; D4 makes Vercel a conditional first candidate, not a deployed provider.
- Account, billing, DNS, production deployment, real-data and destructive actions remain owner-operated gates.

## Next action

The owner authorized CX-017–020 as a group. CX-017–019 are complete locally; [release readiness](docs/architecture/CX019_CX020_RELEASE_READINESS.md) records the claim corrections, five-route browser pass with Flask stopped, annotation and CSV/PDF export, responsive/header and image-drag repairs, focused 8/8 tests, targeted lint and production build. The demo bundle still has the existing large-chunk warning. Browser request-log inspection and wider responsive/load checks require a hosted preview. No commit was created. CX-017 documentation and earlier queue/architecture edits were already staged when this turn began; preserve the owner's staging decisions.

The owner approved the **CX-020–021 one-pass batch**. On 2026-10-27, the clean release candidate commit `340c294` matched `origin/main`. Vercel now offers All Deployments authentication on Hobby at no added cost; the [CX-016 plan](docs/architecture/CX016_VERCEL_PREVIEW_PLAN.md) was updated to set this as the team default before Git import, because importing `main` can create a production deployment. The batch is **WAITING_ON_OWNER** only for sample redistribution/eligibility confirmation and a protected Vercel URL plus deployed SHA. No local Vercel project link was found. Once that artifact arrives, execute all CX-021 hosted routes, network, export, layout and performance checks and focused fixes in one pass, without another `proceed` prompt. The next visible batch is **CX-022–023**, an explicit owner public-release decision followed by a production smoke check if released. Account, billing, DNS and cutover remain owner-operated. Suggested title for the current documentation update: `docs: secure preview release plan`.

Owner model preference (2026-10-27): GPT-6 Luna · Low for most coding, tests and edits; Luna · Medium only when a bounded task needs it. GPT-6 Sol · Low for architecture/security/data review and Sol · Medium for consequential conflicting evidence. Avoid Sol · High and Astra as routine routes. For future sample-file review, use Luna · Low for metadata/source extraction and Sol · Low for privacy/rights analysis; use Sol · Medium only for conflicting evidence. Record intended route and actual model/effort when the runtime exposes them.

`CX-007` recorded model routing. The owner prefers one-line, unscoped Conventional Commit titles with no second message or footer. CX-009 title: `docs: verify local startup`; CX-010 title: `docs: decide public prediction boundary`; CX-011 title: `feat: simulate demo predictions in browser`; CX-012 title: `docs: review demo image provenance`; CX-013 title: `feat: add approved demo image`. No commit was created automatically.

Task reports include a concise suggested Conventional Commit title without a scope or footer. Related tasks can share one actual milestone commit; task IDs stay in the queue.
