#!/usr/bin/env python3
"""
Zenio Home — automatic local product feed sync (no partnership / no API key required).

Pulls PUBLIC category listing pages from Artemest and 1stDibs, extracts the structured
product data those pages already publish (Schema.org JSON-LD on 1stDibs; maker/title/
price/lead-time cards on Artemest), maps everything into Zenio Home's canonical
catalogue schema, and writes data/catalogue.json. The storefront then refreshes itself.

Design notes
------------
- Polite by default: browser-like UA, one request at a time, delay between requests,
  exponential backoff on HTTP 429/5xx, and a hard cap on pages/products per run.
- Resilient: if a source is unreachable or rate-limited, the last good catalogue for
  that source is kept (never wiped). A run only replaces products it successfully fetched.
- Local only: everything runs on this machine. Scheduled via cron (see README) or --watch.
- Departments are restricted to Lighting / Furniture / Art, per the Zenio Home brief.

Usage
-----
  python3 feeds/sync_feeds.py                 # one sync run, both sources
  python3 feeds/sync_feeds.py --source 1stdibs
  python3 feeds/sync_feeds.py --watch 3600    # repeat every N seconds (local daemon)
  python3 feeds/sync_feeds.py --limit 60      # max products per source per run

Output: data/catalogue.json  (products flagged source_type=feed-artemest / feed-1stdibs,
sample=false for live-fetched rows). The hand-written sample rows are replaced on first
successful sync; keep a copy if you want them back.
"""
import argparse
import hashlib
import html as html_mod
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CATALOGUE = os.path.join(ROOT, "data", "catalogue.json")
STATE_FILE = os.path.join(ROOT, "feeds", "sync_state.json")

UA = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
      "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36")
HEADERS = {"User-Agent": UA, "Accept-Language": "en-US,en;q=0.9",
           "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"}

REQUEST_DELAY = 2.0      # seconds between requests (politeness)
MAX_RETRIES = 3

# ---------------------------------------------------------------- fetch helper
def fetch(url, timeout=30):
    """GET with retry + backoff. Returns (body_text, final_url) or (None, None)."""
    for attempt in range(MAX_RETRIES):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                body = r.read().decode("utf-8", "ignore")
                return body, r.url
        except urllib.error.HTTPError as e:
            # Artemest rate-limits aggressively (HTTP 429): back off much longer there.
            base = 20.0 if "artemest.com" in url else REQUEST_DELAY
            wait = base * (2 ** attempt)
            print(f"  ! HTTP {e.code} for {url} (attempt {attempt+1}/{MAX_RETRIES}), backing off {wait:.0f}s")
            if e.code == 429 and attempt == MAX_RETRIES - 1:
                return None, None
            time.sleep(wait)
        except Exception as e:  # DNS, timeout, reset...
            wait = REQUEST_DELAY * (2 ** attempt)
            print(f"  ! {type(e).__name__}: {e} for {url} (attempt {attempt+1}/{MAX_RETRIES}), backing off {wait:.0f}s")
            time.sleep(wait)
    return None, None

def polite_sleep():
    time.sleep(REQUEST_DELAY)

# ---------------------------------------------------------------- 1stDibs parser
# 1stDibs category pages embed Schema.org JSON-LD with Product offers:
# name, url (.../id-f_XXXX/), price, priceCurrency, image, brand, category,
# productionDate, itemCondition. That is our feed.
FIRSTDIBS_CATEGORIES = [
    # (department, subcategory_hint, url_template)
    ("Lighting", "Lighting",      "https://www.1stdibs.com/furniture/lighting/?page={n}"),
    ("Lighting", "Chandeliers",   "https://www.1stdibs.com/furniture/lighting/chandeliers-pendant-lights/?page={n}"),
    ("Lighting", "Table Lamps",   "https://www.1stdibs.com/furniture/lighting/table-lamps/?page={n}"),
    ("Lighting", "Floor Lamps",   "https://www.1stdibs.com/furniture/lighting/floor-lamps/?page={n}"),
    ("Lighting", "Wall Lights",   "https://www.1stdibs.com/furniture/lighting/sconces-wall-lights/?page={n}"),
    ("Furniture", "Seating",      "https://www.1stdibs.com/furniture/seating/?page={n}"),
    ("Furniture", "Tables",       "https://www.1stdibs.com/furniture/tables/?page={n}"),
    ("Furniture", "Storage",      "https://www.1stdibs.com/furniture/storage/?page={n}"),
    ("Art", "Paintings",          "https://www.1stdibs.com/art/paintings/?page={n}"),
    ("Art", "Sculpture",          "https://www.1stdibs.com/art/sculpture/?page={n}"),
    ("Art", "Prints & Posters",   "https://www.1stdibs.com/art/prints-and-works-on-paper/?page={n}"),
    ("Art", "Photography",        "https://www.1stdibs.com/art/photography/?page={n}"),
]

