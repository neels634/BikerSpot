# BikerSpot API

NestJS 11 + Prisma 7 + PostgreSQL backend for BikerSpot, built around the existing Vite/React frontend
(which is unchanged; it keeps using its mock stores until the integration phase).

## Status

| PRD phase | State |
|---|---|
| 1 — Backend foundation | ✅ Done: NestJS, Prisma, PostgreSQL, validated env config, global error handling, structured logging, security headers, CORS, body limits, health checks, OpenAPI, migrations, tests |
| 2 — Authentication | ✅ Done: register, login, logout, logout-all, me, refresh; Argon2id; DB sessions in HttpOnly cookies; expiry + rotation; CSRF; per-IP rate limits; per-username lockout; audit log |
| 3 — Users, profiles, garage | ⏭ Next |
| 4–10 | Not started. The frontend is still on mock data (Phase 10 connects it). |

## Quick start (local)

```bash
cd backend
npm install                 # also runs `prisma generate`
cp .env.example .env        # then fill SESSION_SECRET + DEV_DB_PASSWORD (or keep the generated .env)
npm run db:start            # terminal 1: local PostgreSQL on :54329 (Ctrl+C to stop)
npm run migrate:deploy      # apply migrations
npm run start:dev           # terminal 2: API on http://localhost:3000 (watch mode)
```

In another terminal at the repo root, `npm run dev` starts the frontend; Vite proxies `/api/*` to the API,
so the browser talks to one origin. API docs: http://localhost:3000/api/docs

**No PostgreSQL install needed for development.** `npm run db:start` runs a real PostgreSQL server
from `node_modules` (`embedded-postgres`) with data in `backend/.pgdata` (git-ignored). It creates a
non-superuser `bikerspot` role and the `bikerspot_dev` / `bikerspot_test` databases. Production
uses a managed PostgreSQL via `DATABASE_URL`.

## Scripts

| Script | What it does |
|---|---|
| `npm run db:start` | Local PostgreSQL for development |
| `npm run migrate:dev -- --name <change>` | Create + apply a migration after editing `prisma/schema.prisma` (also regenerates the client) |
| `npm run migrate:deploy` | Apply pending migrations (CI/production) |
| `npm run migrate:status` | Show migration state |
| `npm run start:dev` / `build` / `start` | Watch mode / compile / run compiled |
| `npm run typecheck` / `lint` | TypeScript (app + scripts) / ESLint (type-aware) |
| `npm test` | Unit tests (Jest) |
| `npm run test:e2e` | End-to-end tests against a **throwaway PostgreSQL** that the suite starts, migrates and deletes itself |

## Layout

```
backend/
  prisma/schema.prisma, migrations/   data model (snake_case tables) + versioned SQL migrations
  prisma.config.ts                    Prisma 7 CLI config (reads backend/.env)
  scripts/dev-db.ts, test-db.ts       local / test PostgreSQL runners
  src/
    main.ts, app.factory.ts           bootstrap; createApp() is shared by main and the e2e tests
    app.module.ts                     module graph, global guards / filter / interceptor
    config/env.ts                     Zod-validated environment (fails fast; never prints values)
    prisma/                           PrismaService (pg driver adapter)
    common/                           errors, exception filter, Zod pipe, envelope, logging, body parser
    health/                           GET /api/health, /api/health/ready
    audit/                            AuditService → audit_logs
    auth/                             controller, services (sessions, passwords, lockout), guards, schemas
  test/                               e2e specs + global DB setup/teardown
```

## API conventions

- Base path `/api`. JSON only. Success: `{ "success": true, "data": … }`. 204 responses have no body.
- Errors (all of them, including framework / parser / database errors):
  `{ "success": false, "error": { "code", "message", "details": [{ "path", "message" }], "requestId" } }`.
  No stack traces or SQL ever leave the server.
- Status codes: 200, 201, 204, 400, 401, 403, 404, 409, 413, 422 (validation), 429, 500, 503.
- Validation: **Zod everywhere** via `ZodValidationPipe`; unknown keys are stripped (no mass assignment).
- Every response carries `X-Request-Id` (a safe incoming id is honoured), also logged with each request.

## Authentication (for the frontend integration)

1. `GET /api/auth/csrf` → `{ csrfToken }` (also sets the `bs_csrf` cookie).
2. Every `POST/PUT/PATCH/DELETE` sends `X-CSRF-Token: <csrfToken>` with `credentials: 'include'`.
3. `POST /api/auth/register` or `/login` with `{ username, password }` → sets the `bs_session` cookie and returns
   `{ user, csrfToken, sessionExpiresAt }` (use the new `csrfToken` from here on).
4. `GET /api/auth/me` → current user, or 401 `UNAUTHORIZED` / `SESSION_EXPIRED`.
5. `POST /api/auth/refresh` rotates the session token; `POST /api/auth/logout` ends this session;
   `POST /api/auth/logout-all` ends every session for the account.

