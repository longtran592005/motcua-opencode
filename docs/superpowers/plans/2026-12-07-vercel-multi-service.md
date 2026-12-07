# Vercel Multi-Service Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deploy the repository's Express API and Vite frontend as two public services in one Vercel project, routed by `/api/*` and `/*`.

**Architecture:** Add one root `vercel.json` that declares `backend` and `frontend`, routes API requests to Express and all other paths to the SPA, and preserves existing function, cron, region, rewrite, and header behavior. Make the frontend's API fallback same-origin `/api/v1`; do not add bindings because the browser calls the public API route and the backend calls only external providers.

**Tech Stack:** Vercel Services, Express, Vite, TypeScript, PowerShell, Vercel CLI.

**Spec:** `docs/superpowers/specs/2026-12-07-vercel-multi-service-design.md`

## Global Constraints

- Services are named `backend` and `frontend`.
- Public routes are `/api/*` to backend and `/*` to frontend; API path remains `/api/v1`.
- No service bindings; browser requests use the public same-origin API route.
- Preserve `maxDuration: 60`, backend asset includes, cron `/api/v1/internal/cron/daily` at `0 20 * * *`, and region `sin1`.
- Preserve frontend SPA fallback and current security/cache headers.
- Keep nested service configs unless validation shows they conflict with root multi-service configuration.
- Push `main` including all 52 existing ahead commits and the implementation commits; no force push or history rewrite.
- Use `vercel dev` for local integration verification when available.

## Review Focus

- API prefix and request query strings must reach Express unchanged. Pin with `vercel dev` request to `/api/v1/health` and an API request containing a query.
- SPA deep links must return the frontend app. Pin with a `vercel dev` request to a non-API path such as `/dang-nhap`.
- Unknown `/api/*` routes must remain backend 404s rather than falling through to the SPA. Pin with a `vercel dev` request to an unknown API path.
- The scheduled cron path must still route to backend. Pin by verifying the root config retains the exact cron path and schedule and that the path is under the backend public rewrite.
- Frontend security and immutable asset cache headers must remain attached to frontend responses. Pin with `vercel dev` response-header checks for `/` and a built asset.

---

### Task 1: Configure the root Vercel Services project

**Files:**
- Create: `vercel.json`
- Keep: `backend/vercel.json`, `frontend/vercel.json` unless local Vercel validation proves they conflict.

**Interfaces:**
- Produces service names `backend` and `frontend`, public rewrite rules, backend function configuration, project cron/region config, and frontend headers/SPA fallback.
- Consumes the user-approved design in `docs/superpowers/specs/2026-12-07-vercel-multi-service-design.md`.

- [x] **Step 1: Create root configuration**

Add the two services with roots `backend` and `frontend`, frameworks `express` and `vite`, with the backend function's `maxDuration` and `includeFiles` nested under the backend service. Move the SPA fallback and existing security/cache headers into the frontend service. Add top-level rewrites in order: `/api/(.*)` to `{ "service": "backend" }`, then `/(.*)` to `{ "service": "frontend" }`. Preserve the exact daily cron and `sin1` region. Do not add bindings.

- [x] **Step 2: Validate JSON and Vercel config**

Run: `Get-Content .\vercel.json -Raw | ConvertFrom-Json | Out-Null`

Then run the available Vercel CLI config validation or `vercel dev --local`. Confirm there are no duplicate/invalid service configuration keys and both service roots are recognized. `vercel dev --local --listen 127.0.0.1:5187` recognized both services and accepted the config, but the runtime then stopped because Windows denied symlink creation in Vercel's builder cache (`EPERM`); end-to-end route probes were blocked by this environment issue.

- [x] **Step 3: Commit the root configuration**

```powershell
git add -- vercel.json
git commit -m "feat(vercel): configure backend and frontend services" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

### Task 2: Align frontend API URLs with shared routing

**Files:**
- Modify: `frontend/src/services/index.ts`
- Modify: `frontend/src/services/http/client.ts`
- Modify: `frontend/.env.example`

**Interfaces:**
- Produces a same-origin default API base `/api/v1` for deployment.
- Preserves local development by documenting `http://localhost:8080/api/v1` in `.env.example`.

- [x] **Step 1: Update API base defaults**

Set both frontend API base fallbacks to `/api/v1`; update the sample local URL to `http://localhost:8080/api/v1`. Keep explicit `VITE_API_URL` overrides supported.

- [x] **Step 2: Build and lint frontend**

Run from `frontend`: `npm run build` and `npm run lint`.

Expected: TypeScript/Vite build succeeds and lint has no new errors.

- [x] **Step 3: Commit frontend URL alignment**

```powershell
git add -- frontend/src/services/index.ts frontend/src/services/http/client.ts frontend/.env.example
git commit -m "fix(frontend): use same-origin Vercel API path" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

### Task 3: Update deployment instructions and verify routing

**Files:**
- Modify: `docs/TRIEN_KHAI_VERCEL.md`
- Modify: `docs/TRIEN_KHAI_VERCEL_BAN_NGAN.md`

**Interfaces:**
- Documents one Vercel project with the two confirmed services and no service bindings.
- Keeps existing environment variable, migration, seed, and external-service guidance intact.

- [x] **Step 1: Update deployment instructions**

Replace instructions to create two independent Vercel projects with the single root-project setup. Document `/api/*` and `/*` routing, the same-origin `VITE_API_URL=/api/v1`, the preserved cron, and using `vercel dev` to exercise all services. State that no binding is needed for the current browser-to-API flow.

- [x] **Step 2: Run Vercel local routing checks**

Run `vercel dev --local` from the repository root when the Vercel CLI is available. Verify the review-focus requests: `/api/v1/health`, a query-bearing API request, `/dang-nhap`, an unknown `/api/*` path, and response headers for `/` plus a built asset. The CLI detected both services but Windows denied builder-cache symlink creation (`EPERM`), so the route checks could not run; no route check is claimed as passing.

- [x] **Step 3: Run documentation consistency check**

Run: `node .\scripts\kiem-tra-tai-lieu.mjs`

Expected: `FAIL=0`.

- [x] **Step 4: Commit documentation**

```powershell
git add -- docs/TRIEN_KHAI_VERCEL.md docs/TRIEN_KHAI_VERCEL_BAN_NGAN.md
git commit -m "docs(vercel): document multi-service deployment" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
git add -- docs/superpowers/specs/2026-12-07-vercel-multi-service-design.md docs/superpowers/plans/2026-12-07-vercel-multi-service.md
git commit -m "docs: record Vercel multi-service implementation plan" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

### Task 4: Final verification and requested push

**Files:**
- Verify all files committed in Tasks 1–3 and the approved design/plan docs.

**Interfaces:**
- Publishes the implementation on the existing `main` branch after all checks pass.

- [x] **Step 1: Verify worktree and commits**

Run: `git status --short --branch`, `git --no-pager log -4 --oneline`, and `git diff --check`.

Expected: no uncommitted changes and only the intentional local commits on `main`.

- [x] **Step 2: Push the confirmed branch scope**

Run: `git push origin main`

Expected: push succeeds without force; it publishes the 52 existing ahead commits and the new implementation commits.
