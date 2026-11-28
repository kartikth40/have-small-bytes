# Kartik Thakur · Blog

**Big ideas. Small reads.**

Kartik Thakur's personal blog. It is planned to go live at <https://blog.kartikthakur.dev> (not live yet).

## Features

### Editorial (Payload admin at `/admin`)

- Lexical editor with figure, callout, key takeaways, code and YouTube blocks.
- Drafts, autosave and versions.
- Scheduled publishing.
- Live preview and signed draft links.
- Publish checklist.
- Single-image media pipeline: every upload becomes one WebP of at most 1600 px, with metadata stripped.

### Public site

- Categories, tags and search (PostgreSQL full-text).
- Related articles.
- RSS feed, sitemap and structured data (JSON-LD).
- Light and dark theme.

### Readers

- Sign-up and sign-in.
- OTP password reset by email.
- Likes, and comments with replies.
- Notifications.
- Feature toggles (`FEATURE_READERS`, `FEATURE_COMMENTS`, `FEATURE_LIKES`, `FEATURE_NOTIFICATIONS`).

## Tech stack

| Area | Choice |
|---|---|
| Framework | Next.js 16.4.6 (App Router), React 19.3.1 |
| CMS and admin | Payload 3.94.1 (`@payloadcms/next`, `richtext-lexical`, `live-preview-react`) |
| Database | PostgreSQL via `@payloadcms/db-postgres` (17 in production) |
| Language | TypeScript 5.1.3 |
| Images | Sharp 0.35.5 |
| Code highlighting | Shiki 4.6.0 |
| Reader auth | NextAuth v4 (4.24.15), bcryptjs |
| Validation | Zod 4.6.7 |
| Email | Resend (REST API); `console` transport for local development |
| Styling | Sass |
| Tests | Vitest 5.1.1, fast-check |
| Hosting | nginx + PM2 on a VPS, GitHub Actions for CI and deploy |

Versions are pinned exactly in `package.json`.

## Project structure

```
app/
  (frontend)/   Public site, reader and search pages, API routes, feed, sitemap
  (payload)/    Payload admin and Payload API
blocks/         Lexical blocks (Callout, Code, Figure, KeyTakeaways, YouTube)
collections/    Payload collections (Posts, Categories, Tags, Media, Readers, Comments, ...)
components/     React components
globals/        Payload globals (HomeCuration, SiteSettings)
jobs/           Scheduled cleanup jobs
lib/            Shared logic (config, metadata, RSS, sitemap, related, rate limiting, ...)
server/         Server-side helpers (email, HTTP, media guard, reader logic, schemas)
migrations/     Payload database migrations
scripts/        Seed scripts and build checks
styles/         Global styles
tests/          Vitest tests
docs/           Development, decisions, infrastructure, manual verification
ops/            Deploy, nginx, PM2, backup, cron, logrotate, runbooks
```

## Local development

Requirements: Node.js `^22.23.5 || ^24.22.3 || >=26.13.1` (see `engines`) and PostgreSQL.

```bash
cp .env.example .env.local     # then fill in the values
npm install
npm run db:migrate
npm run seed
npm run seed:demo              # optional: sample articles and tags
npm run dev                    # http://localhost:3000
```

Open `http://localhost:3000/admin` and create the first Editor.

Notes:

- Every Payload CLI script uses `--use-swc` because the default loader crashes on Node 24. If you call the CLI directly, add the flag.
- On Windows Git Bash, do not `source .env.local` before npm commands. Next.js and Payload load it themselves, and sourcing it can turn values such as `/media` into Windows paths.

Details, including database setup and troubleshooting, are in [docs/local-development.md](docs/local-development.md).

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm start` | Start the production server |
| `npm run lint` | ESLint plus the client import guard (`scripts/check-client-imports.mjs`) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Run Vitest once |
| `npm run test:watch` | Vitest in watch mode |
| `npm run payload` | Payload CLI |
| `npm run generate:importmap` | Regenerate the Payload import map |
| `npm run db:migrate` | Apply migrations |
| `npm run db:migrate:create` | Create a migration |
| `npm run seed` | Seed categories and site settings (idempotent) |
| `npm run seed:demo` | Seed sample content (refuses to run in production) |

## Deployment

Production runs on a VPS: nginx in front, PM2 running the app (`hsb-web`), PostgreSQL 17.

- GitHub Actions (`.github/workflows/ci.yml`) lints, type-checks, audits, scans for secrets, tests and builds. On pushes to `main` it packages a Release and copies it to the VPS.
- `ops/deploy/deploy.sh` installs the Release, runs migrations, checks health and rolls back automatically if the check fails.
- nginx config is in `ops/nginx/`, PM2 config in `ops/pm2/`.
- Backups, cron jobs and runbooks are in `ops/backup/`, `ops/cron/` and `ops/runbooks/`.

See [docs/infrastructure.md](docs/infrastructure.md) for the full layout.

## Testing

- `npm test` runs the Vitest suite. Integration tests need `TEST_DATABASE_URI` pointing at a throwaway database, never your development database.
- `npm run lint` runs ESLint and the client import guard.
- `npm run typecheck` runs the TypeScript check.
- Manual checks are listed in [docs/manual-verification.md](docs/manual-verification.md).

## Licence

All rights reserved. See [LICENSE](LICENSE).
