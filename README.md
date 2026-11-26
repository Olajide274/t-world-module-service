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

- **No multi-document transactions.** Local MongoDB runs standalone, which does not support transactions. The balance update is atomic on its own, with a compensating rollback if the ledger write fails. On Atlas (replica set) I would wrap both writes in `session.withTransaction()`.
- **Mocked integrations.** AI, Cloudinary, S3, and the blockchain are mocked behind interfaces; swapping in real SDKs does not touch callers.
- **Ledger immutability is application-level.** A real deployment would also restrict database permissions or hash-chain the rows.
- **Not built:** `POST /web3/verify-signature`, a background queue for AI runs, and automated tests (stretch items).

## What I would do next

1. Wrap balance + ledger writes in a transaction on Atlas.
2. Add tests for the reward service (concurrent debits, duplicate rewards).
3. Hash-chain ledger rows (`prevHash`) for tamper evidence.
4. Move AI runs onto a queue with retries.
5. Add signature verification for wallet-linked withdrawals.
