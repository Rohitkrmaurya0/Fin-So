# Chamundai Building — Society Manager (Supabase + Google Login)

Zero-build, mobile-first Society Management Web App built with **HTML + Tailwind CSS + Vanilla JS + Supabase**.

## Quick Setup (5 Minutes — No Terminal Needed)

### Step 1: Supabase Database Setup
1. Create a free project on [supabase.com](https://supabase.com).
2. Open **SQL Editor -> New Query**.
3. Paste the full contents of `supabase/schema.sql` and click **Run**.
4. Add yourself as the first Admin by running this 1-line SQL (replace with your Gmail):
   ```sql
   insert into public.allowed_users (email, full_name, role)
   values ('yourgmail@gmail.com', 'Your Name', 'admin');
   ```

### Step 2: Enable Google Login in Supabase
1. In **Google Cloud Console** -> APIs & Services -> Credentials -> Create **OAuth Client ID** (Web application).
2. Add Authorized Redirect URI:
   `https://<YOUR_PROJECT_ID>.supabase.co/auth/v1/callback`
3. Copy **Client ID** & **Client Secret** into **Supabase -> Authentication -> Providers -> Google** and enable it.
4. In **Supabase -> Authentication -> URL Configuration**, set **Site URL** to your Vercel URL (e.g. `https://chamundai-society.vercel.app`) and add it to **Redirect URLs**.

### Step 3: Add Keys & Deploy via GitHub + Vercel
1. Open `js/config.js` and paste your `SUPABASE_URL` and `SUPABASE_ANON_KEY`.
2. Upload this folder to a new GitHub repository.
3. Import that repo on [vercel.com](https://vercel.com) -> **Deploy** (Framework Preset: `Other`, Build Command: empty, Output Directory: `.`).
