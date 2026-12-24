# CX-016 — Vercel static preview plan

Checked 2026-10-27 against current Vercel documentation and the local repository. Updated for Vercel's September 2026 All Deployments protection change. This is an owner-operated release plan, not a deployment record.

## Fit and expected cost

The public build is a Vite single-page application with five showcase routes, a bundled sample, local annotation/export, and browser-simulated findings. It needs static hosting only. Vercel documents [Vite support and the SPA rewrite](https://vercel.com/docs/frameworks/frontend/vite). Supabase, Flask, model weights, secrets, a database, and server functions are not needed for this public build.

[Hobby is free](https://vercel.com/docs/plans/hobby) for eligible **personal, noncommercial** projects. A solo research showcase appears consistent with that description, but only the owner can confirm that the actual account and project use satisfy Vercel's [fair-use policy](https://vercel.com/docs/limits/fair-use-guidelines). If eligible and within included usage, expected hosting charge is $0. Current [limits](https://vercel.com/docs/limits) include 100 GB monthly Fast Data Transfer, 100 deployments per day, one concurrent build, a 45-minute build ceiling, and 100 MB per static file upload. Vercel says Hobby usage can pause when its included allowance is exceeded; traffic has not been measured, so availability under real traffic is unverified. Recheck plan terms and limits when creating the project.

## Project settings to review in the Vercel dashboard

| Setting | Proposed value | Reason/evidence |
|---|---|---|
| Git repository | This repository, under the owner's eligible personal account | Git connection and account are owner-operated. [Monorepo setup](https://vercel.com/docs/monorepos) selects a project root. |
| Root Directory | `client` | `package.json`, `vite.config.js`, and `vercel.json` live there; Vercel reads configuration relative to the project root. |
| Framework Preset | Vite | Matches the existing client. Confirm Vercel detects it. |
| Build Command | `npm run build` | Existing `client/package.json` script runs `vite build`. [Build settings](https://vercel.com/docs/builds/configure-a-build) can detect or override this. |
| Output Directory | `dist` under `client` | Vite's local build emits `client/dist`; only the selected output directory is served statically. |
| Install Command | Vercel's detected npm install from the committed lockfile | `client/package-lock.json` exists. Confirm dashboard detection rather than introducing a new dependency or command. |
| Environment variables | No backend URL or secret needed for the public build; keep `VITE_BASE_URL` unset or `/` | The public bundle uses root-relative routes and does not need Flask. `VITE_` values are browser-visible at build time. |
| Routing | Keep `client/vercel.json` rewrite `/(.*)` → `/index.html` | Matches Vercel's documented SPA deep-link pattern. The Vue router resolves unknown and local-only paths to `/`. |
| Deployment Protection | Vercel Authentication with **All Deployments** before the first Git import; public access only after release approval | [Vercel's September 2026 update](https://vercel.com/changelog/protect-production-deployments-for-free-on-every-plan) makes All Deployments available at no additional cost on every plan. It protects preview and production URLs. Verify the current setting on the new project before sharing any URL. |

No account, dashboard setting, domain, or deployment was changed in CX-016. Git-connected projects may automatically build on pushes; the owner should review the production branch and deployment controls before linking the repository. [Vercel's deployment guide](https://vercel.com/docs/deployments/promoting-a-deployment) describes automatic production promotion from the production branch.

## Local evidence and preview procedure

The last local `npm run build` passed, emitting the five showcase page chunks, the sample asset, and `index.html`. A bounded search of the generated assets found no `localhost:5000`, `/api/predict`, or legacy page chunks. The demo chunk still triggers Vite's size warning (about 997 KB before gzip, 288 KB gzip); this is a load-performance concern to measure later, not a build failure. `client/vercel.json` is valid JSON and matches Vercel's published SPA rewrite shape. These are local artifact checks; Vercel's build, route handling, browser networking, and PDF export have not been observed.

After the owner approves the release candidate and confirms an eligible personal account:

1. In Vercel team settings, set the **new-project default** to Vercel Authentication → All Deployments before importing Git; Vercel documents this default in its [September 2026 update](https://vercel.com/changelog/protect-production-deployments-for-free-on-every-plan). This matters because [Git import can create a production deployment from `main`](https://vercel.com/docs/git). Confirm the setting is available and active before continuing. Do not submit identifiable images or reports.
2. Import the reviewed repository and set Root Directory to `client`; confirm the build/output settings above. Immediately verify the project itself has All Deployments protection and that an unauthenticated visit to its generated URL cannot view the site. Record the exact deployed commit SHA and protected URL outside the repository if it contains account-specific information.
3. In the protected deployment, open `/`, `/demo`, `/research`, `/metrics`, and `/about` directly and through navigation; direct `/login`, `/home`, `/annotate`, and `/upload-cxr` requests should land at `/`. Check that the sample, simulated labels, watermark, annotation, CSV/PDF export, and research-only language render. Inspect browser network activity for any backend request. Use only the bundled public sample.
4. Check mobile layout, accessible navigation, and the large demo bundle's load time on a constrained connection. Resolve observed issues before public release.
5. Review exact metric-to-training-run evidence and the remaining image provenance/permission note before publication. The owner then decides whether to make production public and whether to use a custom domain.

## Release and rollback gates

- **Owner gate:** Confirm Hobby eligibility and current terms, set All Deployments authentication as the team default before Git import, create/link the Vercel project, verify its protection, choose the Git production branch, and review any privacy/logging settings. No billing upgrade or DNS change is implicit.
- **Evidence gate:** The local end-stage pass is recorded in [CX-019/020 readiness](CX019_CX020_RELEASE_READINESS.md). Hosted build, route/network checks, sample/export behavior, research disclaimers, metric provenance, and image rights must be recorded before public promotion.
- **Production gate:** The owner explicitly approves promotion and public access. A Vercel preview URL alone is not release approval.
- **Rollback:** For an existing production site, [Hobby Instant Rollback](https://vercel.com/docs/instant-rollback) can return to the immediately previous production deployment. The first release has no prior deployment to restore; keep All Deployments authentication enabled until public release is approved, and re-enable it if the site must be withdrawn. Confirm current controls in the dashboard before using them. A rollback may leave configuration differences; verify the restored routes and assets afterward.

## Open decisions

1. Does the owner confirm the intended public use qualifies as personal and noncommercial under current Hobby terms?
2. Is the clean reviewed commit `340c294` on `main` the selected first deployment? Keep All Deployments authentication active regardless of the generated production domain.
3. Is Vercel the selected static host after preview evidence, or should another free host be compared? No provider has been approved for production yet.
