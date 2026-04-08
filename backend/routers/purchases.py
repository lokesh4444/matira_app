from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
from typing import Optional
from services.sheets import ensure_sheet_exists, read_sheet, append_row, delete_row, update_row, find_row_index
from routers.products import _safe_name
import time, threading

router = APIRouter(prefix="/api/purchases", tags=["purchases"])

_cache = {"data": None, "ts": 0}
_cache_lock = threading.Lock()
_CACHE_TTL = 15

def _invalidate_cache():
    with _cache_lock:
        _cache["data"] = None
        _cache["ts"] = 0

HEADERS = [
    "id", "product_id", "product_name", "date", "vendor",
    "quantity", "unit", "total_amount", "per_unit_cost",
    "sell_price_per_unit", "item_description", "payment_mode", "notes"
]


def _next_id(rows: list, prefix: str, width: int) -> str:
    max_num = 0
    for row in rows:
        raw_id = str(row.get("id", "")).strip()
        if raw_id.startswith(prefix):
            suffix = raw_id[len(prefix):]
            if suffix.isdigit():
                max_num = max(max_num, int(suffix))
    return f"{prefix}{max_num + 1:0{width}d}"


@router.get("/")
def get_all_purchases(month: str = None, vendor: str = None):
    """Get purchases across all products in a single call."""
    with _cache_lock:
        if _cache["data"] is not None and (time.time() - _cache["ts"]) < _CACHE_TTL:
            all_data = list(_cache["data"])
        else:
            all_data = None

    if all_data is None:
        products = read_sheet("Products")
        all_data = []
        seen_keys = set()
        for p in products:
            name = p.get("name")
            if not name:
                continue
            try:
                for row in read_sheet(f"Purchases_{_safe_name(name)}"):
                    rid = row.get("id", "")
                    pname = row.get("product_name", name)
                    key = f"{pname}_{rid}"
                    if key in seen_keys:
                        continue
                    seen_keys.add(key)
                    all_data.append(row)
            except Exception:
                continue
        with _cache_lock:
            _cache["data"] = list(all_data)
            _cache["ts"] = time.time()

    if month:
        all_data = [r for r in all_data if r.get("date", "").startswith(month)]
    if vendor:
        all_data = [r for r in all_data if vendor.lower() in r.get("vendor", "").lower()]
    return all_data


@router.get("/{product_name}")
def get_purchases(product_name: str, month: str = None, vendor: str = None):
    sheet = f"Purchases_{_safe_name(product_name)}"
    data = read_sheet(sheet)
    if month:
        data = [r for r in data if r.get("date", "").startswith(month)]
    if vendor:
        data = [r for r in data if vendor.lower() in r.get("vendor", "").lower()]
    return data


@router.get("/{product_name}/inventory")
def get_inventory(product_name: str):
    """Get inventory summary: total qty purchased, avg cost, latest sell price."""
    sheet = f"Purchases_{_safe_name(product_name)}"
    data = read_sheet(sheet)
    total_qty = sum(float(r.get("quantity", 0) or 0) for r in data)
    total_spent = sum(float(r.get("total_amount", 0) or 0) for r in data)
    avg_cost = round(total_spent / total_qty, 2) if total_qty > 0 else 0

    # Get latest sell price and unit from most recent purchase
    latest_sell_price = 0
    unit = "kg"
    if data:
        sorted_data = sorted(data, key=lambda r: r.get("date", ""), reverse=True)
        latest_sell_price = float(sorted_data[0].get("sell_price_per_unit", 0) or 0)
        unit = sorted_data[0].get("unit", "kg") or "kg"

    return {
        "total_qty": total_qty,
        "total_spent": round(total_spent, 2),
        "avg_cost_per_unit": avg_cost,
        "latest_sell_price": latest_sell_price,
        "purchase_count": len(data),
        "unit": unit
    }


@router.post("/")
async def add_purchase(request: Request):
    try:
        data = await request.json()
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid JSON: {e}")

    missing = []
    for field in ["product_name", "date", "vendor", "quantity", "total_amount"]:
        if not data.get(field):
            missing.append(field)
    if missing:
        raise HTTPException(status_code=422, detail=f"Missing required fields: {missing}")

    product_name = data["product_name"]
    safe = _safe_name(product_name)
    sheet = f"Purchases_{safe}"
    ensure_sheet_exists(sheet, HEADERS)
    existing = read_sheet(sheet)
    entry_id = _next_id(existing, "PUR", 4)
    qty = float(data["quantity"])
    total = float(data["total_amount"])
    per_unit = round(total / qty, 2) if qty else 0
    sell_price = float(data.get("sell_price_per_unit", 0) or 0)

    row = [
        entry_id,
        data.get("product_id", ""),
        product_name,
        data["date"],
        data["vendor"],
        qty,
        data.get("unit", "kg"),
        total,
        per_unit,
        sell_price,
        data.get("item_description", ""),
        data.get("payment_mode", "Cash"),
        data.get("notes", "")
    ]
    append_row(sheet, row)
    _invalidate_cache()
    return {"success": True, "id": entry_id, "per_unit_cost": per_unit}


@router.put("/{product_name}/{entry_id}")
async def update_purchase(product_name: str, entry_id: str, request: Request):
    data = await request.json()
    sheet = f"Purchases_{_safe_name(product_name)}"
    i = find_row_index(sheet, entry_id)
    if i < 0:
        raise HTTPException(status_code=404, detail="Entry not found")
    qty = float(data.get("quantity", 0))
    total = float(data.get("total_amount", 0))
    per_unit = round(total / qty, 2) if qty else 0
    updated = [
        entry_id,
        data.get("product_id", ""),
        data.get("product_name", ""),
        data.get("date", ""),
        data.get("vendor", ""),
        qty,
        data.get("unit", "kg"),
        total, per_unit,
        float(data.get("sell_price_per_unit", 0) or 0),
        data.get("item_description", ""),
        data.get("payment_mode", "Cash"),
        data.get("notes", "")
    ]
    update_row(sheet, i, updated)
    _invalidate_cache()
    return {"success": True, "per_unit_cost": per_unit}


@router.delete("/{product_name}/{entry_id}")
def delete_purchase(product_name: str, entry_id: str):
    sheet = f"Purchases_{_safe_name(product_name)}"
    i = find_row_index(sheet, entry_id)
    if i < 0:
        raise HTTPException(status_code=404, detail="Entry not found")
    delete_row(sheet, i)
    _invalidate_cache()
    return {"success": True}
