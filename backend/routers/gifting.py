from fastapi import APIRouter, HTTPException, Request
from services.sheets import ensure_sheet_exists, read_sheet, append_row, delete_row, update_row, find_row_index
from routers.products import _safe_name

router = APIRouter(prefix="/api/gifting", tags=["gifting"])

HEADERS = [
    "id", "product_id", "product_name", "date", "recipient",
    "relationship", "package_config", "quantity",
    "occasion", "estimated_value", "notes"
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
def get_all_gifting(month: str = None):
    """Get gifting entries across all products in a single call."""
    products = read_sheet("Products")
    all_data = []
    for p in products:
        name = p.get("name")
        if not name:
            continue
        try:
            all_data.extend(read_sheet(f"Gifting_{_safe_name(name)}"))
        except Exception:
            continue
    if month:
        all_data = [r for r in all_data if r.get("date", "").startswith(month)]
    return all_data


@router.get("/{product_name}")
def get_gifting(product_name: str, month: str = None):
    sheet = f"Gifting_{_safe_name(product_name)}"
    data = read_sheet(sheet)
    if month:
        data = [r for r in data if r.get("date", "").startswith(month)]
    return data


@router.post("/")
async def add_gift(request: Request):
    try:
        data = await request.json()
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid JSON: {e}")

    missing = [f for f in ["product_name", "date", "recipient", "quantity"] if not data.get(f)]
    if missing:
        raise HTTPException(status_code=422, detail=f"Missing fields: {missing}")

    safe = _safe_name(data["product_name"])
    sheet = f"Gifting_{safe}"
    ensure_sheet_exists(sheet, HEADERS)
    existing = read_sheet(sheet)
    entry_id = _next_id(existing, "GFT", 4)
    qty = float(data["quantity"])
    ref_price = float(data.get("sell_price_ref", 0))
    est_value = round(qty * ref_price, 2)

    row = [
        entry_id, data.get("product_id", ""), data["product_name"],
        data["date"], data["recipient"],
        data.get("relationship", "Family"), data.get("package_config", ""),
        qty, data.get("occasion", ""), est_value, data.get("notes", "")
    ]
    append_row(sheet, row)
    return {"success": True, "id": entry_id, "estimated_value": est_value}


@router.put("/{product_name}/{entry_id}")
async def update_gift(product_name: str, entry_id: str, request: Request):
    data = await request.json()
    sheet = f"Gifting_{_safe_name(product_name)}"
    i = find_row_index(sheet, entry_id)
    if i < 0:
        raise HTTPException(status_code=404, detail="Not found")
    qty = float(data.get("quantity", 0))
    ref_price = float(data.get("sell_price_ref", 0) or 0)
    est_value = round(qty * ref_price, 2)
    updated = [
        entry_id,
        data.get("product_id", ""),
        data.get("product_name", ""),
        data.get("date", ""),
        data.get("recipient", ""),
        data.get("relationship", "Family"),
        data.get("package_config", ""),
        qty,
        data.get("occasion", ""),
        est_value,
        data.get("notes", "")
    ]
    update_row(sheet, i, updated)
    return {"success": True, "estimated_value": est_value}


@router.delete("/{product_name}/{entry_id}")
def delete_gift(product_name: str, entry_id: str):
    sheet = f"Gifting_{_safe_name(product_name)}"
    data = read_sheet(sheet)
    for i, row in enumerate(data):
        if row.get("id") == entry_id:
            delete_row(sheet, i)
            return {"success": True}
    raise HTTPException(status_code=404, detail="Not found")
