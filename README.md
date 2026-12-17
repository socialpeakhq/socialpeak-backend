# socialpeak-backend

REST API for SocialPeak, a social media management app for Facebook Pages and their linked Instagram accounts. It handles user accounts and workspaces, connects a workspace to Meta through OAuth, publishes and schedules posts, and collects Page and post insights from the Meta Graph API on a schedule. The web client is [socialpeak-frontend](https://github.com/socialpeakhq/socialpeak-frontend).

## Tech stack

- NestJS 11 (TypeScript)
- PostgreSQL with Prisma 7 (`@prisma/adapter-pg`)
- `@nestjs/schedule` for cron jobs
- `@nestjs/jwt` for access and refresh tokens, `argon2` for password hashing
- `class-validator` and `class-transformer` for request validation
- Cloudflare R2 through `@aws-sdk/client-s3` for uploaded media, `sharp` for image padding
- Meta Graph API, called with the built-in `fetch`
- Jest and Supertest for tests

## Architecture

All feature code lives in `src/modules`.

| Module | Responsibility |
| --- | --- |
| `auth` | Sign up, log in, refresh tokens, log out, and `GET /auth/auth-details` for the current user. |
| `workspace` | Lists the workspaces owned by the current user. |
| `meta` | Meta OAuth flow (`/meta/connect`, `/meta/callback`), stores the encrypted user and Page access tokens, lists linked Pages, and refreshes expiring user tokens. |
| `meta-insights` | Syncs Page-level insights for Facebook and Instagram into `InsightsSnapshots` and serves them to the dashboard. Backfills recent history after a Page is connected. |
| `meta-posts/posts` | Uploads media, publishes posts, videos and stories to Facebook and Instagram, and manages scheduled posts (list, edit, cancel). |
| `post-analytics` | Syncs per-post insights into `PostAnalytics` and serves workspace and single-post analytics, including a median of comparable posts. |
| `prisma` | `PrismaService`, the shared database client. |

Cross-cutting pieces:

- `src/guards/auth.guard.ts`: global guard that requires a Bearer access token.
- `src/decorators/public.decorator.ts`: `@Public()` marks routes that skip the guard.
- `src/decorators/current-user.decorator.ts`: `@CurrentUser()` reads the JWT payload.
- `src/utils/token-cipher.ts`: AES-256-GCM encryption for stored Meta tokens.
- `src/utils/transform.interceptor.ts`: wraps every response as `{ statusCode, mmessage, data }`.

## Scheduled jobs

Cron times use the server's local time zone.

| Job | Schedule | Purpose |
| --- | --- | --- |
| `MetaService.refreshExpiringConnections` | Daily at 1:00 | Exchanges Meta user tokens that expire within 7 days for new long-lived tokens. |
| `MetaInsightsService.metaInsightsJob` | Daily at 2:00 | Syncs Page insights for every connected Page and stores them for the previous day. |
| `PostAnalyticsService.postAnalyticsJob` | Daily at 3:00 | Syncs insights for post targets published in the last 14 days and stores them for the current day. |
| `PostsService.processPendingInstagramContainers` | Every 30 seconds | Checks Instagram media containers that are still processing and publishes them when they are ready. |
| `PostsService.publishPendingScheduledPosts` | Every minute | Publishes scheduled posts whose `scheduled_at` has passed. |

## Key design decisions

- **Idempotent insights storage.** Page insights are stored as one row per Page, platform, metric and day, with a unique constraint on `(facebook_page_id, platform, metric, captured_at)`. Post insights use a unique constraint on `(post_target_id, metric, captured_at)`. Both syncs write with upserts, so running a sync again on the same day updates the existing rows instead of adding duplicates.
- **Failure isolation.** The insights job syncs each Page in its own `try/catch`, and the post analytics job does the same for each post target, so one failing account does not stop the rest.
- **Single publisher per scheduled post.** Before publishing, the scheduler claims a post with an atomic compare-and-set update (`updateMany` where `id` matches and `status` is `scheduled`, setting `status` to `processing`). If no row was updated, another worker already claimed it and the post is skipped.
- **Authentication.** Passwords are hashed with argon2. Access tokens last 15 minutes and refresh tokens last 7 days, each signed with its own secret. Refreshing issues a new pair and replaces the stored refresh token, and a refresh token that does not match the stored one is rejected. A global guard protects every route unless it is marked `@Public()`.
- **Encrypted Meta tokens.** Meta user and Page access tokens are encrypted with AES-256-GCM before they are stored.

## Environment variables

See `.env.example`. Never commit a real `.env`.

| Name | Purpose |
| --- | --- |
| `PORT` | HTTP port. Defaults to 3001. |
| `DATABASE_URL` | PostgreSQL connection string. |
| `JWT_SECRET` | Signs access tokens. |
| `JWT_REFRESH_SECRET` | Signs refresh tokens. |
| `TOKEN_ENCRYPTION_KEY` | Base64 key (32 bytes) for encrypting stored Meta tokens. |
| `META_APP_ID` | Meta app ID. |
| `META_APP_SECRET` | Meta app secret. |
| `META_REDIRECT_URI` | OAuth callback URL, pointing at `GET /meta/callback`. |
| `META_OAUTH_STATE_SECRET` | Signs the OAuth state token. |
| `META_GRAPH_API_VERSION` | Optional Graph API version. Defaults to `v21.0`. |
| `META_OAUTH_SCOPES` | Optional comma-separated OAuth scopes that replace the defaults. |
| `FACEBOOK_GRAPH_URL` | Graph API base URL used by the publishing code. |
| `FRONTEND_URL` | Origin that receives the OAuth popup result. |
| `R2_ENDPOINT` | R2 (S3-compatible) endpoint. |
| `R2_ACCESS_KEY` | R2 access key ID. |
| `R2_SECRET_ACCESS_KEY` | R2 secret access key. |
| `R2_PUBLIC_URL` | Public base URL for uploaded files. |

## Getting started

Requirements: Node.js, npm and a PostgreSQL database.

```bash
npm install
cp .env.example .env   # then fill in the values
npx prisma migrate deploy   # or: npx prisma migrate dev, for local development
npm run start:dev
```

The API listens on `PORT`, or 3001 by default.

## Scripts and testing

| Command | What it does |
| --- | --- |
| `npm run start:dev` | Starts the API in watch mode. |
| `npm run build` | Compiles to `dist`. |
| `npm run start:prod` | Runs the compiled build. |
| `npm run lint` | Runs ESLint with `--fix`. |
| `npm test` | Runs the unit tests (`src/**/*.spec.ts`). |
| `npm run test:cov` | Runs the unit tests with coverage. |
| `npm run test:e2e` | Runs the end-to-end tests in `test/`. |

The end-to-end test boots the full `AppModule`, which connects to the database in `DATABASE_URL` and starts the scheduled jobs. Run it only against a local development database.

## Known limitations and roadmap

- Meta API calls are not retried. Rate-limit and server errors should be retried with backoff.
- When a Meta token expires or is revoked, the connection is not marked as needing reconnection.
- The last sync time and last error are not stored per Page.
- Insights syncs run all Pages inside one job. A database-backed queue with one job per Page would isolate failures and spread the load.
- A scheduled post that stays in `processing` (for example after a crash between the claim and publishing) is never recovered.
- Each user has a single stored refresh token, so logging in on one device ends the session on another. A sessions table per device would fix this.
