# KajerKhata (কাজের খাতা)

A Bangla-first, mobile-first work-day and wage ledger where both employers and workers confirm every record. Built for **SEU CS Spark'26 (Round 1)**, aligned with **SDG 8, Target 8.8** (labour rights and safe working environments).

**Live HTTPS URL:** https://kajerkhata.vercel.app

## Problem & Approach
Day labourers and informal workers in Bangladesh often lack written proof of the days they worked or the wages they are owed. Many attendance apps record entries from one side; KajerKhata focuses on two-sided confirmation, immutable confirmed records with explicit correction entries, and verifiable statements both parties can share.

*(We make no claim that this is the first or only app in this space; this comparison covers only the workflow we built and checked.)*

## Features Built
- **Auth & Roles:** Employer registration, login/logout, PostgreSQL sessions (`httpOnly`, `secure`, `sameSite`), worker activation codes (reissuable before activation), second-employer linking after worker consent, password & PIN change (blocked for demo accounts), role-based route protection, PostgreSQL rate limiting, CLI real-admin creation (`npm run admin:create`).
- **Core Ledger:** Money stored as integer paisa; calendar dates in `Asia/Dhaka`; wage rate snapshot per work day; one active work day per worker/employer/date (partial unique index); both sides can add records and confirm/dispute the other side's pending entries (own device or worker PIN on employer's device with 5-try lock); creator can cancel pending records; balance and pending totals shown separately (negative balance labeled `অগ্রিম`).
- **Bangla Hal-Khata Design:** `Hind Siliguri` font, white paper, rule lines, red margin line, deep red accent, **two marks (`মালিক` / `শ্রমিক`)**, **worker home** with large amount owed, and **7-column month হাজিরা grid**.
- **Disputes, Admin, Corrections & Recovery:** Disputes with reason (also by worker PIN), admin resolution (`CONFIRMED` / `REJECTED`), correction requests creating confirmed correction records while keeping originals visible, admin-issued one-time recovery codes (`/recover`), paginated audit log (`/admin/audit`), printable Bangla statement (`/khatas/[id]/statement`).
- **Proof Features (Phase 4B):** Per-khata SHA-256 hash chain in audit logs (`unique(khataId, prevHash)`), integrity checker comparing current records against the audit chain, latest chain code on printed statement, and read-only share link + QR (`/khatas/[id]/share` → `/s/[token]`, >=128-bit token, 90-day expiry, revocable, no phone numbers, rate-limited).
- **Zero Fake:** Nothing in app code is mocked or hard-coded. All UI controls read/write the real PostgreSQL database via server actions/queries. Enforced by `npm run check:real`.

## Demo Logins (Synthetic Data Only)
All seeded demo accounts use synthetic data created through the same `lib/` functions as real actions. Demo accounts cannot change/recover passwords or PINs, and the demo admin only sees demo records.

- **Password (all demo accounts):** `DemoUser#2026`
- **Worker PIN (demo workers):** `2468`
- **Admin:** `01700000001`
- **Employer 1 (রহিম কনস্ট্রাকশন):** `01700000002`
- **Employer 2 (করিম এন্টারপ্রাইজ):** `01700000003`
- **Worker 1 (সোহেল মিয়া):** `01700000011`
- **Worker 2 (জামাল হোসেন):** `01700000012`
- **Worker 3 (নাসিমা বেগম):** `01700000013`
- **Worker 4 (রফিকুল ইসলাম):** `01700000014`

### Quick Walkthrough
1. Log in as **Employer 1** (`01700000002`) → open **সোহেল মিয়া**'s khata (shows ৳800 confirmed balance and ৳600 pending separately).
2. Log in as **Worker 1** (`01700000011`) → see the large amount owed and pending entry with Confirm / Dispute buttons.
3. Log in as **Admin** (`01700000001`) → resolve the seeded disputed work day and pending correction request on **জামাল হোসেন**'s khata, then inspect `/admin/audit`.
4. Open any khata → view **প্রিন্টযোগ্য বিবরণী** (with latest chain code) or **চেইন যাচাই ও শেয়ার লিংক** → generate a QR link and open `/s/<token>` without logging in.

## Local Setup & Commands
1. Copy `.env.example` to `.env` and fill in `DATABASE_URL`, a separate `TEST_DATABASE_URL`, and `SESSION_SECRET`.
2. Install packages:
   ```bash
   npm install
   ```
3. Generate Prisma client and apply migrations:
   ```bash
   npx prisma generate
   npx prisma migrate deploy
   ```
4. Seed demo data (or reset demo data without touching real accounts):
   ```bash
   npm run demo:seed
   npm run demo:reset
   ```
5. Create a real admin (CLI only):
   ```bash
   ADMIN_NAME="Admin Name" ADMIN_PHONE="017XXXXXXXX" ADMIN_PASSWORD="StrongPassword" npm run admin:create
   ```
6. Run verification & dev server:
   ```bash
   npm run check:real
   npm run lint
   npm run typecheck
   npm test
   npm run test:db   # requires TEST_DATABASE_URL pointing to a separate database
   npm run build
   npm run dev
   ```

## Tests
- **Unit tests (`npm test`):** `tests/auth.unit.test.ts`, `tests/khata.unit.test.ts`, `tests/phase4.unit.test.ts`, `tests/proof.unit.test.ts` — includes the worked balance example (`৳600` rate, 3 confirmed days, 1 pending day, `৳1,000` payment → `৳800` balance + `৳600` pending; correction to `৳300` → `৳500` balance with original visible), Bangla digit/date handling, role guards, two-marks logic, and hash chain tamper detection.
- **Database tests (`npm run test:db`):** `tests/auth.db.test.ts`, `tests/khata.db.test.ts`, `tests/proof.db.test.ts` — run against `TEST_DATABASE_URL` with no mocks (stops if empty or equal to `DATABASE_URL`).

## Known Limitations
- Without SMS verification, the app cannot prove who holds a mobile number; registration, activation, recovery, and PIN confirmation depend on an honest handover.
- The audit hash chain and share link detect later changes relative to a code someone already holds; they do not prove the work actually happened or who held a phone, and they are not legal proof. It is not a blockchain.
- Out of scope: SMS, payment gateway, chat, AI features, voice, maps.
- No Playwright E2E test was added yet in this repo because `TEST_DATABASE_URL` is not configured in `.env`.

## Libraries & Versions
- **Runtime:** `next@16.5.3`, `react@19.3.1`, `react-dom@19.3.1`, `@prisma/client@6.19.0`, `bcryptjs@3.0.2`, `zod@3.24.2`, `qrcode@1.5.4`
- **Dev / Test:** `prisma@6.19.0`, `tailwindcss@4.3.3`, `@tailwindcss/turbopack@4.3.3`, `typescript@^5`, `eslint@^10`, `eslint-config-next@16.5.3`, `vitest@3.2.4`, `tsx@4.20.3`, `@types/qrcode@1.5.5`, `@types/bcryptjs@3.0.0`
- **Infrastructure & Font:** PostgreSQL (Neon, Singapore), Vercel (region `sin1`), `Hind Siliguri` via `next/font/google`.

## AI and Third-Party Disclosure
- **AI tools used:**
  - **Google Antigravity (Gemini Helium):** Planning (`PLAN.md`), full implementation across Phases 1–4B & 7, unit/DB test authoring, `check:real` script, documentation, and Vercel deployment.
  - **Claude:** Problem analysis, idea refinement, and phase prompts.
- **Team contributions:** Font choice (`Hind Siliguri`), plan approval, Neon database & GitHub repository creation, Vercel plugin connection, and review (tracked in `AI_USAGE.md`).
