# KajerKhata (কাজের খাতা)

A Bangla-first, mobile-first work-day and wage ledger where both employers and workers confirm every record. Built for SEU CS Spark'26 (Round 1), aligned with **SDG 8, Target 8.8** (labour rights and safe working environments).

## Current Status (Phase 1)
- Next.js (App Router, TypeScript strict, Tailwind CSS) scaffold
- Prisma schema (`prisma/schema.prisma`) for PostgreSQL (Neon)
- Design tokens (`src/app/globals.css`) and `Hind Siliguri` Bangla font (`next/font/google`)
- Plain Node verification script (`npm run check:real`)
- Landing page (`/`) with live database connectivity check and `/docs` page

## Local Setup
1. Copy `.env.example` to `.env` and fill in `DATABASE_URL`, `TEST_DATABASE_URL`, and `SESSION_SECRET` (never commit `.env`).
2. Install dependencies:
   ```bash
   npm install
   ```
3. Generate Prisma client:
   ```bash
   npx prisma generate
   ```
4. Push or migrate schema to your Neon database:
   ```bash
   npx prisma migrate dev --name init
   ```
5. Run checks and dev server:
   ```bash
   npm run check:real
   npm run lint
   npm run typecheck
   npm run build
   npm run dev
   ```

## Known Limitations
- Without SMS verification, the app cannot prove who holds a mobile number; registration, activation, recovery, and PIN confirmation depend on an honest handover.

## AI and Third-Party Disclosure
- **Open-source libraries & tools:** Next.js, React, Tailwind CSS, TypeScript, ESLint, Prisma, `@prisma/client`, PostgreSQL (Neon), Google Fonts (`Hind Siliguri`).
- **AI tools used:**
  - **Google Antigravity (Gemini Helium):** Project planning (`PLAN.md`), Phase 1 scaffolding, Prisma schema, CSS tokens, landing/docs pages, and verification scripts.
  - **Claude:** Problem analysis, idea refinement, and phase prompts.
- **Team contributions:** Font selection (`Hind Siliguri`), plan approval, environment/Neon/Vercel setup, and final review (tracked in `AI_USAGE.md`).
