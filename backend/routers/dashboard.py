import time
import threading
from fastapi import APIRouter
from services.sheets import read_sheet
from services.scraper import fetch_market_prices, compare_with_market
from routers.products import SHEET as PROD_SHEET, _safe_name

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])

# ── Cache to avoid hammering Google Sheets API ────────────────────
_cache = {"data": None, "ts": 0}
_cache_lock = threading.Lock()
_CACHE_TTL = 30  # seconds


def _fetch_all_fresh():
    """Fetch all data from Google Sheets sequentially (no thread bombs)."""
    products = read_sheet(PROD_SHEET)
    all_sales, all_purchases, all_gifts = [], [], []
    for p in products:
        name = p.get("name")
        if not name:
            continue
        safe = _safe_name(name)
        try:
            all_sales.extend(read_sheet(f"Sales_{safe}"))
        except Exception:
            pass
        try:
            all_purchases.extend(read_sheet(f"Purchases_{safe}"))
        except Exception:
            pass
        try:
            all_gifts.extend(read_sheet(f"Gifting_{safe}"))
        except Exception:
            pass
    return products, all_sales, all_purchases, all_gifts


def _get_all():
    """Return cached data or fetch fresh if stale. Lock prevents stampede."""
    with _cache_lock:
        if _cache["data"] and (time.time() - _cache["ts"]) < _CACHE_TTL:
            return _cache["data"]
        # Fetch inside lock so only one thread fetches at a time
        data = _fetch_all_fresh()
        _cache["data"] = data
        _cache["ts"] = time.time()
        return data


@router.get("/kpis")
def get_kpis(month: str = None):
    products, sales, purchases, gifts = _get_all()
    if month:
        sales     = [s for s in sales     if s.get("date", "").startswith(month)]
        purchases = [p for p in purchases if p.get("date", "").startswith(month)]
        gifts     = [g for g in gifts     if g.get("date", "").startswith(month)]

    revenue     = sum(float(s.get("total_value", 0) or 0) for s in sales if s.get("payment_status") == "Paid")
    cogs        = sum(float(p.get("total_amount", 0) or 0) for p in purchases)
    profit      = revenue - cogs
    margin      = round(profit / revenue * 100, 1) if revenue else 0
    units       = sum(float(s.get("quantity_units", 0) or 0) for s in sales)
    outstanding = sum(float(s.get("balance_due", 0) or 0) for s in sales)
    gifted      = sum(float(g.get("estimated_value", 0) or 0) for g in gifts)

    ct = {}
    for s in sales:
        c = s.get("customer_name", "Unknown")
        ct[c] = ct.get(c, 0) + float(s.get("total_value", 0) or 0)
    top = max(ct, key=ct.get) if ct else "—"

    return {
        "total_revenue": round(revenue, 2),
        "total_cogs": round(cogs, 2),
        "gross_profit": round(profit, 2),
        "margin_percent": margin,
        "units_sold": units,
        "outstanding_payments": round(outstanding, 2),
        "gifted_value": round(gifted, 2),
        "top_customer": top,
        "total_products": len(products)
    }


@router.get("/revenue-by-month")
def revenue_by_month():
    _, sales, _, _ = _get_all()
    monthly = {}
    for s in sales:
        m = s.get("date", "")[:7]
        if m:
            monthly[m] = monthly.get(m, 0) + float(s.get("total_value", 0) or 0)
    return [{"month": k, "revenue": round(v, 2)} for k, v in sorted(monthly.items())]


@router.get("/revenue-by-product")
def revenue_by_product():
    _, sales, _, _ = _get_all()
    by_prod = {}
    for s in sales:
        p = s.get("product_name", "Unknown")
        by_prod[p] = by_prod.get(p, 0) + float(s.get("total_value", 0) or 0)
    return [{"product": k, "revenue": round(v, 2)}
            for k, v in sorted(by_prod.items(), key=lambda x: -x[1])]


@router.get("/top-customers")
def top_customers():
    _, sales, _, _ = _get_all()
    ct = {}
    for s in sales:
        c = s.get("customer_name", "Unknown")
        ct[c] = ct.get(c, 0) + float(s.get("total_value", 0) or 0)
    return [{"customer": k, "total": round(v, 2)}
            for k, v in sorted(ct.items(), key=lambda x: -x[1])[:10]]


@router.get("/payment-status")
def payment_status():
    _, sales, _, _ = _get_all()
    paid    = sum(float(s.get("total_value", 0) or 0) for s in sales if s.get("payment_status") == "Paid")
    pending = sum(float(s.get("total_value", 0) or 0) for s in sales if s.get("payment_status") == "Pending")
    partial = sum(float(s.get("total_value", 0) or 0) for s in sales if s.get("payment_status") == "Partial")
    return {"paid": round(paid, 2), "pending": round(pending, 2), "partial": round(partial, 2)}


@router.get("/market-prices")
async def market_prices():
    products, _, all_purchases, _ = _get_all()
    prices = await fetch_market_prices()
    result = []
    for p in products:
        name = p.get("name", "")
        sell = 0
        if name:
            # Find latest sell price from cached purchases
            prod_purchases = [r for r in all_purchases if r.get("product_name") == name]
            if prod_purchases:
                sorted_p = sorted(prod_purchases, key=lambda r: r.get("date", ""), reverse=True)
                sell = float(sorted_p[0].get("sell_price_per_unit", 0) or 0)
        market = prices.get(name, {})
        retail = float(market.get("retail", 0) or 0)
        comparison = compare_with_market(sell, retail) if retail else {}
        result.append({
            "product": name,
            "our_sell_price": sell,
            "market": market,
            "comparison": comparison
        })
    return result
