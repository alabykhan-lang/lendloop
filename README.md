# LendLoop

**Borrow what you need. Lend what you don't.**

A neighborhood tool-lending board with automated workflows, built as a
take-home assignment. Neighbours list tools, request to borrow them for a
date range, owners approve/decline, loans are marked returned, and n8n
automates notifications and overdue reminders.

## Stack

- **Next.js (App Router) + TypeScript** — UI
- **Clerk** — authentication
- **Convex** — data + backend (queries, mutations, actions, HTTP endpoints)
- **n8n** (self-hosted via Docker, or n8n Cloud) — automation workflows

## Quick start (demo mode — zero accounts)

```bash
npm install
npm run dev        # http://localhost:3000
```

With no keys configured the app runs in a clearly-labelled **demo mode**:
seeded data and demo users (a regular user, a neighbour, an admin) so every
flow — public list, browse/filter, list a tool, request, approve/decline,
mark returned, admin remove/trusted-lender — can be reviewed immediately.
Demo data lives in `lib/seed.ts`; it is never mixed with real data.

## Full setup (Clerk + Convex + n8n)

### 1. Clerk

1. Create a Clerk application; copy the publishable + secret keys.
2. In Clerk → JWT Templates, create a template named **`convex`**
   (Convex provides a preset). Note the issuer domain.

### 2. Convex

```bash
npx convex dev     # links/creates a deployment, regenerates convex/_generated
```

Set Convex environment variables (dashboard or CLI):

```bash
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://<your-clerk-issuer>
npx convex env set N8N_REQUEST_WEBHOOK_URL https://<your-n8n>/webhook/lendloop-request
npx convex env set N8N_WEBHOOK_SECRET "$(openssl rand -hex 32)"
```

### 3. Next.js env (`.env.local`, see `.env.example`)

```bash
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_...
CLERK_SECRET_KEY=sk_...
NEXT_PUBLIC_CONVEX_URL=https://<deployment>.convex.cloud
```

### 4. n8n

```bash
cp .env.example .env   # set N8N_WEBHOOK_SECRET (same value as Convex),
                       # CONVEX_SITE_URL=https://<deployment>.convex.site
docker compose up -d   # http://localhost:5678
```

Import the workflows from `n8n/` (error handler first, then set it as the
**Error Workflow** in the other two workflows' settings), add SMTP
credentials in n8n, and activate. Note: cloud Convex cannot call
`localhost` — for local n8n + cloud Convex, expose n8n with a tunnel
(e.g. ngrok/cloudflared) and use that URL as `N8N_REQUEST_WEBHOOK_URL`,
or use n8n Cloud.

## Architecture

```
Browser ── Clerk (auth, JWT "convex" template)
   │
   └── Next.js App Router UI (app/page.tsx)
          │  queries/mutations (identity checked server-side)
          ▼
       Convex ── tools / requests / users tables (convex/schema.ts)
          │        RBAC enforced in every function (convex/lib.ts)
          │
          ├─ action: signed webhook ──► n8n "Request Notification"
          │                              └─ verify HMAC → email owner/borrower
          │
          └─ HTTP endpoints ◄── n8n "Overdue Reminders" (daily schedule)
                 GET  /overdue-loans    (HMAC-signed fetch)
                 POST /reminder-sent    (HMAC-signed, idempotent write-back)
       n8n "Error Handler" alerts on any workflow failure.
```

### Roles & rules (enforced in Convex, not just UI)

- **Public**: read-only list of available tools — **name + category only**.
  Owner identity is stripped by projection in `tools.listPublic`; it never
  leaves the server.
- **User**: create/edit/remove only own listings; request others' tools;
  approve/decline only requests on own tools; mark returned only own
  loans (as owner or borrower).
- **Admin**: remove any listing, view all loans, mark/unmark
  **Trusted Lender**. Admin role is assigned in the Convex dashboard /
  Clerk webhook — never accepted from client input.

### Automation reliability

- **Signed both directions**: HMAC-SHA256 with a shared secret
  (`N8N_WEBHOOK_SECRET`) in env vars / n8n credentials — never in code or
  exported workflow JSON. Signatures verified with constant-time compare.
- **Data minimization**: webhook payloads contain only what the
  notification needs (event, tool name, dates, recipient name/email).
- **Retries + visibility**: Convex retries the webhook 3× with backoff;
  n8n nodes retry 3×; final failures are stamped on the loan
  (`lastAutomationEvent`, visible in UI) and alerted via the error
  workflow. Nothing fails silently.
- **Idempotency**: notification calls carry `x-idempotency-key`;
  reminder write-backs carry `requestId:date` keys and duplicate
  write-backs are no-ops, so retries/re-runs never double-remind.
- **Bonus**: each loan shows its last automation event
  (e.g. "Reminder sent 2026-12-27") in My requests / Incoming / Admin.

## Security & data-minimization decisions

- Public projection strips owner details at the query layer.
- Authenticated browse returns a `Trusted Lender` boolean, not owner
  name/email.
- Every mutation re-checks identity + ownership server-side; the UI
  mirroring rules is convenience, not the control.
- Secrets only in env/credentials; `.env*` git-ignored; workflow exports
  reference `$env.*` and credential placeholders.
- Webhook endpoints reject unsigned/badly-signed calls with 401.
- Dates validated server-side; self-borrowing rejected; double-deciding a
  request rejected.

## What I would change for production

- Clerk webhook → Convex user sync (instead of lazy `users.ensure`), and
  admin role via Clerk `publicMetadata` synced server-side.
- Pagination + indexes for tool/request lists; full-text search.
- Date-overlap conflict checks (prevent approving overlapping loans of the
  same tool) and a proper loan state machine with audit log table.
- Rate limiting / abuse controls on request creation; email verification
  before first listing; image uploads via Convex file storage with
  type/size validation.
- n8n on a managed host with queue mode + Postgres, secrets in a vault,
  webhook IP allow-listing where possible, and alerting to Slack/PagerDuty.
- Observability: structured logs, Convex log drains, uptime checks on the
  HTTP endpoints, and a dead-letter view for failed notifications.
- Tests: Convex function tests for every RBAC rule, webhook signature
  tests, Playwright happy-path E2E; CI running typecheck/lint/tests.
- Accessibility pass (labels, focus states, contrast) and i18n.

## Scripts

```bash
npm run dev        # local dev
npm run build      # production build
npm run typecheck  # tsc --noEmit
```