Error codes to handle: `INVALID_CREDENTIALS`, `USERNAME_TAKEN`, `VALIDATION_ERROR`, `ACCOUNT_LOCKED`,
`ACCOUNT_SUSPENDED`, `SESSION_EXPIRED`, `UNAUTHORIZED`, `CSRF_INVALID`, `TOO_MANY_REQUESTS`.

Rules: username 3–30 chars, letters/numbers/underscore, case-insensitive (stored lower-case), some names
reserved. Password 10–128 chars, at least 3 of lower/upper/digit/symbol, must not contain the username,
not on the common-password list.

## Security controls in place

| Control | Implementation |
|---|---|
| Password storage | Argon2id, m=19 MiB, t=2, p=1 (OWASP); hash never serialised (`toPublicUser`) |
| Sessions | 256-bit random token in `bs_session` cookie (HttpOnly, SameSite=Lax, Path=/api, Secure in prod); DB stores only HMAC-SHA256(SESSION_SECRET, token) |
| Expiry | Absolute (`SESSION_TTL_DAYS`, 30) + sliding idle (`SESSION_IDLE_DAYS`, 7); refresh rotates the token but never extends the absolute expiry; expired/revoked sessions rejected and cookie cleared |
| Logout | Server-side revocation (single session or all sessions) |
| Session fixation | Any session cookie sent with a login is revoked; login issues a fresh token |
| CSRF | Origin/Referer must equal `FRONTEND_URL` + double-submit token on all unsafe methods (login included) |
| Brute force | Per-IP limits (`RATE_LIMIT_PER_MIN` 300, `AUTH_RATE_LIMIT_PER_MIN` 10); per-username lockout (`LOGIN_MAX_FAILURES` 5 → `LOGIN_LOCK_MINUTES` 15) stored in PostgreSQL |
| Enumeration | Unknown user, wrong password: identical response and comparable timing (dummy Argon2 verify); lockout applies to non-existent usernames too |
| Headers | Helmet (strict CSP for the API, HSTS, nosniff, no `X-Powered-By`) |
| CORS | Only `FRONTEND_URL`, credentials allowed |
| Input | Zod validation, 100 KB body limit, malformed JSON → 400 |
| SQL injection | Prisma parameterised queries only |
| Secrets | Env vars only; `.env` git-ignored; config errors print variable names, never values; logs redact cookies, auth headers, passwords, tokens |
| Audit | `audit_logs` rows + structured `security: true` log lines for REGISTER, LOGIN, LOGIN_FAILED, ACCOUNT_LOCKED, LOGOUT, LOGOUT_ALL, SESSION_REFRESHED |
| Production guards | Startup refuses: DB URL without `sslmode=require` (unless `DATABASE_SSL_DISABLED=true`), non-https `FRONTEND_URL`, non-Secure cookies. Swagger off unless `SWAGGER_ENABLED=true` |

## Environment variables

See `.env.example`. Required: `DATABASE_URL`, `SESSION_SECRET` (32+ chars), `FRONTEND_URL`.
Optional: `PORT`, `NODE_ENV`, `LOG_LEVEL`, `SWAGGER_ENABLED`, `TRUST_PROXY`, `COOKIE_SECURE`,
`SESSION_TTL_DAYS`, `SESSION_IDLE_DAYS`, `RATE_LIMIT_PER_MIN`, `AUTH_RATE_LIMIT_PER_MIN`,
`LOGIN_MAX_FAILURES`, `LOGIN_LOCK_MINUTES`, `DATABASE_SSL_DISABLED`. Storage / maps keys are reserved for later phases.

## Production notes (to finish in Phase 9)

- Use two DB roles: a migration role (DDL, used only by `migrate deploy`) and a least-privilege app role
  (DML on the app schema). Connect with `sslmode=require` or stricter.
- Enable automated backups with point-in-time recovery on the managed PostgreSQL.
- Behind a load balancer set `TRUST_PROXY=true`. With more than one API instance, move the rate-limit
  store to Redis (the per-username lockout is already in PostgreSQL).
- If the API runs on `api.bikerspot.in` and the app on `bikerspot.in`, cookies stay first-party (same site);
  the frontend gets the CSRF token from the JSON body rather than reading the cookie.
- Expired sessions and stale `login_throttles` rows should be purged by a scheduled job.

## Decisions & known limitations

- **Frontend stays on Vite + React** (the PRD says not to replace the framework); Next.js is not required for the API.
- **NestJS 11**, not 12: 12 is ESM-only, which breaks Jest/CommonJS tooling. 11 is the mature, CommonJS line.
- **Prisma 7.10** (latest stable; npm's `latest` tag currently points to an 8.0 release candidate).
- `npm audit --omit=dev` reports 0 runtime vulnerabilities (with `overrides` for `js-yaml`, `mysql2`, `deepmerge-ts`,
  all inside tooling paths). Remaining advisories are moderate and confined to the Jest dev toolchain.
- npm 11 blocks install scripts by default; approved ones are listed in `package.json` → `allowScripts`
  (`@scarf/scarf` analytics and `@parcel/watcher` native build are denied).
- Password reset is not implemented: the PRD has no email, so recovery needs a product decision
  (e.g. recovery codes issued at sign-up, or admin-assisted reset).
