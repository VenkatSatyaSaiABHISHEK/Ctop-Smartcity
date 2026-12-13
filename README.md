# C-TOP — Centralized IoT Management & Monitoring Platform

Enterprise IoT infrastructure platform built for **KIET Smart City Lab** with **Next.js 16 (App Router)**, **TypeScript**, **Tailwind CSS**, **Recharts**, and **Supabase (PostgreSQL + Auth + RLS + Storage)**.

---

## 1. Supabase Setup (Step-by-Step)

1. **Create a Supabase Project** at [supabase.com](https://supabase.com).
2. **Copy API Credentials** from **Project Settings → API**:
   - `NEXT_PUBLIC_SUPABASE_URL` & `SUPABASE_URL` → Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` → `anon` public key
   - `SUPABASE_SERVICE_ROLE_KEY` → `service_role` secret key (server-only)
3. **Generate your AES-256-GCM Master Key** (64 hex characters):
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
4. **Create `.env.local`** by copying [.env.example](file:///e:/project/CTOP/.env.example) and pasting the keys above.
   > Once `.env.local` has `NEXT_PUBLIC_SUPABASE_URL`, Development Demo Mode is automatically disabled and C-TOP runs 100% on your real Supabase database.
5. **Run the Database Migrations** in **Supabase Dashboard → SQL Editor** (in order):
   - `supabase/migrations/20261213000001_initial_schema.sql`
   - `supabase/migrations/20261213000002_wifi_network.sql`
   - `supabase/migrations/20261213000003_firmware_storage.sql`

---

## 2. Create the First Super Admin (No Public Signup)

1. Add these to `.env.local`:
   ```env
   BOOTSTRAP_SUPER_ADMIN_EMAIL=admin@kiet.edu
   BOOTSTRAP_SUPER_ADMIN_PASSWORD=YourStrongPassword123!
   BOOTSTRAP_SUPER_ADMIN_NAME=KIET Lab Super Admin
   ```
2. Run the one-time server bootstrap script:
   ```bash
   npm run bootstrap:admin
   ```
3. Sign in at `/login` with that Super Admin email & password. From `/dashboard/admin/users`, the Super Admin can then create **Admin**, **Developer**, and **Viewer** accounts.

---

## 3. Admin Onboarding Workflow

1. **Create Categories** (`/dashboard/admin/categories`) — e.g., *Water Monitoring*, *Air Quality*, *Solar Monitoring*.
2. **Download Category Excel/CSV Template** (`/dashboard/admin/nodes`) — select a category and click **Download Template (.csv)**, fill in `node_code`, `node_name`, `location`, `channel_id`, `read_api_key`, `write_api_key`, `wifi_ssid`, `wifi_password`, and interval.
3. **Upload & Auto-Analyze** — C-TOP tests the ThingSpeak connection, encrypts all keys with AES-256-GCM, and detects field schema changes (e.g., 4 fields vs. 5 fields).
4. **Upload Device Firmware** (`/dashboard/nodes/[nodeId]/code`) — upload `.zip`, `.ino`, `.cpp`, or `.py` code packages for developers to download.

---

## 4. Run App & 24/7 Background Worker

```bash
npm run dev
# In a separate persistent process (VPS, Railway, systemd, etc.):
npm run worker
```
