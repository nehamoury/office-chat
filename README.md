# WhatsApp Clone (Next.js + Supabase, Vercel-Ready)

A working real-time 1-on-1 chat app supporting **text messages** and **image sharing**, built with Next.js (App Router) and Supabase (Auth, Postgres, Realtime, Storage) so it deploys cleanly to Vercel.

## 1. Supabase Setup (Free Tier)

1. Go to [supabase.com](https://supabase.com) and create a new project.
2. Open **SQL Editor** in your Supabase dashboard, paste the contents of `supabase/schema.sql`, and click **Run**.
3. *(Recommended for quick testing)* Go to **Authentication -> Providers -> Email** and turn **OFF** "Confirm email" so newly created accounts log in immediately.
4. Go to **Project Settings -> API** and copy:
   - **Project URL** (`NEXT_PUBLIC_SUPABASE_URL`)
   - **anon / public key** (`NEXT_PUBLIC_SUPABASE_ANON_KEY`)

## 2. Run Locally

1. Copy `.env.local.example` to `.env.local` and paste your Supabase URL and anon key.
2. Install dependencies and start the dev server:
   ```bash
   npm install
   npm run dev
   ```
3. Open `http://localhost:3000` in two browser windows (one normal, one incognito), create two accounts, and send real-time text & image messages!

## 3. Deploy to Vercel

1. Push this project to GitHub (or run `npx vercel` from the project folder).
2. In your Vercel project settings, add the two Environment Variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
3. Deploy!
