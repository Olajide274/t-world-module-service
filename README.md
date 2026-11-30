# T-World Module Service

Content + AI + tokenized rewards. A Node.js/Express/MongoDB backend with a ledger-based token economy tied to AI usage, mock Web3 conversion/withdrawal, a Cloudinary → S3 storage flow, and a minimal React admin UI.

## Stack

- **Backend:** Node.js (ES modules), Express 5, MongoDB + Mongoose 9, Zod 4, JWT, bcrypt
- **Admin UI:** React (Vite), Tailwind CSS
- **Mocked on purpose:** AI provider, Cloudinary, S3, blockchain (see "Trade-offs")

## Project structure

```
backend/
  src/
    config/        db connection
    models/        User, Content, AiUsage, TokenLedger, ContractConversion, Media
    routes/        thin route definitions
    controllers/   request handlers
    services/      reward.service (ledger), ai.service (provider + timeout), storage.service
    middleware/    auth + roles, validation, logging, error handler
    validators/    Zod schemas
    seed.js        demo users + starter tokens
admin-ui/          Vite + React + Tailwind
```

## Setup

**Requirements:** Node 20+, MongoDB (local or Atlas).

```bash
# Backend
cd backend
npm install
cp .env.example .env      # then edit values
npm run seed              # creates demo users (safe to re-run)
npm run dev               # http://localhost:5000

# Admin UI (second terminal)
cd admin-ui
npm install
npm run dev               # http://localhost:5173
```

For Atlas, set `MONGO_URI` to your `mongodb+srv://...` connection string.

### Environment variables

