# Zenio Home — zeniohome.com

Local-first ecommerce storefront for Lighting, Furniture and Art under the Zenio Home brand.
Plain static site (HTML/CSS/vanilla JS). No Manus-managed services, no build step, no upload.

## Automatic product feeds (no partnership / no API key)

`feeds/sync_feeds.py` automatically pulls the public Lighting / Furniture / Art listings from
**Artemest** and **1stDibs**, extracts their published structured product data (titles, makers,
prices, images, lead times), maps it into the Zenio Home catalogue, and rewrites
`data/catalogue.json`. The storefront picks up new products on refresh — no manual import.

```bash
python3 feeds/sync_feeds.py                    # sync both sources now
python3 feeds/sync_feeds.py --watch 21600      # keep syncing locally every 6 hours
bash feeds/install_schedule.sh                 # install cron: every 6 hours (host machine)
```

Politeness/resilience built in: one request at a time with delays, long backoff on Artemest
rate-limits (HTTP 429), and last-good rows are kept if a source is unreachable — a failed run
never empties the catalogue. Departments are restricted to Lighting / Furniture / Art.

## Run locally

```bash
cd zeniohome
python3 -m http.server 5173 --bind 127.0.0.1
# open http://127.0.0.1:5173/
```

Or double-click / run `./start.sh`.

## Structure

- `index.html` — storefront (home, shop, product, cart, order request, confirmation, contact)
- `assets/css/styles.css` — Zenio Home styling
- `assets/js/app.js` — catalogue rendering, search/filters/sort, cart (localStorage), order requests (localStorage)
- `data/catalogue.json` — **sample catalogue** (18 clearly-labelled SAMPLE products)

## Sourcing model (no trade partnership yet)

Every product in `data/catalogue.json` carries hidden sourcing fields that are never shown to customers:

- `source_type`: `feed-artemest` | `feed-1stdibs` | `direct-producer`
- `source_ref`: source SKU or direct producer SKU
- `fulfilment_mode`: `resale` | `affiliate` | `enquiry`

When Artemest / 1stDibs licensed feeds or direct producer terms are in place, replace the sample
records with real imports using the same schema. See the solution document
`DSH-Ecommerce-Solution-Artemest-1stDibs.md` for the full architecture, sync and rights model.

Checkout currently creates an order *request* (no payment taken): the team confirms availability,
landed price and shipping, then sends a secure payment link. This matches made-to-order and
one-of-one vintage fulfilment.

## Brand

Domain: zeniohome.com · Name: Zenio Home
Departments: Lighting · Furniture · Art only


