from fastapi import APIRouter, HTTPException, Request
from services.sheets import ensure_sheet_exists, read_sheet, append_row, delete_row, update_row, find_row_index, get_raw_headers, rewrite_headers
from routers.products import _safe_name, SHEET as PROD_SHEET
import time, threading

router = APIRouter(prefix="/api/sales", tags=["sales"])

# Cache for listAll to avoid hammering Google Sheets API
_cache = {"data": None, "ts": 0}
_cache_lock = threading.Lock()
_CACHE_TTL = 15  # seconds

def _invalidate_cache():
    with _cache_lock:
        _cache["data"] = None
        _cache["ts"] = 0

HEADERS = [
    "id", "order_id", "product_id", "product_name", "date", "customer_name",
    "customer_phone", "package_config", "quantity_units",
    "sell_price_per_unit", "total_value", "payment_status",
    "payment_mode", "amount_received", "balance_due", "sale_type", "notes"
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
def get_all_sales(month: str = None, customer: str = None,
                  payment_status: str = None, sale_type: str = None):
    """Get sales across all products in a single call."""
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
                for row in read_sheet(f"Sales_{_safe_name(name)}"):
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
    if customer:
        all_data = [r for r in all_data if customer.lower() in r.get("customer_name", "").lower()]
    if payment_status:
        all_data = [r for r in all_data if r.get("payment_status") == payment_status]
    if sale_type:
        all_data = [r for r in all_data if r.get("sale_type") == sale_type]
    return all_data


@router.get("/{product_name}")
def get_sales(product_name: str, month: str = None, customer: str = None,
              payment_status: str = None, sale_type: str = None):
    sheet = f"Sales_{_safe_name(product_name)}"
    data = read_sheet(sheet)
    if month:
        data = [r for r in data if r.get("date", "").startswith(month)]
    if customer:
        data = [r for r in data if customer.lower() in r.get("customer_name", "").lower()]
    if payment_status:
        data = [r for r in data if r.get("payment_status") == payment_status]
    if sale_type:
        data = [r for r in data if r.get("sale_type") == sale_type]
    return data


@router.post("/")
async def add_sale(request: Request):
    try:
        data = await request.json()
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid JSON: {e}")

    missing = [f for f in ["product_name", "date", "customer_name", "quantity_units", "sell_price_per_unit"] if not data.get(f)]
    if missing:
        raise HTTPException(status_code=422, detail=f"Missing fields: {missing}")

    safe = _safe_name(data["product_name"])
    sheet = f"Sales_{safe}"
    ensure_sheet_exists(sheet, HEADERS)
    # Fix old sheets missing order_id column
    current_headers = get_raw_headers(sheet)
    if "order_id" not in current_headers:
        rewrite_headers(sheet, HEADERS)
    existing = read_sheet(sheet)
    entry_id = _next_id(existing, "SAL", 4)
    qty = float(data["quantity_units"])
    price = float(data["sell_price_per_unit"])
    total = round(qty * price, 2)
    status = data.get("payment_status", "Paid")
    received = total if status == "Paid" else (0 if status == "Pending" else float(data.get("amount_received", 0)))
    balance = round(total - received, 2)

    row_dict = {
        "id": entry_id, "order_id": data.get("order_id", ""),
        "product_id": data.get("product_id", ""), "product_name": data["product_name"],
        "date": data["date"], "customer_name": data["customer_name"],
        "customer_phone": data.get("customer_phone", ""), "package_config": data.get("package_config", ""),
        "quantity_units": qty, "sell_price_per_unit": price, "total_value": total,
        "payment_status": status, "payment_mode": data.get("payment_mode", "Cash"),
        "amount_received": received, "balance_due": balance,
        "sale_type": data.get("sale_type", "Commercial Sale"), "notes": data.get("notes", ""),
    }
    row = _build_row_from_headers(sheet, row_dict)
    append_row(sheet, row)
    _invalidate_cache()
    return {"success": True, "id": entry_id, "total_value": total, "balance_due": balance}


@router.put("/{product_name}/{entry_id}")
async def update_sale(product_name: str, entry_id: str, request: Request):
    data = await request.json()
    sheet = f"Sales_{_safe_name(product_name)}"
    i = find_row_index(sheet, entry_id)
    if i < 0:
        raise HTTPException(status_code=404, detail="Not found")
    qty = float(data.get("quantity_units", 0))
    price = float(data.get("sell_price_per_unit", 0))
    total = round(qty * price, 2)
    status = data.get("payment_status", "Paid")
    received = total if status == "Paid" else (0 if status == "Pending" else float(data.get("amount_received", 0)))
    balance = round(total - received, 2)
    row_dict = {
        "id": entry_id, "order_id": data.get("order_id", ""),
        "product_id": data.get("product_id", ""), "product_name": data.get("product_name", ""),
        "date": data.get("date", ""), "customer_name": data.get("customer_name", ""),
        "customer_phone": data.get("customer_phone", ""), "package_config": data.get("package_config", ""),
        "quantity_units": qty, "sell_price_per_unit": price, "total_value": total,
        "payment_status": status, "payment_mode": data.get("payment_mode", "Cash"),
        "amount_received": received, "balance_due": balance,
        "sale_type": data.get("sale_type", "Commercial Sale"), "notes": data.get("notes", ""),
    }
    updated = _build_row_from_headers(sheet, row_dict)
    update_row(sheet, i, updated)
    _invalidate_cache()
    return {"success": True, "total_value": total, "balance_due": balance}


def _build_row_from_headers(sheet, row_dict):
    """Build row list matching the actual sheet headers."""
    headers = get_raw_headers(sheet)
    return [row_dict.get(h, "") for h in headers]


@router.patch("/{product_name}/{entry_id}/mark-paid")
async def mark_paid(product_name: str, entry_id: str):
    sheet = f"Sales_{_safe_name(product_name)}"
    i = find_row_index(sheet, entry_id)
    if i < 0:
        raise HTTPException(status_code=404, detail="Not found")
    data = read_sheet(sheet)
    row = data[i]
    total = float(row.get("total_value", 0))
    row_dict = {**row, "payment_status": "Paid", "amount_received": total, "balance_due": 0}
    updated = _build_row_from_headers(sheet, row_dict)
    update_row(sheet, i, updated)
    _invalidate_cache()
    return {"success": True}


@router.delete("/{product_name}/{entry_id}")
def delete_sale(product_name: str, entry_id: str):
    sheet = f"Sales_{_safe_name(product_name)}"
    i = find_row_index(sheet, entry_id)
    if i < 0:
        raise HTTPException(status_code=404, detail="Not found")
    delete_row(sheet, i)
    _invalidate_cache()
    return {"success": True}
