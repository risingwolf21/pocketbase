# Supadeck spec

Supadeck is a phone-first PWA for managing one person's Supabase account through the
Supabase Management API. The repo is `risingwolf21/pocketbase`; the app's display name is **Supadeck**.

## Settled decisions

- Single user (the owner's own account). No backend of our own.
- Stack: React + TypeScript + Vite + shadcn/ui (Tailwind). TanStack Query (with persisted
  cache for offline reads), TanStack Router, `openapi-typescript` + `openapi-fetch` typed client,
  `vite-plugin-pwa`, Vitest + Testing Library + MSW for tests, Playwright smoke test (CI only).
- Phone first: bottom nav on phone, sidebar on desktop. Light/dark follow the system.
  Neutral shadcn base with one distinct accent colour. Nice-looking, polished, not templated.
- Hosting: GitHub Pages at `https://risingwolf21.github.io/pocketbase/` (Vite `base: '/pocketbase/'`).
  A GitHub Actions workflow builds + tests on PRs and deploys on every push to `main`.
  SPA deep links: copy `index.html` to `404.html` in the build.
- Auth: a scoped Supabase personal access token (PAT), pasted on first launch, kept in browser
  storage. Settings has "Forget token". No OAuth, no Face ID lock.
- API base URL is a setting, default `https://api.supabase.com`. If the browser blocks direct calls
  (CORS), the user can point it at a forwarder. `worker/` holds a tiny Cloudflare Worker forwarder
  that only accepts the Pages origin (deployed separately; optional).
- Offline: installable, app shell cached, last-seen query data shown read-only offline with a clear
  "offline / last updated" indicator. No offline action queue; mutations are disabled offline.
- Guardrails: typing the project name confirms delete and pause. SQL containing DROP, DELETE,
  TRUNCATE or ALTER shows a confirmation sheet first. No global read-only mode.
- No push notifications in v1.
- Rate limit: 120 req/min per endpoint; surface 429s nicely and avoid aggressive polling.

## Management API

OpenAPI spec: `https://raw.githubusercontent.com/supabase/supabase/master/apps/docs/spec/api_v1_openapi.json`
(api.supabase.com itself is not reachable from the build sandbox). Generate types from it into
`src/api/schema.d.ts` with a `npm run gen:api` script.

Useful endpoints (all under `/v1`): `organizations`, `organizations/{slug}/projects`, `projects`,
`projects/{ref}` (GET/PATCH/DELETE), `projects/{ref}/health`, `/pause`, `/restore`, `/restart`,
`projects/available-regions`, `database/query` and `database/query/read-only`, `snippets`,
`advisors/security`, `advisors/performance`, `analytics/endpoints/logs.all`,
`analytics/endpoints/usage.api-counts`, `usage.api-requests-count`, `config/disk/util`,
`functions` (+ `/{slug}`, `/{slug}/body`, `/deploy`), `secrets`, `storage/buckets`,
`api-keys`, `branches` (+ `/v1/branches/{id}` merge/push/reset/diff), `database/migrations`,
`database/backups`.

Gaps: there are no v1 endpoints for auth users or storage objects. For those, fetch the project's
service-role/secret key via `projects/{ref}/api-keys` (keep it in memory only, never persist it) and
call the project's own `https://{ref}.supabase.co/auth/v1/admin/...` and `/storage/v1/...` APIs.
There are no invoice endpoints; show usage and link to the Supabase dashboard billing page.

## Slices (one stacked PR each)

1. App shell, PWA install, token setup, settings, org/project overview with status and health,
   pause/restore/restart/create/delete project. CI + Pages deploy workflow. Worker forwarder.
2. SQL editor (run, results grid, history, saved snippets, guardrail) and table browser
   (schemas, tables, paged rows, edit/insert/delete rows).
3. Logs (log explorer with source filter and time range) and advisors (security + performance).
4. Edge functions (list, view source, deploy, delete, secrets), auth users (list, search, invite,
   ban/unban, delete), storage (buckets, browse objects, upload, download, delete).
5. Branches (list, create, merge, reset, delete), migrations (list, view), backups list,
   usage (API counts, disk), billing link.
