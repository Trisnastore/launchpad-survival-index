# Launchpad Survival Index

**How long do Solana launches actually live?**

A live cohort study of Solana's long tail: what share of token launches still
have real liquidity after 7 and 30 days, broken down by launchpad / DEX —
with an auto-written, shareable stat card for writers and researchers.

Built for the **CoinGecko API × Superteam “Long Tail” hackathon**,
*Analytics, Data & Media* track (1–15 Dec 2026).

> Data by [CoinGecko API](https://www.coingecko.com/en/api)

## The insight

Everyone quotes launch counts. Almost nobody quotes launch *survival*.
This dashboard samples Solana DEX pools, buckets them into age cohorts, and
answers three questions a trader, writer or launchpad team actually asks:

1. **What % of launches are still economically alive after 7 / 30 days?**
   (“Alive” = reserve ≥ $1,000 **and** 24h volume ≥ $100 — below that you
   cannot exit size without destroying the price.)
2. **Does where you launch change how long you live?** Survival by
   launchpad/DEX, with cohort sizes always shown.
3. **Who are the survivors, and who is in the graveyard?** Named pools, not
   just aggregates — plus a one-click copyable stat for a post or newsletter.

## Run it (30 seconds)

No build step, no dependencies. Any static server works:

```bash
cd coingecko-longtail
python3 -m http.server 8000
# open http://localhost:8000
```

It opens in **demo mode** with a clearly-labelled synthetic dataset shaped
like real Solana launch distributions, so the full story is visible without
a key. To go live:

1. Click **API key** (top right).
2. Paste a CoinGecko API key and pick the plan
   (Analyst/Pro → `pro-api.coingecko.com`, Demo → `api.coingecko.com`).
3. **Save & go live.** The key is stored only in your browser's
   `localStorage` and sent only to CoinGecko. It is never committed,
   logged, or sent anywhere else.

For deployment, host the folder on any static host (GitHub Pages, Netlify,
Vercel, Cloudflare Pages). See `.env.example` for the configuration surface;
because this is a static site, the key is entered in the UI at runtime
rather than baked in at build time — by design, so no key ever ships in
the repo or the bundle.

## How CoinGecko API is used

CoinGecko onchain data is the product — every number on the page derives
from these calls at request time (live mode):

| Endpoint | What it feeds |
|---|---|
| `GET /onchain/pools/megafilter?networks=solana&sort=pool_created_at_desc&pool_created_hour_min=…&pool_created_hour_max=…` (Analyst, 6 age windows × 3 pages, `include=dex`) | Age cohorts <1d, 1–3d, 3–7d, 7–14d, 14–30d, 30–60d — ordered by creation time only |
| `GET /onchain/networks/solana/new_pools` + `trending_pools` + `pools?sort=h24_volume_usd_desc` (Demo plan fallback only) | Best-effort sample when megafilter is unavailable |

Sampling design matters: an earlier version mixed trending/top-volume pools
into the sample and old-cohort survival read 100% — pure survivorship bias.
Live (Analyst) mode therefore samples **creation-time windows with no
reserve, volume, or trending filter**, so dead pools are in the sample in
proportion. Verified live 11 Dec 2026: 360 pools sampled, ≥7d survival
4.4% (8/180), ≥30d survival 5.0% (3/60).

Pools are deduplicated by address, then analysed client-side: age cohorts,
alive/dead classification, survival curve, per-DEX table, medians,
survivor/graveyard lists, and the auto-written insight. Partial failures
degrade gracefully (`Promise.allSettled`); a total failure falls back to
labelled demo data with the error shown — never silent fake numbers.

Attribution (“Data by CoinGecko API”) is shown in the header area,
methodology section, footer, and inside the copyable stat card.

## How Solana is used

Everything is Solana-scoped: network id `solana`, Solana DEX pools
(Pump.fun/PumpSwap, Raydium, Meteora, Orca, LaunchLab, … as returned by
the API), pool creation times and reserves from Solana onchain markets.
The subject of the study is Solana launchpad economics itself — which
launch venues produce tokens that survive, and which produce a graveyard.

## Methodology & honesty notes

- **Alive** = reserve ≥ $1,000 and 24h volume ≥ $100 at sample time.
- **Cohorts** are cross-sectional: pools sampled today, bucketed by age.
  The ≥7d / ≥30d figures only count pools old enough to have died.
- **It is a sample, not a census.** Sample size `n` is printed on every
  chart bucket and table cell.
- **Demo data is synthetic** (seeded, deterministic) and labelled
  `DEMO DATA` in the UI, the KPI notes, and the footer timestamp. No demo
  figure is presented as live.
- No API keys in the repo. `.env.example` contains placeholders only.

## Project structure

```
index.html     page structure
styles.css     dark, responsive UI (no framework)
app.js         CoinGecko fetch + cohort analysis + SVG chart rendering
demo-data.js   seeded synthetic dataset for keyless evaluation
.env.example   configuration placeholders (no real keys)
LICENSE        MIT
```

## Screenshots

Live mode, 11 Dec 2026 (359 Solana pools sampled):

![Hero — 95% of Solana launches are economically dead within a week](screenshots/01-hero-live.png)

![Survival curve by pool age](screenshots/02-survival-curve.png)

![Survival by launchpad / DEX](screenshots/03-dex-table.png)

![Full page](screenshots/04-full-page.png)

## License

MIT — see `LICENSE`.
