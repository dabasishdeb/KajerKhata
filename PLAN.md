# KajerKhata — Project Plan (`PLAN.md`)

> Approved design choice: Font **Hind Siliguri** (`next/font/google`). Phase 4B is optional (execute only if Phase 4 is live and before 31 Dec 2026 10:00 UTC+6).
> Highest priority rule: **Zero fake** — every control must perform a real DB read/write or built page/browser action; no mock data, `href="#"`, empty handlers, or "coming soon".

---

## 1. Phase Order

| Phase | Scope |
|---|---|
| **Phase 1** | Official Next.js CLI scaffold (App Router, TS strict, Tailwind), Prisma + Neon, full schema + first migration, `.env.example` (including `TEST_DATABASE_URL`), `npm run check:real` (plain Node script), **design tokens + `Hind Siliguri` font**, simple Bangla landing page (no unbuilt links), `/docs` (only what exists), `AI_USAGE.md`, `README.md` (with AI and third-party disclosure). |
| **Phase 2** | Employer registration, login, logout, PostgreSQL sessions (`httpOnly`, `secure`, `sameSite`), worker activation code, password & PIN setup/change, role-based route protection, PostgreSQL rate limiting, CLI `create-admin`, demo seed & reset scripts, permission tests. |
| **Phase 3** | Add workers with daily rate (+ reissue activation code), link existing worker to second employer (after worker accepts), add/confirm/cancel work days & payments from both sides (including PIN on employer's device), balance & pending totals, per-khata SHA-256 hash chain in audit rows, unit tests (incl. employer isolation & worked balance example). **Two marks (মালিক/শ্রমিক stamps), worker home, and month হাজিরা grid.** |
| **Phase 4** | Disputes with reason (incl. PIN on employer's device), admin resolution, correction requests & correction records, admin recovery codes, audit log page, printable Bangla statement with print styles, tests. |
| **Phase 4B** *(optional)* | Chain integrity check, chain code on statement, read-only share link + QR (`>=128-bit` token, 90-day expiry, revocable, no phone numbers, rate-limited), tests. |
| **Phase 5** | Polish every screen per role at 360px, 768px, desktop (layout, contrast, labels, focus order, empty/loading/error states, Bangla wording). Screenshots. |
| **Phase 6** | Security & performance audit (ownership, validation, secrets, headers, `npm audit`, slow queries, client bundle), fixes, 1 real Playwright E2E test against `TEST_DATABASE_URL`. |
| **Phase 7** | Final `/docs` and `README.md` (overview, problem, SDG 8.8, users, features, setup/run, demo logins, tests, synthetic data notice, libraries + versions, AI disclosure, limitations, walkthrough, comparison). |
| **Phase 8** | Final live verification as strict judge, Zero fake audit, requirement table sign-off. |

---

## 2. Design Tokens (Phase 1)

- Font: **Hind Siliguri** via `next/font/google`
- Body: `17px`, line-height `1.6`, no letter-spacing on Bangla
- Amount owed: `>= 48px`
- Controls: `>= 48px` height, `1` column on phone, ruled rows (no shadowed cards)
- CSS variables:
  - `--paper: #FFFFFF`
  - `--ink: #1B1F2A`
  - `--ink-soft: #4A5160` (also input borders)
  - `--rule: #D8DEE8`
  - `--accent-red: #9F1D20` (no green/amber status colours)
- Two marks (Phase 3): মালিক and শ্রমিক সিল — dashed + `বাকি` (pending), solid + `✓` (confirmed), red + `!` (disputed). Inline SVGs only.
- Number inputs accept both Bangla and English digits. Negative balance shown as `অগ্রিম` in words.

---

## 3. Prisma Schema Draft

All money stored as integer paisa (`Int`). Work/payment dates stored as `Asia/Dhaka` calendar dates (`DateTime @db.Date`).

- `User`: `id`, `name`, `phone` (unique), `passwordHash`, `pinHash?`, `pinFailedAttempts`, `pinLockedUntil?`, `role` (`EMPLOYER | WORKER | ADMIN`), `isDemo` (Boolean, default `false`), `isActive`, `createdAt`, `updatedAt`
- `Session`: `id`, `tokenHash` (unique), `userId`, `expiresAt`, `createdAt` (index: `userId`, `expiresAt`)
- `OneTimeCode`: `id`, `codeHash` (unique), `purpose` (`WORKER_ACTIVATION | PASSWORD_RECOVERY | PIN_RECOVERY`), `userId`, `khataId?`, `issuedById`, `expiresAt`, `usedAt?`, `revokedAt?`, `createdAt` (index: `userId`, `purpose`)
- `Khata`: `id`, `employerId`, `workerId`, `dailyRatePaisa` (`Int`), `status` (`PENDING_LINK | ACTIVE`), `isDemo`, `createdAt`, `updatedAt` (`@@unique([employerId, workerId])`, indexes: `employerId`, `workerId`)
- `WorkDay`: `id`, `khataId`, `workDate` (`@db.Date`), `amountPaisa` (`Int`, snapshot), `note?`, `status` (`PENDING | CONFIRMED | DISPUTED | REJECTED | CANCELLED`), `createdById`, `confirmedById?`, `confirmMethod?` (`OWN_DEVICE | EMPLOYER_PIN`), `confirmedAt?`, `disputeReason?`, `originalWorkDayId?`, `isCorrection` (`Boolean`), `createdAt`, `updatedAt` (indexes: `khataId`, `workDate`, `status`; partial unique index in migration SQL: one active non-correction `WorkDay` per `(khataId, workDate)` where `status NOT IN ('CANCELLED', 'REJECTED')`)
- `Payment`: `id`, `khataId`, `paymentDate` (`@db.Date`), `amountPaisa` (`Int`), `note?`, `status` (`PENDING | CONFIRMED | DISPUTED | REJECTED | CANCELLED`), `createdById`, `confirmedById?`, `confirmMethod?` (`OWN_DEVICE | EMPLOYER_PIN`), `confirmedAt?`, `disputeReason?`, `originalPaymentId?`, `isCorrection` (`Boolean`), `createdAt`, `updatedAt` (indexes: `khataId`, `paymentDate`, `status`)
- `CorrectionRequest`: `id`, `khataId`, `targetType` (`WORK_DAY | PAYMENT`), `targetId`, `requestedById`, `proposedAmountPaisa` (`Int`), `reason`, `status` (`PENDING | APPROVED | REJECTED`), `resolvedById?`, `resolutionNote?`, `createdRecordId?`, `createdAt`, `resolvedAt?` (indexes: `khataId`, `status`)
- `AuditLog`: `id`, `khataId?`, `actorId`, `action`, `entityType`, `entityId`, `payloadJson`, `prevHash?`, `entryHash`, `createdAt` (`@@unique([khataId, prevHash])`, indexes: `khataId`, `actorId`, `createdAt`)
- `ShareLink` *(Phase 4B)*: `id`, `khataId`, `tokenHash` (unique), `createdById`, `expiresAt`, `revokedAt?`, `revokedById?`, `createdAt` (index: `khataId`)
- `RateLimitBucket`: `key` (PK), `count` (`Int`), `windowStart`, `expiresAt`

---

## 4. Permission Table per Role

| Action / Resource | Employer | Worker | Admin | Public |
|---|:---:|:---:|:---:|:---:|
| View landing `/` & `/docs` | Yes | Yes | Yes | Yes |
| Register employer account | Yes | No | No | Yes |
| Login / logout | Yes | Yes | Yes | Yes (login) |
| Activate worker account (one-time code) | No | Yes | No | Yes (with code) |
| Change own password / PIN (non-demo only) | Yes | Yes | Yes | No |
| View own khatas | Yes (own only) | Yes (own only) | No | No |
| Add worker / reissue activation code | Yes (own) | No | No | No |
| Accept/reject link from 2nd employer | No | Yes | No | No |
| Update khata daily rate | Yes (own) | No | No | No |
| Add work day / payment | Yes (own khata) | Yes (own khata) | No | No |
| Confirm / dispute other side's pending record | Yes | Yes (own or PIN) | No | No |
| Cancel own pending record | Yes | Yes | No | No |
| Request correction on confirmed record | Yes (own khata) | Yes (own khata) | No | No |
| Resolve dispute / approve/reject correction | No | No | Yes (`isDemo` match) | No |
| Issue recovery code (password/PIN) | No | No | Yes (`isDemo` match) | No |
| View audit log | No | No | Yes (`isDemo` match) | No |
| Print statement | Yes (own) | Yes (own) | No | No |
| Create/revoke/list share link *(Phase 4B)* | Yes (own) | Yes (own) | No | No |
| View shared statement *(Phase 4B)* | Yes | Yes | Yes | Yes (no phone) |

---

## 5. Pages, Server Actions & Controls per Screen

| Screen | Role | Control (Button / Link / Form) | Real Action / Route | Phase |
|---|---|---|---|---|
| `/` | Public | Login / Register links *(added in Phase 2)*; `/docs` link | Navigates to built routes | P1 (landing + `/docs`), P2 (auth links) |
| `/docs` | Public | Navigation back to `/` | Navigates to `/` | P1 |
| `/register` | Public | Employer register form (name, phone, password) | `registerEmployer` (creates `User`, `Session`) | P2 |
| `/login` | Public | Login form (phone, password) | `login` (rate-limited, creates `Session`) | P2 |
| `/activate` | Public | Activation form (phone, code, password, PIN) | `activateWorker` (verifies `OneTimeCode`, sets hashes) | P2 |
| `/settings` | Auth | Change password form, change PIN form, logout | `changePassword`, `changePin`, `logout` (blocked for `isDemo`) | P2 |
| `/employer` | Employer | Add worker form (name, phone, daily rate) | `addWorkerOrLink` (creates worker+code or `PENDING_LINK`) | P3 |
| `/employer` | Employer | Khata row link | `/employer/khatas/[id]` | P3 |
| `/employer/khatas/[id]` | Employer | Update daily rate form | `updateDailyRate` | P3 |
| `/employer/khatas/[id]` | Employer | Reissue activation code button | `reissueActivationCode` | P3 |
| `/employer/khatas/[id]` | Employer | Add work day / add payment forms | `createWorkDay`, `createPayment` | P3 |
| `/employer/khatas/[id]` | Employer | Confirm / Dispute / Cancel buttons | `confirmRecord`, `disputeRecord`, `cancelRecord` | P3/P4 |
| `/employer/khatas/[id]` | Employer | Worker PIN confirm/dispute modal | `confirmWithPin`, `disputeWithPin` (5-try lock) | P3/P4 |
| `/employer/khatas/[id]` | Employer | Month হাজিরা grid cell link | Opens record detail panel/drawer | P3 |
| `/employer/khatas/[id]` | Employer | Request correction form | `requestCorrection` | P4 |
| `/employer/khatas/[id]` | Employer | Print statement link | `/khatas/[id]/statement` (`window.print()`) | P4 |
| `/worker` | Worker | Pending employer link Accept/Reject | `respondKhataLink` | P3 |
| `/worker` | Worker | Large Confirm / Dispute buttons on pending rows | `confirmRecord`, `disputeRecord` | P3/P4 |
| `/worker` | Worker | Khata link | `/worker/khatas/[id]` | P3 |
| `/worker/khatas/[id]` | Worker | Add work day / payment, Cancel, Request correction, Month grid, Statement | Same `lib/` actions scoped to worker | P3/P4 |
| `/admin` | Admin | Resolve dispute (Confirm / Reject + note) | `resolveDispute` (`isDemo` match) | P4 |
| `/admin` | Admin | Approve / Reject correction request | `resolveCorrection` (creates correction record) | P4 |
| `/admin` | Admin | Issue recovery code form | `issueRecoveryCode` | P4 |
| `/admin/audit` | Admin | Paginated audit log table | Server read of `AuditLog` (`isDemo` match) | P4 |
| `/khatas/[id]/statement` | E/W | Print button | `window.print()` | P4 |
| `/khatas/[id]/share` *(opt)* | E/W | Create / Revoke share link, Copy link, QR | `createShareLink`, `revokeShareLink` | P4B |
| `/s/[token]` *(opt)* | Public | Verify printed chain code form | `verifyChainCode` (rate-limited) | P4B |

---

## 6. Rule-to-Phase Mapping

| `AGENTS.md` Rule | Phase | Concrete Check |
|---|---|---|
| Zero fake (no mocks, stubs, `href="#"`, fake data) | P1–P8 | `npm run check:real` passes; control table verified per phase; reload & 2nd session check |
| Rule 1: Money as integer paisa; dates in `Asia/Dhaka` | P1, P3 | Schema uses `Int` + `@db.Date`; unit tests verify paisa math & Dhaka date parsing |
| Rule 2: Both sides confirm; PENDING/CONFIRMED/DISPUTED/REJECTED/CANCELLED | P3, P4 | Unit tests for all valid & invalid state transitions |
| Rule 3: Never edit/delete confirmed; corrections point to original | P3, P4 | Unit tests verify edit/delete throws; correction keeps original visible |
| Rule 4: Balance = confirmed wages - confirmed payments; pending separate | P3, P4 | Worked balance example test (৳800 / ৳600 pending -> ৳500 after correction) |
| Rule 5: Every state change writes an audit log row | P3, P4 | DB tests assert `AuditLog` row created in same transaction |
| Rule 6: Worker activation code; reissue; 2nd employer link requires accept | P2, P3 | Tests: old code rejected; existing phone does not duplicate user; name hidden until accept |
| Rule 7: PIN confirmation on employer device, hashed, 5-try lock, records method | P2, P3 | Tests: 5 wrong PINs lock; method recorded as `EMPLOYER_PIN` |
| Rule 8: Recovery without SMS via admin one-time code | P4 | Test: admin issues code; user resets password/PIN; demo blocked |
| Rule 9: Wage snapshot on creation; 1 active work day per worker/employer/date | P3 | Test: changing rate keeps old record; duplicate date rejected |
| Rule 10: Document SMS limitation | P1, P7 | Present in `/docs` and `README.md` |
| Proof: per-khata SHA-256 hash chain + unique `(khataId, prevHash)` | P3 | DB test verifies hash chain links in same tx |
| Proof 4B: chain check, chain code on statement, share link + QR | P4B | Tamper test fails check; revoked/expired shows nothing; no phone number exposed |
| Design tokens, `Hind Siliguri`, ৳ & Bangla digits, no gradients | P1, P3, P5 | Verified in CSS + browser screenshots at 360px/768px/desktop |
| Two marks, worker home, month হাজিরা grid | P3, P5 | Rendered in P3, polished & screenshotted in P5 |
| Engineering: `lib/` logic, server role/ownership checks, Zod, DB rate limit | P2–P6 | Unit tests + employer A vs B isolation test + Phase 6 audit |
| Demo accounts: isolated (`isDemo`), cannot change/recover pw/PIN, reset script | P2 | Tests verify demo admin sees only demo data; reset leaves real accounts untouched |
| AI disclosure & `AI_USAGE.md` | P1, P7 | Updated each phase; committed in repo |
| No commits outside build window (30 Dec 18:00 – 31 Dec 18:00 UTC+6) | P1–P8 | Clock checked before every commit |

---

## 7. Test List

- **Worked Balance Example (required):**
  - Daily rate `৳600` (`60000` paisa)
  - 3 confirmed work days (`৳1,800`), 1 pending work day (`৳600`), 1 confirmed payment (`৳1,000`)
  - Assert balance = **`৳800` (`80000` paisa)** and pending = **`৳600` (`60000` paisa)** shown separately
  - Admin approves correction lowering 1 confirmed day to `৳300` (`-30000` paisa adjustment / correction record)
  - Assert balance = **`৳500` (`50000` paisa)** and the original `৳600` record is still visible
- **Employer Isolation:** Employer A cannot read/write Employer B's khatas, work days, payments, or corrections.
- **Role & Demo Isolation:** Worker cannot access employer/admin routes; demo admin sees only `isDemo=true` data; demo users cannot change/recover password or PIN.
- **State Transitions & Immutability:** Cannot edit/delete `CONFIRMED` records; only creator cancels `PENDING`; only other side confirms/disputes `PENDING`; duplicate active work day on same date blocked.
- **Rate Snapshot:** Updating `dailyRatePaisa` does not alter existing `WorkDay` records.
- **Auth & Rate Limiting:** Invalid activation code/reissued old code rejected; 5 wrong PINs lock PIN; rate limit bucket blocks excess attempts in DB.
- **Hash Chain:** Audit entries chain via SHA-256 `(khataId, prevHash)`.
- **Phase 4B (if built):** Tampering a DB record fails chain check; expired/revoked share link shows nothing; no phone number in public share response.
- **Playwright E2E (Phase 6):** Full main flow against `TEST_DATABASE_URL` with no mocked/intercepted responses.
