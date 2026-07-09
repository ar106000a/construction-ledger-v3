# Yard Ledger — Construction Material Batch & Costing Tracker

A single-deployment SPA (Vite + React) with its API layer living in `/api`
as Vercel serverless functions, backed by Neon Serverless Postgres. There
is no separate backend service — the whole app builds and deploys as one
project.

## What it does (v3)

- **Product catalog** — define products once (e.g. "Cement", "Sariya").
  Products can be renamed but never deleted, so existing stock/sales
  history is never orphaned.
- **Log deliveries** as inventory batches against a product — total cost
  of the whole delivery + quantity bought. Each batch gets a sequential,
  human-friendly `Batch #N` label. There's no per-unit cost or fixed
  selling price set at intake; average unit cost is derived for display.
- **Record sales by product, not by batch.** Enter a quantity and the
  total amount received; the system decides which batch(es) it comes
  from:
  - **Default — FIFO:** oldest active batch first, spilling into the
    next-oldest automatically if it runs out mid-sale.
  - **Override — from a batch card:** force the sale out of one specific
    batch. If that batch doesn't have enough, the sale is **rejected
    outright** (no spillover) with a clear error telling you how much is
    actually left.
  - **Bulk entry:** the Record Sale tab lets you sell several products in
    one form (one row each), always FIFO. Rows submit sequentially and
    independently — if one row fails (e.g. insufficient stock), the
    others that already succeeded are not rolled back.
- **Margins tab** — unchanged in spirit: once a batch's remaining
  quantity hits zero, it shows total cost, revenue actually attributed to
  that batch, and net profit. This still works correctly even though
  sales are entered by product, because every sale's revenue/cost is
  split across whichever batch(es) it actually drew from behind the
  scenes.
- **Sales Log** — full sales history, filterable by a single date,
  product, and (once a product is picked) batch. Paginated, own CSV
  export.
- **Hisab Kitab Khaata** — a running ledger per product: every purchase
  and sale in date order, with a running "held in stock" balance that
  tracks **cost basis**, not sale price. Buy 40 bags for 40,000 → held
  40,000. Sell 20 of them (half the quantity) for 30,000 → the row shows
  amount 30,000, but held drops to 20,000 (half the cost basis) — revenue
  and cost depletion are tracked independently on purpose.
- Single shared admin password — no user accounts, no roles.

## Project structure

```
/api
  login.js       # POST — checks ADMIN_PASSWORD
  products.js    # GET/POST/PATCH — product catalog (no DELETE, by design)
  stock.js       # GET  — list batches / POST — log a new delivery against a product
  sales.js       # GET  — per-batch margin analytics
                 # POST — record a product-level sale (FIFO or batch override,
                 #        builds sale_batch_allocations, transactional + row-locked)
  sales-log.js   # GET  — filtered, paginated sales history (date/product/batch)
  ledger.js      # GET  — Hisab Kitab Khaata for one product
/src
  /components
    LoginScreen.jsx     ProductsPanel.jsx     NewBatchForm.jsx
    BatchCard.jsx       SaleModal.jsx         MultiSaleForm.jsx
    SalesLogTable.jsx   AnalyticsTable.jsx    LedgerTable.jsx
  App.jsx
  main.jsx
  index.css      # design system (tokens + component styles)
schema.sql       # run this once against your Neon database
vercel.json
.env.example
```

## How a sale actually resolves to batches

This is the part worth understanding before you use it:

1. **Bulk / product-level sale, no override** (`Record Sale` tab): the
   backend locks all active batches for that product, oldest `created_at`
   first, and greedily consumes them until the requested quantity is
   filled. The entered total amount is split across whichever batches got
   touched, proportional to quantity — the last batch touched absorbs any
   rounding remainder so the split always sums exactly.
2. **Override sale** (`Log a Sale` on a specific batch card): the entire
   sale must come from that one batch. If `quantity_remaining` on that
   batch is less than the requested quantity, the API rejects the sale
   with a `400` and a message naming the batch and how much is left — it
   does **not** spill into another batch.
3. Either way, a `sale_batch_allocations` row is written per batch
   touched, recording exactly how much quantity/cost/revenue came from
   that batch. This is what lets the Margins tab keep showing accurate
   per-batch profit even though nobody picked a batch when selling.

## 1. Set up the database

1. Copy the connection string from your Neon project (use the **pooled**
   connection string — it ends in `-pooler` before `.neon.tech`).
2. Run the schema once:
   ```bash
   psql "$DATABASE_URL" -f schema.sql
   ```
   or paste `schema.sql` into the Neon SQL Editor in your dashboard.

   If you have an existing v1/v2 database from an earlier version of this
   project, see the migration notes at the bottom of `schema.sql` — the
   short version is: this schema introduces a product catalog and moves
   sales from batch-level to product-level, so there's no clean in-place
   `ALTER TABLE` path. Drop and recreate if you don't have real data yet.

## 2. Configure environment variables

```bash
cp .env.example .env
```

Fill in:
- `DATABASE_URL` — your Neon pooled connection string
- `ADMIN_PASSWORD` — whatever password you want to gate the app with

## 3. Install dependencies

```bash
npm install
```

## 4. Run locally

The API routes are Vercel functions, so use the Vercel CLI to run the SPA
and the API together on one port (this matches production exactly):

```bash
npm install -g vercel   # one-time
vercel dev
```

Alternatively, `npm run dev` starts only the Vite frontend — useful for
pure UI work, but `/api/*` calls will 404 until you run through `vercel dev`
or deploy.

## 5. Deploy

Push this repo to GitHub, then import it in Vercel (or run `vercel` from
this folder). In the Vercel project settings, add `DATABASE_URL` and
`ADMIN_PASSWORD` as environment variables — the same names as `.env`.
Netlify works too, with the equivalent Netlify Functions mapping for `/api`.

No further configuration is needed — one push, one deployment, one
running app.