def parse_1stdibs_page(body):
    """Extract Product dicts from JSON-LD blocks in a 1stDibs category page."""
    products = []
    blocks = re.findall(r'<script[^>]*type="application/ld\+json"[^>]*>(.*?)</script>', body, re.S)
    for block in blocks:
        try:
            data = json.loads(block)
        except Exception:
            continue
        items = []
        def collect(node):
            if isinstance(node, dict):
                if node.get("@type") == "Product":
                    items.append(node)
                for v in node.values():
                    collect(v)
            elif isinstance(node, list):
                for v in node:
                    collect(v)
        collect(data)
        products.extend(items)
    return products

def map_1stdibs(p, dept, sub_hint):
    offer = p.get("offers") or {}
    if isinstance(offer, list):
        offer = offer[0] if offer else {}
    price = offer.get("price")
    url = p.get("url") or ""
    m = re.search(r"/id-(f_\d+|[\w-]+)/?$", url)
    source_ref = m.group(1) if m else url.rstrip("/").split("/")[-1]
    brand = p.get("brand") or {}
    maker = brand.get("name") if isinstance(brand, dict) else str(brand)
    if not maker:
        maker = "Vetted dealer / maker (see listing)"
    cond = (p.get("itemCondition") or "").split("/")[-1].replace("Condition", "")
    era = str(p.get("productionDate") or "")[:4] or sub_hint
    # Unique marketplace items: sold elsewhere is always possible -> enquiry/hold mode,
    # revalidated at order time. Never present as guaranteed stock.
    return {
        "id": "ZH-1D-" + re.sub(r"[^A-Z0-9]", "", source_ref.upper())[:14],
        "title": html_mod.unescape(p.get("name", "Untitled piece")).strip(),
        "department": dept,
        "subcategory": (p.get("category") or sub_hint).replace("Vintage ", "").strip().title()[:40] or sub_hint,
        "maker": html_mod.unescape(str(maker)).strip(),
        "priceUSD": round(float(price)) if price else None,
        "compareAtUSD": None,
        "currency": offer.get("priceCurrency", "USD"),
        "leadTimeDays": "Confirm availability — one of one",
        "condition": ("Vintage" if cond.lower().startswith("used") else cond or "See listing"),
        "era": era,
        "materials": "See listing",
        "dimensions": "See listing",
        "finish": "See listing",
        "description": html_mod.unescape(re.sub(r"<[^>]+>", "", p.get("description", "") or "")).strip()[:600],
        "image": p.get("image"),
        "source_type": "feed-1stdibs",
        "source_ref": source_ref,
        "source_url": url,
        "fulfilment_mode": "enquiry",
        "returnsDays": 14,
        "sample": False,
        "badge": "One of one" if dept in ("Art", "Furniture") else None,
        "availability": "InStock" if "InStock" in str(offer.get("availability", "")) else "Unknown",
    }

def sync_1stdibs(limit, max_pages=2):
    out, seen = [], set()
    for dept, sub, tpl in FIRSTDIBS_CATEGORIES:
        if len(out) >= limit:
            break
        for n in range(1, max_pages + 1):
            if len(out) >= limit:
                break
            url = tpl.format(n=n)
            print(f"  1stDibs {dept}/{sub} p{n}: {url}")
            body, _ = fetch(url)
            if not body:
                print("  ! page unavailable — keeping previous catalogue rows for this source")
                return out or None
            raw = parse_1stdibs_page(body)
            added = 0
            for p in raw:
                mapped = map_1stdibs(p, dept, sub)
                if not mapped["priceUSD"] or mapped["id"] in seen:
                    continue
                seen.add(mapped["id"]); out.append(mapped); added += 1
            print(f"    -> {added} new products (running total {len(out)})")
            if added == 0:
                break
            polite_sleep()
    return out

# ---------------------------------------------------------------- Artemest parser
# Artemest category pages are server-rendered cards: maker, linked title, "USD x,xxx",
# "Handcrafted in N weeks", optional Customizable / Editor's pick. We parse those cards
# from the public HTML. If Artemest rate-limits (HTTP 429), we back off and keep the
# last good rows instead of wiping the catalogue.
ARTEMEST_CATEGORIES = [
    ("Lighting", "https://artemest.com/categories/lighting"),
    ("Lighting", "https://artemest.com/categories/lighting/chandeliers"),
    ("Lighting", "https://artemest.com/categories/lighting/table-lamps"),
    ("Lighting", "https://artemest.com/categories/lighting/floor-lamps"),
    ("Lighting", "https://artemest.com/categories/lighting/wall-lights"),
    ("Lighting", "https://artemest.com/categories/lighting/pendant-lighting"),
    ("Furniture", "https://artemest.com/categories/furniture"),
    ("Furniture", "https://artemest.com/categories/furniture/seating"),
    ("Furniture", "https://artemest.com/categories/furniture/tables"),
    ("Art", "https://artemest.com/categories/art"),
]

