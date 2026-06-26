# Deploying TERMINAL to Render

TERMINAL ships as a **single Docker web service**: FastAPI serves both the built
React app and the `/api` routes from one origin (no CORS/proxy config needed).

---

## Prerequisites
- A [GitHub](https://github.com) account
- A [Render](https://render.com) account (free tier is fine — no card required)

---

## Step 1 — Push the code to GitHub

From the project root (`bloomberg-terminal/`):

```bash
git init                      # already done for you if you ran the setup
git add .
git commit -m "TERMINAL: equity research + global markets terminal"

# Create an empty repo on github.com first, then:
git remote add origin https://github.com/<your-username>/terminal.git
git branch -M main
git push -u origin main
```

> ✅ Your Alpaca keys are in `backend/.env`, which is **gitignored** — they will
> NOT be pushed. You set them as secrets on Render instead (Step 3).

## Step 2 — Create the Render service from the blueprint

1. Render Dashboard → **New** → **Blueprint**
2. Connect your GitHub and select the `terminal` repo
3. Render reads `render.yaml` and proposes a web service named **terminal**
4. Click **Apply**

## Step 3 — Set your secret env vars

Render will prompt for the two `sync: false` secrets (or set them under the
service's **Environment** tab):

| Key | Value |
|-----|-------|
| `ALPACA_API_KEY`    | your Alpaca paper key |
| `ALPACA_SECRET_KEY` | your Alpaca paper secret |

`ALPACA_PAPER_URL` is already set by the blueprint. Save → Render builds and deploys.

## Step 4 — Open it

When the build finishes you'll get a URL like `https://terminal-xxxx.onrender.com`.
That single URL serves the whole app. Health check: `…/api/health`.

---

## Redeploying
`autoDeploy` is on — just `git push` and Render rebuilds. Or hit **Manual Deploy**.

---

## Things to know (honest notes)

- **Free tier cold starts.** The free service spins down after ~15 min idle; the
  next visit takes ~50s to wake. Upgrade to a paid instance to keep it warm.
- **Data sourcing.** Quotes, charts, the market-monitor sidebar, comps prices,
  bond ETFs, and crypto now come from **Alpaca's data API** (reliable from cloud
  IPs). Only **fundamentals** (P/E, EV, financials) and the **exotic asset classes**
  (Treasury yields, commodity futures, FX, world indices) still use yfinance,
  which can rate-limit from datacenter IPs — those fall back to seed data so the
  UI never breaks. Alpaca free tier uses the IEX feed; set `ALPACA_DATA_FEED=sip`
  if you have a paid Alpaca data subscription.
- **Key hygiene.** Your Alpaca paper keys were shared in plaintext during setup.
  They're paper-only (no real money), but if you want to be tidy you can rotate
  them in the Alpaca dashboard and update the Render env vars.
- **Docker not required locally.** Render builds the image; you don't need Docker
  installed on your Mac.
