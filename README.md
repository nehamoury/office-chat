# WhatsApp Clone (Next.js + Supabase, Vercel-Ready)

A working real-time 1-on-1 and group chat app supporting **text**, **images, video, audio, documents and archives** (plus voice notes, replies, reactions, pins and forwarding), built with Next.js (App Router) and Supabase (Auth, Postgres, Realtime, Storage) so it deploys cleanly to Vercel.

### Supported attachments

- **Images:** PNG, JPG, WEBP, GIF, BMP, AVIF, HEIC, TIFF (browsers display the first four inline; others are downloadable)
- **Video:** MP4, WEBM, MOV, M4V, MKV, AVI, 3GP, OGV (inline player)
- **Audio:** MP3, WAV, OGG, M4A, AAC, FLAC, OPUS, AIFF (inline player), plus recorded voice notes
- **Documents:** PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, TXT, CSV, RTF, ODT/ODS/ODP, MD, JSON, XML, YAML, EPUB
- **Archives:** ZIP, RAR, 7Z, TAR, GZ, BZ2, XZ
- **Max size:** 50 MB per file (change `MAX_FILE_BYTES` in `src/lib/attachments.ts` and `file_size_limit` in `supabase/schema.sql` together)

Files can also be **dragged and dropped** into the composer. HTML and SVG uploads are blocked on purpose because a public storage bucket could serve them as executable documents.

## 1. Supabase Setup (Free Tier)

1. Go to [supabase.com](https://supabase.com) and create a new project.
2. Open **SQL Editor** in your Supabase dashboard, paste the contents of `supabase/schema.sql`, and click **Run**. **Re-run this file after every update** — it is idempotent and also upgrades the storage policies (per-user folders, 50 MB cap, extension allow-list) on an existing project.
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
4. After deploying an existing project, re-run `supabase/schema.sql` once in the Supabase SQL Editor so the new storage RLS policies are applied.

> **Storage security:** uploads are restricted via RLS to the signed-in user's own `<user-id>/` folder and to the extension allow-list above. The bucket is public so chat partners can load shared files directly from their URLs; never put a secret key in `NEXT_PUBLIC_*` variables.