def clean(text):
    return html_mod.unescape(re.sub(r"<[^>]+>", " ", text or "")).replace("\xa0", " ").strip()

def slug_id(prefix, url):
    slug = re.sub(r"[^a-z0-9]+", "-", url.rstrip("/").split("/")[-1].lower()).strip("-")
    h = hashlib.md5(url.encode()).hexdigest()[:6]
    return f"{prefix}-{slug[:40]}-{h}".upper()

def parse_artemest_page(body, dept, page_url):
    products = []
    # Card pattern: href="/products/<slug>" ... maker ... title ... USD price ... lead time
    # Artemest cards link the title/image to /products/<slug>. Capture each card region.
    link_re = re.compile(r'href="(/products/([a-z0-9\-]+))"', re.I)
    hits = list(link_re.finditer(body))
    seen_slugs = set()
    for i, m in enumerate(hits):
        path, slug = m.group(1), m.group(2)
        if slug in seen_slugs:
            continue
        seen_slugs.add(slug)
        start = max(0, m.start() - 2500)
        end = hits[i + 1].start() if i + 1 < len(hits) else min(len(body), m.start() + 4000)
        card = body[start:end]
        text = clean(card)
        price_m = re.search(r"USD\s*([\d,]+)", text)
        if not price_m:
            continue
        price = int(price_m.group(1).replace(",", ""))
        lead_m = re.search(r"Handcrafted in\s*([0-9\-–—\s]+weeks?)", text, re.I)
        lead = f"Handcrafted in {lead_m.group(1).strip()}" if lead_m else "Made to order"
        customizable = "Customizable" in text
        editors = "Editor" in text and "pick" in text.lower()
        # Maker: text immediately before the product title link in the card.
        # Title: anchor text of the product link (may be an image alt/title attr).
        title = ""
        anchor_m = re.search(r'href="' + re.escape(path) + r'"[^>]*>(.*?)</a>', card, re.S)
        if anchor_m:
            title = clean(anchor_m.group(1))
        if not title:
            alt_m = re.search(r'alt="([^"]+)"', card)
            title = clean(alt_m.group(1)) if alt_m else slug.replace("-", " ").title()
        maker = "Italian artisan"
        # Look backwards from the link for a short maker-like line.
        before = clean(body[max(0, m.start() - 1200):m.start()])
        lines = [ln.strip() for ln in re.split(r"\s{2,}|\n", before) if ln.strip()]
        for ln in reversed(lines):
            if 2 < len(ln) < 60 and "USD" not in ln and "Handcrafted" not in ln and ln.lower() not in ("customizable",):
                maker = ln; break
        img_m = re.search(r'<img[^>]+src="(https?://[^"]+)"', card)
        sub = {"lighting": "Lighting", "chandelier": "Chandeliers", "table-lamp": "Table Lamps",
               "floor-lamp": "Floor Lamps", "wall": "Wall Lights", "pendant": "Pendants",
               "seating": "Seating", "table": "Tables", "art": "Art"}.get(
                   next((k for k in ("chandelier", "table-lamp", "floor-lamp", "wall", "pendant", "seating", "table", "lighting", "art") if k in page_url.lower()), ""), "Lighting" if dept == "Lighting" else dept)
        products.append({
            "id": slug_id("ZH-AR", "https://artemest.com" + path),
            "title": title[:120],
            "department": dept,
            "subcategory": sub,
            "maker": maker,
            "priceUSD": price,
            "compareAtUSD": None,
            "currency": "USD",
            "leadTimeDays": lead + (" · Customizable" if customizable else ""),
            "condition": "New",
            "era": "Contemporary",
            "materials": "See product page — artisan specified",
            "dimensions": "See product page",
            "finish": "Customizable" if customizable else "See product page",
            "description": f"{title} — handmade in Italy. {lead}." + (" Customizable on request." if customizable else ""),
            "image": img_m.group(1) if img_m else None,
            "source_type": "feed-artemest",
            "source_ref": slug,
            "source_url": "https://artemest.com" + path,
            "fulfilment_mode": "enquiry",
            "returnsDays": 14,
            "sample": False,
            "badge": "Editor's pick" if editors else ("Customizable" if customizable else "Made to order"),
            "availability": "MadeToOrder",
        })
    return products

