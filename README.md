# Supadeck

Supadeck is a phone-first web app for managing your own Supabase account through the
[Supabase Management API](https://supabase.com/docs/reference/api). Install it to your home screen,
paste a personal access token, and you can see your organisations and projects, check their health,
pause, restore, restart, create or delete projects, run SQL against a project's database, browse or
edit its tables, search its logs, read its security and performance advisors, manage its edge functions
and their secrets, its auth users and its storage files, its preview branches, migrations and backups, and
its API and disk usage.

The SQL editor keeps your last 50 queries per project and any queries you save on this device only
(browser local storage). It also lists the SQL snippets saved for the project in the Supabase dashboard.
SQL containing DROP, DELETE, TRUNCATE or ALTER asks for confirmation before it runs.

The log explorer reads the newest 100 entries of one log source (API gateway, Postgres, Auth, Edge
Functions and so on) over the last 15 minutes, hour or day, or a custom window of up to 24 hours. Log
queries are rate limited harder than the rest of the API, so logs refresh when you tap refresh, or every
30 seconds with **Live** on while the page is visible.

**Edge functions** lists a project's functions with status, version and last update. Open one to see
its URL, switch JWT verification, read its deployed source (deployments the API only returns as a
compiled bundle say so instead) and its last hour of console output or requests. Deploy creates or
updates a function from one pasted or chosen file. Deleting a function asks you to type its name. The
Secrets tab lists secret names, sets or replaces values and deletes them; values are never shown.

**Auth** and **Storage** have no Management API endpoints, so Supadeck calls the project's own APIs at
`https://<ref>.supabase.co` with its secret key (or the legacy `service_role` key), fetched from
`/v1/projects/<ref>/api-keys`. That key is kept in memory only, for the open tab, and never written to
browser storage. Auth users are not saved for offline use either. Auth lists users a page at a time,
searches by email, invites, bans or unbans, and deletes a user after you type their email. Storage
browses buckets and folders, uploads files from the phone's picker, downloads and deletes files.

**Branches** lists a project's preview branches with their status, git branch and whether they are
persistent. Create a branch, open a branch's own project, read its schema diff against production as SQL,
or push it. Merging into production, resetting or deleting a branch asks you to type its name first, and the
production branch itself offers none of these actions. The **Migrations** tab lists the migrations applied to the database and shows each one's SQL; the
**Backups** tab lists backups and the point-in-time recovery window. Both are read-only.

**Usage** charts API requests over the last hour, 3 hours, day or 7 days, split by service, and shows how
full the database disk is. There is no invoice API, so **Billing & invoices** links to the organisation's
billing page in the Supabase dashboard.

It runs entirely in your browser. There is no Supadeck server: your token is kept in the browser's
local storage and sent only to the API base URL you configure.

Live app: <https://risingwolf21.github.io/pocketbase/>

The settled product decisions live in [docs/SPEC.md](docs/SPEC.md).

## Run it locally

Requires Node 22.

```sh
npm install
npm run dev          # http://localhost:5173/pocketbase/
```

Other scripts:

| Script              | What it does                                                         |
| ------------------- | -------------------------------------------------------------------- |
| `npm test`          | Unit and component tests (Vitest, Testing Library, MSW)              |
| `npm run typecheck` | `tsc --noEmit`                                                       |
| `npm run lint`      | ESLint                                                               |
| `npm run build`     | Production build into `dist/`, plus `404.html` for SPA deep links    |
| `npm run test:e2e`  | Playwright smoke test against the built app (run `build` first)      |
| `npm run gen:api`   | Regenerates `src/api/schema.d.ts` from the Management API OpenAPI spec |
| `npm run icons`     | Regenerates the app icons in `public/`                               |

The Playwright test uses Playwright's own Chromium (`npx playwright install chromium`). To use an
installed Chrome instead, run `PW_CHANNEL=chrome npm run test:e2e`.

## Create a scoped access token

1. Open <https://supabase.com/dashboard/account/tokens>.
2. Create a new token. If you can scope it, give it only the organisations and permissions you want
   Supadeck to have. Set an expiry date.
3. Copy the token (it starts with `sbp_`) and paste it into Supadeck's setup screen.

Supadeck checks the token by calling `/v1/profile` before saving it. To remove it, open
**Settings → Forget token**. That also clears the cached project data. Revoke the token on the
Supabase page above if you no longer need it.

## Deploy to GitHub Pages

Every push to `main` (or `master`) runs `.github/workflows/deploy.yml`, which tests, builds and
publishes `dist/` to GitHub Pages. Pull requests run `.github/workflows/ci.yml` (typecheck, lint,
unit tests, build and the Playwright smoke test).

One-time setup: in the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.

The app is built with Vite `base: '/pocketbase/'`. The build copies `index.html` to `404.html` so
deep links such as `/pocketbase/projects/<ref>` load the app instead of a GitHub 404 page.

## If the browser blocks the API (CORS)

Supadeck calls `https://api.supabase.com` directly. If your browser refuses those calls because of
CORS, Supadeck shows "Could not reach the Management API". The fix is a tiny forwarder that adds CORS
headers for the Supadeck origin, then pointing Supadeck at it under
**Settings → API base URL** (the setup screen has the same option).

`worker/` contains that forwarder as a Cloudflare Worker. It:

- forwards `/v1/*` to `https://api.supabase.com`, passing your `Authorization` header through;
- adds CORS headers only for the origin `https://risingwolf21.github.io` and refuses other origins;
- answers `OPTIONS` preflight requests;
- stores nothing and adds no credentials of its own.

### Deploy the Worker

You need a Cloudflare account. Deploy it once by hand:

```sh
cd worker
npx wrangler login
npx wrangler deploy
```

Or let GitHub Actions deploy it: add the repository secrets `CLOUDFLARE_API_TOKEN` (a Cloudflare API token
made from the "Edit Cloudflare Workers" template) and `CLOUDFLARE_ACCOUNT_ID` (shown on the Workers & Pages
overview in the Cloudflare dashboard), then run **Actions → Deploy forwarder Worker → Run workflow**. It also
runs on every push to `master` that changes `worker/`.

Wrangler prints the Worker's URL, for example `https://supadeck-forwarder.<you>.workers.dev`.
Paste that URL into **Settings → API base URL** in Supadeck.

If you host Supadeck on a different origin, change `ALLOWED_ORIGIN` in `worker/src/index.ts` before
deploying.

## Project layout

```
src/
  api/            typed Management API client, generated schema, TanStack Query hooks
  app/nav.ts      per-project sections shown in the nav
  components/     app shell, shared UI, shadcn/ui components in components/ui
  features/       feature components (token setup, confirm dialogs, status mapping)
  lib/            settings store, guardrails, query client, formatting helpers
  routes/         TanStack Router file routes
worker/           optional Cloudflare Worker forwarder
e2e/              Playwright smoke test
```
