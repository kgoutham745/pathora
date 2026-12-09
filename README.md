# Pathora — Pathology Lab Report Generation System

Multi-tenant, mobile-friendly, offline-capable web application for pathology labs to generate customizable A4/PDF reports across all test departments with QR code verification.

## Tech Stack
- **Framework**: Next.js 15 (App Router, TypeScript, Tailwind CSS v4)
- **Cloud Backend**: Supabase (PostgreSQL + Row-Level Security, Auth, Storage)
- **Offline Cache & Sync**: Dexie.js (IndexedDB outbox & asset cache) + Service Worker PWA
- **Reports & Export**: `@media print` A4 engine (`react-to-print`), client-side PDF (`@react-pdf/renderer`), and QR codes (`qrcode`)
- **Hosting**: Vercel (Hobby/Pro) + Supabase Free Tier

## Quick Local Start (Offline Sandbox Mode)
```bash
npm install
npm run dev
```
Without `.env.local`, `/login` runs in **Local Offline Sandbox Mode** so you can test the Technician, Pathologist, and Super Admin workflows immediately using IndexedDB.

## Connecting Supabase & Deploying to Vercel
1. Create a free Supabase project and either connect this GitHub repo in **Supabase Dashboard → Integrations → GitHub** (which automatically runs `supabase/migrations/20261209172000_initial_schema.sql`), or run [20261209172000_initial_schema.sql](supabase/migrations/20261209172000_initial_schema.sql) in the Supabase SQL Editor.
2. Create your first Super Admin user in **Supabase Auth -> Users**, then run:
   ```sql
   insert into public.profiles (id, lab_id, role, full_name, email)
   values ('<AUTH_USER_UUID>', null, 'super_admin', 'Platform Admin', 'admin@yourlab.com')
   on conflict (id) do update set role = 'super_admin';
   ```
3. Copy `.env.example` to `.env.local` (and add the same variables in Vercel Project Settings):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only, required for Super Admin creating lab users)
   - `NEXT_PUBLIC_APP_URL` (your deployed Vercel URL, used in QR verification links)
4. Push to GitHub and import into Vercel.

## Verification Commands
```bash
npm run test       # Vitest unit tests (formula engine & offline sync queue)
npm run typecheck  # TypeScript check
npm run lint       # ESLint check
npm run build      # Production Next.js build
```