| Variable | Purpose |
|---|---|
| `PORT` | API port (default 5000) |
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET` | Token signing secret |
| `JWT_EXPIRES_IN` | Token lifetime (e.g. `1d`) |
| `AI_TIMEOUT_MS` | AI provider timeout (default 5000) |
| `AI_MOCK_DELAY_MS` | Force a slow mock provider (to demo TIMEOUT) |
| `AI_MOCK_FAIL` | `true` forces a provider failure (to demo FAILED) |

### Demo accounts (local testing only)

| Email | Password | Role |
|---|---|---|
| admin@tworld.test | Admin123! | admin |
| alice@tworld.test | Password123! | user (500 starter tokens) |
| bob@tworld.test | Password123! | user (500 starter tokens) |

## API

All routes except `/health` and `/auth/login` need `Authorization: Bearer <token>`.

| Method | Path | Notes |
|---|---|---|
| GET | `/health` | App + DB status |
| POST | `/auth/login` | Returns JWT |
| GET | `/auth/me` | Current user |
| POST | `/content` | Create content |
| GET | `/content?tag=&q=&page=` | Tag filter, text search, pagination |
| GET | `/content/:id` | Single item |
| POST | `/content/:id/ai/summarize` | Body: `tone`, `length`. Awards +5 tokens on success |
| GET | `/ai/runs` | AI run history (own runs; admin sees all) |
| GET | `/tokens/balance` | Current balance |
| GET | `/tokens/history` | Ledger, paginated |
| POST | `/tokens/convert` | `{ toAsset: MOCK_USDT or MOCK_ETH, amount }` |
| POST | `/tokens/withdraw` | Optional `{ conversionId }`; otherwise withdraws all converted |
| GET | `/tokens/conversions` | Conversion records |
| POST | `/media/upload` | multipart field `file` → Cloudinary (mock) |
| POST | `/media/:id/promote` | Cloudinary → S3 (mock) |
| GET | `/admin/users` | Admin only: all balances |
| GET | `/admin/users/:id/history` | Admin only: any user's ledger |
| GET | `/admin/reconcile` | Admin only: compares every user balance to the sum of their ledger |

Example summarize response:

```json
{ "status": "SUCCESS", "output": "...", "latencyMs": 640, "tokensAwarded": 5, "totalTokenBalance": 505 }
```

Exchange rates: 100 tokens = 1 MOCK_USDT, 200 tokens = 0.01 MOCK_ETH (20,000 tokens = 1 MOCK_ETH).

## Design decisions

**Ledger-based token economy.** Every balance change is a row in `token_transactions` with a signed `amount` and a `balanceAfter` snapshot. Summing a user's amounts must equal their `tokenBalance`, so the history can be audited.

**Atomic balance updates.** `recordTransaction` uses one `findOneAndUpdate` with a `$gte` guard and `$inc`. The check and the change happen in a single operation, so concurrent conversions cannot overspend and the balance cannot go negative. `balanceAfter` comes from the document MongoDB returns.

**Idempotent rewards.** A partial unique index on `(type, source, referenceId)` means one AI run can only ever be rewarded once. If the ledger insert fails, the balance change is rolled back.

**Append-only ledger.** Mongoose hooks block update and delete operations on ledger rows. This protects against application bugs; it is not a database-level guarantee.

**AI orchestration.** The provider sits behind a small interface (`summarize({ text, tone, length, signal })`). Calls are bounded by an `AbortController` timeout, latency is measured, every run is stored in `ai_runs` with a status (`SUCCESS`, `FAILED`, `TIMEOUT`), and failures return a clear fallback summary. Tokens are only awarded on `SUCCESS`.

**Conversion and withdrawal.** Conversion debits tokens through the ledger and writes a `contract_conversions` record with a mock transaction hash. Withdrawal flips a conversion from `CONVERTED` to `WITHDRAWN` with an atomic status update (no double withdrawal) and logs a `WITHDRAW` ledger row (amount 0, since tokens were debited at conversion).

**Storage flow.** `storage.service.js` defines the short-term (Cloudinary) and long-term (S3) interfaces. Promotion copies to S3 first, updates the database, and removes from Cloudinary last, so a failure never loses the asset.

**Security and ops.** Zod validation on every write route, JWT auth with role checks (401 vs 403), password hashing with bcrypt, uniform login errors, a request logger, a central error handler, and no secrets in git (`.env.example` only).

## Trade-offs and limitations

- **Transactions:** with `MONGO_TRANSACTIONS=true` (Atlas or any replica set) the balance update and the ledger row commit in one MongoDB transaction. On a standalone local MongoDB the flag is off and the balance update is atomic on its own, with a compensating rollback if the ledger write fails. Conversion and withdrawal records are still written in separate steps from the ledger, with compensation on failure.
- **Mocked integrations.** AI, Cloudinary, S3, and the blockchain are mocked behind interfaces; swapping in real SDKs does not touch callers.
- **Ledger immutability is application-level.** A real deployment would also restrict database permissions or hash-chain the rows.
- **Not built:** a background queue for AI runs (stretch item).

## What I would do next

1. Put conversion and withdrawal records in the same transaction as the ledger write.
2. Run the test suite in CI, including a concurrency test on a replica set.
3. Hash-chain ledger rows (`prevHash`) for tamper evidence.
4. Move AI runs onto a queue with retries.
5. Add signature verification for wallet-linked withdrawals.

## Abuse protection and consistency checks

- **Daily reward cap:** a user can earn at most `DAILY_EARN_CAP` tokens (default 50) from AI runs per UTC day. Beyond that, runs still succeed but award 0 tokens and return a `note`. The check reads today's `EARN`/`AI_USAGE` ledger rows before awarding. It is a read-then-write check, so parallel requests could overshoot slightly; the per-user rate limit keeps that small.
- **Rate limits:** login is limited per IP (`RATE_LIMIT_LOGIN_MAX` per 15 minutes) and summarize per user (`RATE_LIMIT_SUMMARIZE_MAX` per minute). Both return 429.
- **Headers and CORS:** `helmet` security headers; CORS restricted to `CORS_ORIGIN`.
- **Uploads:** 5 MB limit and a file type allow-list (images, PDF, text, JSON); other types return 415.
- **Reconciliation:** `GET /admin/reconcile` recomputes each user's ledger total and flags any balance that disagrees. It detects the small crash window between the balance write and the ledger write (see trade-offs); preventing it needs a transaction on Atlas.

### Extra settings

| Variable | Purpose |
|---|---|
| `CORS_ORIGIN` | Allowed browser origin (default `http://localhost:5173`) |
| `DAILY_EARN_CAP` | Max AI-earned tokens per user per UTC day (default 50) |
| `RATE_LIMIT_LOGIN_MAX` | Login attempts per IP per 15 min (default 20) |
| `RATE_LIMIT_SUMMARIZE_MAX` | Summarize calls per user per minute (default 10) |

## Tests

Run `cd backend && npm test` (Node's built-in runner, separate `tworld_test` and `tworld_test_api` databases, 21 tests). Unit tests cover the reward service and the AI service. API tests cover 401/403, validation, the daily cap, convert, double withdrawal, reconciliation, uploads and signature verification.

### Atlas / transactions

| Variable | Purpose |
|---|---|
| `MONGO_TRANSACTIONS` | `true` on Atlas or a replica set (balance + ledger in one transaction); `false` for standalone local MongoDB |

### Atlas / transactions

| Variable | Purpose |
|---|---|
| `MONGO_TRANSACTIONS` | `true` on Atlas or a replica set (balance + ledger in one transaction); `false` for standalone local MongoDB |
