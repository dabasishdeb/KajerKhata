# AI Usage Log

This file records AI assistance and team contributions for each phase.

## Phase 0: Plan
- **AI tool:** Google Antigravity (Gemini Helium)
- **What AI produced:** Drafted `PLAN.md` from project rules (Prisma schema draft, permission table, control table, rule-to-phase mapping, test list, phase order).
- **What the team did:** Chose the `Hind Siliguri` Bangla font and approved the plan.

## Phase 1: Setup and First Deploy
- **AI tool:** Google Antigravity (Gemini Helium)
- **What AI produced:** Scaffolded Next.js project, added Prisma schema and initial migration SQL, `.env.example`, `scripts/check-real.mjs`, design tokens and `Hind Siliguri` font setup, landing page, `/docs`, and `README.md`.
- **What the team did:** Set up Neon PostgreSQL, created the GitHub repository, and approved pushing Phase 1.

## Phase 2: Auth and Roles
- **AI tool:** Google Antigravity (Gemini Helium)
- **What AI produced:** Built `src/lib/{digits,errors,crypto,rate-limit,validation,auth,session-cookie,demo}.ts`, server actions (`src/app/actions/auth.ts`), UI pages (`/login`, `/register`, `/activate`, `/settings`, `/employer`, `/worker`, `/admin`), CLI scripts (`create-admin.ts`, `seed-demo.ts`, `reset-demo.ts`), and Vitest permission/auth tests.
- **What the team did:** Approved proceeding to Phase 3.

## Phase 3: Core Ledger
- **AI tool:** Google Antigravity (Gemini Helium)
- **What AI produced:** Built `src/lib/{format,ledger-math,audit-chain,khata}.ts`, partial unique index migration for `WorkDay`, server actions (`src/app/actions/khata.ts`), two-mark stamp components (`src/components/two-marks.tsx`), month হাজিরা grid (`src/components/month-grid.tsx`), ledger forms (`src/components/khata-forms.tsx`), shared khata detail view, worker home, employer dashboard, and unit/DB tests including the worked balance example.
- **What the team did:** Approved continuing build work.

## Phase 4: Disputes, Admin, Corrections, Recovery & Statement
- **AI tool:** Google Antigravity (Gemini Helium)
- **What AI produced:** Built `src/lib/phase4.ts`, `src/app/actions/phase4.ts`, `src/components/phase4-forms.tsx`, dispute & PIN dispute controls, correction request & approval workflow, admin resolution page (`/admin`), paginated audit log (`/admin/audit`), recovery redemption page (`/recover`), printable Bangla statement (`/khatas/[id]/statement`) with `@media print` styles, demo dispute/correction seeding, and unit tests.
- **What the team did:** Installed the Vercel plugin to enable automated deployment and approved proceeding.

## Phase 4B, Security Headers & Vercel Deployment
- **AI tool:** Google Antigravity (Gemini Helium)
- **What AI produced:** Built `src/lib/proof.ts`, `src/app/actions/proof.ts`, `src/components/proof-components.tsx`, `/khatas/[id]/share`, public `/s/[token]` verification page with QR code (`qrcode`), chain code on printable statement, security headers in `next.config.ts`, Next.js 16 prerender fix (`connection()` in `session-cookie.ts`), `vercel.json` (`sin1`), unit & DB tests, and deployed live to `https://kajerkhata.vercel.app`.
- **What the team did:** (To be filled in by the team.)

## Phase 7: Documentation
- **AI tool:** Google Antigravity (Gemini Helium)
- **What AI produced:** Finalized `/docs` and `README.md` with SDG 8.8 context, setup steps, demo logins & walkthrough, library versions, AI disclosure, and limitations.
- **What the team did:** (To be filled in by the team.)

## Phase 6 & 8: Security Audit, Fixes & Verification
- **AI tool:** Google Antigravity (Gemini Helium)
- **What AI produced:** Fixed SSR origin spoofing/hydration in `createShareLinkAction`, added rate limits to `addWorkerOrLink`, `reissueActivationCode`, and `createShareLink`, added `deltaPaisa` chain verification on approved corrections, filtered dashboard queries to `CONFIRMED`/`PENDING`, added HSTS + CSP security headers in `next.config.ts` and `overflow-x: clip` in `globals.css`. Verified all 7 demo logins, worked balance totals, hash chains, security headers, and protected redirects against live Neon DB and local production server.
- **What the team did:** (To be filled in by the team.)

## Earlier Planning
- **AI tool:** Claude
- **What AI produced:** Problem analysis, idea refinement, and phase prompts.
