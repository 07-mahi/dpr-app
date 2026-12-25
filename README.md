# Daily Progress Report App (multi-user)
 
A web app for construction site daily progress reports. Real accounts, each user's
projects/reports are private to them, generates Excel + PDF, installable on Android
as a home-screen app (PWA).
 
**This pass focuses entirely on DPR (daily reports).** Weekly Progress Report (WPR)
has been removed from this build at your request — come back to it as a later addition.
 
## Requirements
 
- Node.js 18+
- A PostgreSQL database (local install, or a free-tier hosted one — see below)
- Internet access the first time you run `npm install` (Puppeteer downloads Chromium)
 
## Setup
 
```bash
cd dpr-app
npm install
npx puppeteer browsers install chrome
cp .env.example .env
```
 
Now edit `.env`:
 
1. **`DATABASE_URL`** — your Postgres connection string.
   - **Local Postgres**: install Postgres, create a database (`createdb dpr_app`), then
     use `postgresql://postgres:yourpassword@localhost:5432/dpr_app`.
   - **Hosted (easier, and actually free)**: create a free Postgres on
     [Neon](https://neon.tech) — no credit card, no time limit. Sign up, create a
     project, click **Connect**, and copy the connection string it gives you
     (keep the `?sslmode=require...` part intact). Neon requires SSL, so set `PGSSL=true`.
2. **`JWT_SECRET`** — generate one with:
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
   Paste the output in as `JWT_SECRET`.
3. **`GOOGLE_CLIENT_ID`** — optional. Leave blank to skip Google sign-in —
   email/password signup still works fully without it.
 
Then create the database tables:
 
```bash
npm run migrate
```
 
You should see `Done. Tables ready: users, projects, reports, wpr_reports, photos.`
 
Finally:
 
```bash
npm start
```
 
Open **http://localhost:3000**. Sign up with an email + password and you're in.
 
## How it works
 
1. **New** (top of the sidebar) — lists every one of your projects. Click one to
   jump straight into today's report for it, no questions asked (company/PMC/site
   come from the project itself). Click **New project** to create one and start
   its first report immediately.
2. **Projects** — the same projects, but for browsing: search, sort, and drill into
   a project to see its full report history and reopen any past report for editing.
3. Each section (A–K) opens as a fill-in-the-table view. **Skip section** or **Save &
   continue** moves you to the next one automatically. Yesterday's contractor names,
   material names, machine names, and in-progress activities are pre-filled — you only
   edit the numbers.
4. The **progress pill** (top right) is open by default while filling out a report —
   click any section there to jump to it directly.
5. **Generate report** (sidebar) produces the Excel + PDF at any point.
6. **Recents** (sidebar) shows your last 4 reports across all projects, for quick reopening.
 
## What changed from the single-team version
 
- **Real accounts** — email/password (bcrypt-hashed) or Google sign-in.
- **Private by default** — every project belongs to exactly one user; the API checks
  ownership on every request.
- **Real IDs, not site-name text** — projects are matched by database ID, so two
  different users can both have a project called "Sierra" without their data mixing.
- **No header chat questions** — company/PMC/site name come straight from the
  Project you pick or create.
- **Rate limiting** on login/signup (10 attempts per 15 minutes per IP+email).
 
## Installing as an Android app (PWA)
 
Once deployed somewhere with a real HTTPS URL (not just `localhost`):
 
1. Open that URL in Chrome on an Android phone.
2. Tap the **⋮** menu → **Add to Home screen**.
3. It installs with its own icon and opens full-screen, like a native app.
 
Only the app shell is cached for fast loading; report data still needs a live connection.
 
## Known limitations / what's next
 
- **Uploaded photos aren't access-controlled** by URL — worth fixing with signed URLs
  on cloud storage (S3/R2) in a later phase.
- **In-progress sessions are in-memory** — restarting the server loses any
  not-yet-generated report (saved/generated reports are safe in Postgres).
- **No team/shared-project support yet** — every project is private to one user.
- **WPR removed in this pass** — add back as a later phase if needed.
 