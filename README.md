# Funkaar Events — Live Auditorium Ticket Booking Platform

A full-stack, mobile-first, BookMyShow-style event ticket booking website built for **Funkaar** (the college art & creativity club) for **An Evening with Manhar Seth** at **VKT Hall**.

## Key Features
- **Cinematic Dark + Gold Landing Page**: Live event countdown, real-time "seats filling" progress bar, Early Bird offer banner, About Funkaar, About Manhar Seth, Venue details, and FAQ accordion.
- **BookMyShow-Style Live Seat Map (`/seats`)**:
  - 100% data-driven from [`config/seatMatrix.json`](config/seatMatrix.json) (rows, aisles, blocked seats, tiers, per-section pricing).
  - Real-time seat status synchronization across all viewers via **Supabase Realtime**.
  - Mobile pinch-to-zoom, pan/drag, zoom controls, mini-map overview, and keyboard accessibility.
  - **8-minute atomic seat locking** via PostgreSQL `FOR UPDATE` row locks (`lock_seats` RPC) + partial unique constraint preventing double booking even under simultaneous requests.
- **Secure Razorpay Checkout (`/checkout`)**:
  - Wrapped in a swappable [`PaymentProvider`](src/lib/payment/types.ts) interface (Razorpay today; Cashfree/PayU ready).
  - Server-side price calculation strictly from seat IDs, Razorpay order creation, HMAC SHA256 signature verification, and idempotent **Razorpay Webhook** (`payment.captured`, `order.paid`, `payment.failed`) as source of truth.
- **PDF Tickets with QR Code & Email**:
  - Server-side perforated-edge PDF pass generated via `pdf-lib` + `qrcode` with HMAC-signed QR token.
  - Automatically emailed via **Resend** (or **Nodemailer SMTP** fallback) and downloadable from `/booking/success` and `/bookings`.
- **Admin Dashboard (`/admin`) & Gate QR Scanner (`/admin/scanner`)**:
  - Revenue & ticket analytics, Early Bird vs Regular breakdown, searchable bookings table, CSV export, Razorpay refund + seat release, manual/VIP bookings, seat blocking, event/tier settings editor, and camera QR entry scanner (`VALID`, `ALREADY USED`, `INVALID`).

---

## 1. Local Setup

### Prerequisites
- Node.js 20+
- A free [Supabase](https://supabase.com) project
- A [Razorpay](https://razorpay.com) account (Test Mode)
- A [Resend](https://resend.com) account (or Gmail/SMTP credentials)

### Install Dependencies
```bash
npm install
```

### Configure Environment Variables
Copy `.env.example` to `.env.local` and fill in your keys:
```bash
cp .env.example .env.local
```

---

## 2. Supabase Setup (Database, Auth & Realtime)

1. Create a new project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** in your Supabase Dashboard and run the full contents of:
   - [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql)
3. Verify Realtime is active:
   - The migration automatically adds `public.seats` and `public.events` to the `supabase_realtime` publication.
   - *(Optional)* If you enable `pg_cron` in **Database → Extensions**, uncomment the cron line at the bottom of `001_initial_schema.sql` to release expired locks every minute automatically (expired locks are also released lazily on every read/lock call).
4. Enable Auth providers in **Authentication → Providers**:
   - **Email** (supports Email OTP / Magic Link out of the box).
   - *(Optional)* **Google** OAuth: add your Google Client ID/Secret and set redirect URL to `https://your-domain.com/auth/callback`.
5. Copy `Project URL`, `anon public` key, and `service_role` key into `.env.local`.

### Seed the Event & VKT Hall Seat Matrix
Load `.env.local` in your shell and run:
```bash
# PowerShell (loads .env.local then runs seed)
Get-Content .env.local | ForEach-Object { if ($_ -match '^([^#=]+)=(.*)$') { [Environment]::SetEnvironmentVariable($matches[1], $matches[2]) } }; npm run seed
```
Or on macOS/Linux:
```bash
export $(grep -v '^#' .env.local | xargs) && npm run seed
```

---

## 3. Making a User an Admin

1. Sign in once on `/login` with the organizer's email address so a row is created in `public.profiles`.
2. In Supabase **SQL Editor**, run:
   ```sql
   UPDATE public.profiles
   SET role = 'admin'
   WHERE email = 'organizer@college.edu';
   ```
3. Refresh the app — the **Admin** link will appear in the navbar and `/admin` + `/admin/scanner` will be unlocked.

---

## 4. Razorpay Test Mode & Webhook Setup

1. Log in to [Razorpay Dashboard](https://dashboard.razorpay.com) and switch to **Test Mode**.
2. Go to **Account & Settings → API Keys** and generate a Test Key ID + Secret. Put them in `.env.local`.
3. Configure the Webhook (**Account & Settings → Webhooks → Add New Webhook**):
   - **Webhook URL**: `https://your-vercel-domain.vercel.app/api/webhooks/razorpay` *(for local testing, expose `localhost:3000` with `ngrok http 3000`)*
   - **Secret**: Choose a strong secret and set `RAZORPAY_WEBHOOK_SECRET` in `.env.local` / Vercel.
   - **Active Events**: Check `payment.captured`, `order.paid`, and `payment.failed`.

---

## 5. Replacing the Placeholder VKT Hall Seat Matrix

All rows, aisles, blocked seats, and pricing tiers are driven by [`config/seatMatrix.json`](config/seatMatrix.json):
- Use numbers (`1, 2, 3...`) for seats and `null` for aisles/gaps.
- Add seat labels (e.g. `"A1"`, `"L12"`) to `"blockedSeats"` to mark sound-console/unavailable seats.
- Add `"rowPriceOverrides": { "A": { "regularPrice": 900 } }` if you want row-specific pricing.
- Update default event metadata (event name, date/time, bio) in [`config/eventConfig.ts`](config/eventConfig.ts) or directly inside `/admin` → **Event Settings**.
- After editing `config/seatMatrix.json`, run `npm run seed` or click **Sync seatMatrix.json** inside `/admin` → **Seat Map & Offline**.

---

## 6. Running & Testing Locally

```bash
npm run dev       # Start local dev server at http://localhost:3000
npm test          # Run Vitest unit tests (pricing, seat locking, Razorpay verification)
npm run build     # Production build check
```

---

## 7. Deploying to Vercel

1. Push this repository to GitHub/GitLab/Bitbucket.
2. Import the project in [Vercel](https://vercel.com/new).
3. Add all environment variables from `.env.example` under **Project Settings → Environment Variables**.
4. Deploy! Update your Supabase Auth **Site URL** & **Redirect URLs** (`https://your-app.vercel.app/auth/callback`) and your Razorpay **Webhook URL** (`https://your-app.vercel.app/api/webhooks/razorpay`).
