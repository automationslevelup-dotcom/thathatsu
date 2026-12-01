# Tathastu Jyotishalaya — Prescription Pad

Standalone Next.js prescription-pad application adapted from the supplied starter project. Unrelated public website pages and modules have been removed.

## Local setup
1. Install Node.js 20+.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local`.
4. Set `MONGODB_URI`, `MONGODB_DB`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and `ADMIN_SECRET`.
5. Run `npm run dev` and open `http://localhost:3000`.

## Vercel deployment
Import this folder as a new Vercel project. Add the same environment variables in **Project → Settings → Environment Variables**, then redeploy.

Use MongoDB Atlas for persistent records. Vercel's serverless filesystem is not persistent, so do not rely on the local JSON fallback in production.

## Access
- `/prescription-pad` — protected prescription workspace
- `/prescription-pad/admin` — protected prescription settings/admin
- `/rx-login` — login page

Both pages and all prescription record API operations require the secure HttpOnly admin session cookie.

## Database
Default database name: `tathastu_prescriptions`. Existing collections are retained from the module: prescription consultations and configurable pad content. Configure a separate MongoDB database for this client; do not reuse another client’s database.