def sync_artemest(limit):
    out, seen = [], set()
    blocked = False
    for dept, url in ARTEMEST_CATEGORIES:
        if len(out) >= limit:
            break
        print(f"  Artemest {dept}: {url}")
        body, _ = fetch(url)
        if not body:
            blocked = True
            print("  ! Artemest unreachable/rate-limited on this run — will keep last good Artemest rows")
            break
        raw = parse_artemest_page(body, dept, url)
        added = 0
        for p in raw:
            if p["id"] in seen:
                continue
            seen.add(p["id"]); out.append(p); added += 1
            if len(out) >= limit:
                break
        print(f"    -> {added} new products (running total {len(out)})")
        polite_sleep()
    if blocked and not out:
        return None  # signal: keep previous rows
    return out

# ---------------------------------------------------------------- catalogue merge
def load_existing():
    if os.path.exists(CATALOGUE):
        try:
            with open(CATALOGUE) as f:
                return json.load(f).get("products", [])
        except Exception:
            return []
    return []

def run_sync(sources, limit):
    existing = load_existing()
    by_source = {}
    for p in existing:
        by_source.setdefault(p.get("source_type", "sample"), []).append(p)

    fresh = {}
    if "1stdibs" in sources:
        print("[1stDibs] syncing public categories…")
        rows = sync_1stdibs(limit)
        fresh["feed-1stdibs"] = rows
    if "artemest" in sources:
        print("[Artemest] syncing public categories…")
        rows = sync_artemest(limit)
        fresh["feed-artemest"] = rows

    merged = []
    # Keep a source's previous rows only when this run fetched nothing usable from it
    # (rate-limit / outage protection). Successful syncs fully replace that source.
    # Sources NOT included in this run always keep their existing rows.
    for key in ("feed-artemest", "feed-1stdibs"):
        if key not in fresh:
            kept = by_source.get(key, [])
            merged.extend(kept)
            if kept:
                print(f"  {key}: not in this run — kept {len(kept)} existing products")
            continue
        rows = fresh.get(key)
        if rows:
            merged.extend(rows)
            print(f"  {key}: {len(rows)} fresh products")
        else:
            kept = by_source.get(key, [])
            merged.extend(kept)
            print(f"  {key}: fetch failed/empty — kept {len(kept)} previous products")

    # Direct-producer rows (hand-maintained) always survive feed syncs.
    direct = by_source.get("direct-producer", [])
    merged.extend(direct)
    if direct:
        print(f"  direct-producer: kept {len(direct)} hand-maintained products")

    # If we have never had a successful feed sync, fall back to the sample catalogue
    # so the storefront is never empty.
    if not merged:
        merged = existing
        print("  No live feed rows yet — keeping current catalogue unchanged.")

    # De-duplicate by id, stable order: Artemest, 1stDibs, direct.
    seen, deduped = set(), []
    for p in merged:
        if p.get("id") in seen:
            continue
        seen.add(p.get("id")); deduped.append(p)

    now = datetime.now(timezone.utc).isoformat()
    payload = {
        "note": ("Zenio Home catalogue. Rows with source_type feed-artemest / feed-1stdibs are "
                 "auto-synced from public listings by feeds/sync_feeds.py; direct-producer rows are "
                 "hand-maintained. Source platforms are never shown to customers. "
                 f"Last synced: {now}"),
        "lastSync": now,
        "products": deduped,
    }
    os.makedirs(os.path.dirname(CATALOGUE), exist_ok=True)
    tmp = CATALOGUE + ".tmp"
    with open(tmp, "w") as f:
        json.dump(payload, f, indent=2, ensure_ascii=False)
    os.replace(tmp, CATALOGUE)

    state = {"lastSync": now, "sources": sorted(sources),
             "counts": {k: len([p for p in deduped if p.get("source_type") == k])
                        for k in ("feed-artemest", "feed-1stdibs", "direct-producer")}}
    with open(STATE_FILE, "w") as f:
        json.dump(state, f, indent=2)
    print(f"Catalogue written: {len(deduped)} products -> data/catalogue.json")
    print(f"  counts: {state['counts']}")
    return state

def main():
    ap = argparse.ArgumentParser(description="Zenio Home automatic feed sync (Artemest + 1stDibs public listings)")
    ap.add_argument("--source", choices=["all", "artemest", "1stdibs"], default="all")
    ap.add_argument("--limit", type=int, default=120, help="max products per source per run")
    ap.add_argument("--watch", type=int, default=0, help="repeat every N seconds (0 = run once)")
    args = ap.parse_args()
    sources = {"artemest", "1stdibs"} if args.source == "all" else {args.source}
    while True:
        print(f"=== Zenio Home feed sync {datetime.now(timezone.utc).isoformat()} ===")
        try:
            run_sync(sources, args.limit)
        except Exception as e:
            print(f"Sync error (catalogue left unchanged): {type(e).__name__}: {e}")
        if not args.watch:
            break
        print(f"Next sync in {args.watch}s… (Ctrl+C to stop)")
        time.sleep(args.watch)

if __name__ == "__main__":
    main()
