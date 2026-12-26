# TERRA COLONY — Vercel Deployment Guide

## 1. Architecture Summary

TERRA COLONY is a **100% client-side Vite + React + TypeScript + Phaser 4 SPA**. No backend server, database, or secret API keys are required for full gameplay, audio, or multi-slot local IndexedDB persistence.

## 2. Vercel Configuration

`vercel.json` is pre-configured in the repository root:
- **Framework Preset**: `Vite`
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Install Command**: `npm install`
- **SPA Rewrite**: All non-asset paths rewrite cleanly to `/index.html`.
- **Caching**:
  - `/assets/*` (content-hashed JS/CSS): `public, max-age=31536000, immutable`
  - `/index.html`: `no-cache`

## 3. Environment Variables

- **Required**: None.
- **Optional (Future Cloud Save Adapter)**: If you later connect Supabase for cross-device cloud saves, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` inside Vercel Project Settings → Environment Variables (never expose a service-role secret key to client code).

## 4. Deploying to Vercel

### Option A — GitHub Integration (Recommended)
1. Push local `main` to your GitHub remote once network access permits:
   ```bash
   git push origin main
   ```
2. In the Vercel Dashboard, click **Add New → Project** and import `TERRA-COLONY`.
3. Confirm Framework = **Vite**, Build Command = `npm run build`, Output Directory = `dist`.
4. Click **Deploy**.

### Option B — Vercel CLI
```bash
npm run build
npx vercel --prod
```

## 5. Post-Deploy Verification Checklist
- Open root URL and confirm Main Menu appears with zero console errors.
- Confirm `/assets/phaser-*.js`, `/assets/vendor-ui-*.js`, and `/asset-manifest.json` load with HTTP 200.
- Click **New Game → Campaign → Found the Colony**.
- Press `M` → **Save**, refresh browser, and confirm **Continue** appears on the Main Menu.
- Check narrow viewport (`735×610`) for zero horizontal overflow.
