# Vercel multi-service deployment design

## Intent

Deploy the existing Express API and Vite SPA as two services in one Vercel project,
sharing a domain and public routing. Preserve the existing daily cron, function
duration/assets, SPA fallback, and frontend security/cache headers.

## Goals and non-goals

- Name the services `backend` and `frontend`.
- Route public `/api/*` requests to the backend and all other paths to the frontend.
- Keep the API's existing `/api/v1` prefix and configure the browser client to use
  same-origin `/api/v1`.
- Preserve existing function, cron, region, SPA rewrite, and header behavior.
- Do not add a service binding: the SPA calls the public API from the browser, and
  backend integrations call external services rather than another Vercel service.
- Do not change the app into a private-backend/BFF architecture or modify database,
  authentication, or business behavior.

## Approaches

1. **One project with two path-routed public services (chosen).** `/api/*` goes to
   Express; `/*` goes to Vite. This matches the user-confirmed topology and allows
   one origin without CORS between the browser and API.
2. **Public frontend with backend reachable only by binding.** Not suitable for the
   current SPA: browser requests cannot consume a server-side runtime binding, so
   this would require a new server-side proxy.
3. **Keep the two independent Vercel projects.** This preserves the current setup
   but does not satisfy the requested single multi-service project.

## Constraints and implementation calls

- Top-level `vercel.json` owns service declarations and public rewrites.
- Move backend `functions` configuration into the backend service; retain the
  scheduled cron path and `sin1` region setting.
- Move frontend SPA fallback and security/cache headers into the frontend service.
- Update the frontend API default/example to `/api/v1` for the shared domain and
  correct the local example to `http://localhost:8080/api/v1`.
- Preserve the nested service configs unless validation shows they conflict with
  root multi-service configuration; they remain useful for standalone deployments.
- Local integration verification should use `vercel dev` if the CLI is available.

## Push scope

The user confirmed pushing `main` including all 52 commits currently ahead of
`origin/main`, plus the implementation commit. No force push or history rewrite.
