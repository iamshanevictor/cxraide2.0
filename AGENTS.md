# Agent instructions

Read this file, `SESSION.md`, the selected `READY` task in `PROJECT_TASKS.md`, its directly relevant sources/tests, and Git status at the start of a session. Do not rescan the repository without a concrete uncertainty.

## Source of truth

1. Current user instructions and approved decisions in `docs/architecture/DECISIONS.md`.
2. Running code and focused tests for implemented behavior.
3. `REQUIREMENTS.md` for approved product scope; `docs/architecture/ARCHITECTURE.md` for the architecture map.
4. `PROJECT_TASKS.md` for the active queue; `SESSION.md` for the handoff. Older `README.md`, `SECURITY_GUIDE.md`, and `TODO.md` are historical context where they disagree.

Separate observed behavior, inference, and proposal. Do not turn a proposal into an approved decision without owner review. Preserve useful behavior before refactoring it.

## Boundaries

- CXRaide is currently a public research demo, not a clinical service. Hosted results are simulated; real model inference is local with separately downloaded weights. Label simulated results and keep research-only disclaimers visible.
- Do not store identifiable patient images or reports. Use synthetic or approved non-identifiable fixtures. Do not put secrets, model weights, or real personal data in Git, tests, logs, screenshots, or prompts.
- The browser owns presentation and local drawing. A future verified server boundary must own consequential input validation and authorization. Derive record ownership from verified identity, never from a normal browser-supplied owner ID. Put each business rule in one authoritative place.
- Preserve explicit date/time semantics in reports. If financial features are ever added, define exact representations and rounding before implementation; JavaScript floating point must not become authoritative money.

## Work and validation

- Work from the one active `READY` batch, which may contain several related task IDs. Check each task's dependencies and acceptance evidence before changing its status. Complete every eligible task in the approved batch in one pass; do not stop for a new `proceed` message between tasks. Keep changes reviewable; characterize existing behavior before migrating it. Validate at the owning boundary, then integration and release gates where applicable.
- Use deterministic tools for routine checks. Match validation to the change; Markdown-only work does not require application suites. Record failures and unverified checks plainly in `SESSION.md`.
- Inspect Git status before and after work. Preserve unrelated changes. Do not commit automatically. Do not delete or retire a feature without owner review.
- Give every active task a suggested, single-line Conventional Commit title in `type: description` form. Omit scopes, second message lines, and footers; keep task IDs in the queue. Group related completed tasks into one reviewable milestone commit when appropriate. A task handoff is not a commit trigger; do not commit automatically.
- Account creation, billing, DNS, production deployment, use of real data, destructive data actions, and final cutover are owner-operated gates. Prepare a reviewable plan and evidence first.

Model routing and task format are in `AI_DEVELOPMENT_WORKFLOW.md` and `PROJECT_TASKS.md`. Default to GPT-6 Luna · Low for scoped coding, tests, edits, and documentation. Use GPT-6 Sol · Low for architecture or security review; Sol · Medium only when the decision needs deeper reasoning. Record the selected model and effort in each active task.

Keep the current one-pass batch and the next two milestone batches visible near the top of `PROJECT_TASKS.md`. A batch lists its task IDs, shared objective, start trigger, implementation boundary, acceptance/validation evidence, deliverables and suggested grouped commit title. Scope included tasks enough to execute together; keep later batches at outcome level until evidence supports detail. When implementation ends or a batch enters `WAITING_ON_OWNER`, prepare the next batch before ending the turn. One approval of a named batch authorizes all its eligible tasks. Stop only at a concrete owner-operated gate or missing external artifact, then continue the remaining approved batch when that input arrives without another `proceed` prompt. Never imply unattended execution while no turn is running. See queue instructions for status handling.
