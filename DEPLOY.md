# Deploy Zenio Home (zeniohome.com) — GitHub → Cloudflare Pages

The site is finished and QA-checked locally. This guide deploys it from your signed-in
Safari session on your Mac. Estimated time: 10 minutes.

## Local QA status (checked 2026-12-31)

- JS syntax valid, catalogue JSON valid
- 391 products: Lighting 208 · Furniture 101 · Art 82
- 373 live feed products with images · 18 labelled sample rows
- 0 missing prices, 0 duplicate IDs
- Local server responding (index HTTP 200)

## Step 1 — Push to GitHub (in Safari)

1. Download `zeniohome.zip` from this task and unzip it on your Mac.
2. Open https://github.com/new — create a repository named `zeniohome`, Public, **do not** add a README/.gitignore (files already included).
3. On the repo page: **Add file → Upload files**, select all unzipped contents, commit.
   - Tip: on Mac, select the folder contents in Finder (⌘A inside the unzipped `zeniohome` folder), drag onto the GitHub upload area.
4. Confirm `index.html` is at the repo root, alongside `assets/`, `data/`, `feeds/`, `_headers`, `wrangler.toml`, `.github/workflows/feed-sync.yml`.

Alternative (Terminal, if you prefer):
```bash
cd ~/Downloads/zeniohome   # adjust to your unzip location
git init && git add . && git commit -m "Zenio Home v1 — zeniohome.com"
git branch -M main
git remote add origin https://github.com/YOURNAME/zeniohome.git
git push -u origin main
```

## Step 2 — Connect Cloudflare Pages (in Safari)

1. Open https://dash.cloudflare.com → **Workers & Pages → Create → Pages → Connect to Git**.
2. Authorise GitHub, select the `zeniohome` repo.
3. Build settings: **Framework preset: None**, **Build command: (leave empty)**, **Build output directory: `/`** (root — `wrangler.toml` already sets `.`).
4. Deploy. Your site goes live at `https://zeniohome.pages.dev`.

## Step 3 — Custom domain zeniohome.com

1. In Cloudflare dashboard, add the site `zeniohome.com` if not already there (or point its DNS to Cloudflare).
2. Pages project `zeniohome` → **Custom domains → Set up a custom domain** → `zeniohome.com` → Activate.
3. Also add `www.zeniohome.com` as a custom domain.
4. Wait for certificates (usually a few minutes). Visit https://zeniohome.com.

## Step 4 — Automatic feeds keep running (no action needed)

`.github/workflows/feed-sync.yml` runs every 6 hours on GitHub Actions:
syncs Artemest + 1stDibs public listings, commits the updated `data/catalogue.json`,
and Cloudflare Pages auto-redeploys. First Actions run may take a few minutes;
Artemest rows appear automatically once its rate-limit clears for the runner IP.

## Updating the site later

Edit locally → commit/push to GitHub → Cloudflare redeploys automatically.
Run locally anytime with `./start.sh` (http://127.0.0.1:5173/).
