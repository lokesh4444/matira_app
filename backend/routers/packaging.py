from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from services.sheets import ensure_sheet_exists, read_sheet, append_row, delete_row, update_row, find_row_index
from services.calculator import calculate_package_cost, calculate_margin
from routers.products import CONTAINERS, STICKERS, _safe_name

router = APIRouter(prefix="/api/packaging", tags=["packaging"])

HEADERS = [
    "id", "product_id", "product_name", "variant_name",
    "container_type", "container_price", "container_gst",
    "sticker_type", "sticker_price", "hot_seal", "fill_quantity_kg",
    "total_cost_per_unit", "sell_price", "gross_margin",
    "margin_percent", "created_at"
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


class PackagingConfig(BaseModel):
    product_id: str
    product_name: str
    variant_name: str
    container_type: str
    container_custom_name: Optional[str] = ""
    sticker_type: str
    sticker_custom_name: Optional[str] = ""
    hot_seal: bool
    fill_quantity_kg: float
    purchase_cost_per_kg: float
    sell_price: float
    container_gst: Optional[bool] = True
    container_price_override: Optional[float] = None
    sticker_price_override: Optional[float] = None


@router.get("/options")
def get_options():
    return {"containers": CONTAINERS, "stickers": STICKERS}


@router.get("/all")
def get_all_packaging():
    """Get packaging configs across all products in a single call."""
    products = read_sheet("Products")
    all_data = []
    for p in products:
        name = p.get("name")
        if not name:
            continue
        try:
            all_data.extend(read_sheet(f"Packaging_{_safe_name(name)}"))
        except Exception:
            continue
    return all_data


@router.get("/{product_name}")
def get_packaging(product_name: str):
    sheet = f"Packaging_{_safe_name(product_name)}"
    return read_sheet(sheet)


def _resolve_packaging(config: PackagingConfig):
    """Resolve container/sticker label and price, supporting custom types."""
    container = CONTAINERS.get(config.container_type)
    sticker = STICKERS.get(config.sticker_type)
    c_label = config.container_custom_name or (container["label"] if container else config.container_type)
    s_label = config.sticker_custom_name or (sticker["label"] if sticker else config.sticker_type)
    c_price = config.container_price_override if config.container_price_override is not None else (container["price"] if container else 0)
    s_price = config.sticker_price_override if config.sticker_price_override is not None else (sticker["price"] if sticker else 0)
    return c_label, c_price, s_label, s_price


@router.post("/calculate")
def calculate(config: PackagingConfig):
    c_label, c_price, s_label, s_price = _resolve_packaging(config)
    cost = calculate_package_cost(
        config.purchase_cost_per_kg, config.fill_quantity_kg,
        c_price, config.container_gst,
        s_price, config.hot_seal
    )
    margin = calculate_margin(config.sell_price, cost["total_cost_per_unit"])
    return {**cost, **margin}


@router.post("/")
def save_packaging(config: PackagingConfig):
    safe = _safe_name(config.product_name)
    sheet = f"Packaging_{safe}"
    ensure_sheet_exists(sheet, HEADERS)
    c_label, c_price, s_label, s_price = _resolve_packaging(config)
    cost = calculate_package_cost(
        config.purchase_cost_per_kg, config.fill_quantity_kg,
        c_price, config.container_gst,
        s_price, config.hot_seal
    )
    margin = calculate_margin(config.sell_price, cost["total_cost_per_unit"])
    existing = read_sheet(sheet)
    entry_id = _next_id(existing, "PKG", 4)
    row = [
        entry_id, config.product_id, config.product_name, config.variant_name,
        c_label, c_price, "Yes" if config.container_gst else "No",
        s_label, s_price, "Yes" if config.hot_seal else "No",
        config.fill_quantity_kg, cost["total_cost_per_unit"],
        config.sell_price, margin["gross_margin"], margin["margin_percent"],
        datetime.now().strftime("%Y-%m-%d %H:%M")
    ]
    append_row(sheet, row)
    return {"success": True, "id": entry_id, **cost, **margin}


@router.put("/{product_name}/{entry_id}")
def update_packaging(product_name: str, entry_id: str, config: PackagingConfig):
    safe = _safe_name(product_name)
    sheet = f"Packaging_{safe}"
    i = find_row_index(sheet, entry_id)
    if i < 0:
        raise HTTPException(status_code=404, detail="Not found")
    c_label, c_price, s_label, s_price = _resolve_packaging(config)
    cost = calculate_package_cost(
        config.purchase_cost_per_kg, config.fill_quantity_kg,
        c_price, config.container_gst,
        s_price, config.hot_seal
    )
    margin = calculate_margin(config.sell_price, cost["total_cost_per_unit"])
    updated = [
        entry_id, config.product_id, config.product_name, config.variant_name,
        c_label, c_price, "Yes" if config.container_gst else "No",
        s_label, s_price, "Yes" if config.hot_seal else "No",
        config.fill_quantity_kg, cost["total_cost_per_unit"],
        config.sell_price, margin["gross_margin"], margin["margin_percent"],
        ""
    ]
    update_row(sheet, i, updated)
    return {"success": True, **cost, **margin}


@router.delete("/{product_name}/{entry_id}")
def delete_packaging(product_name: str, entry_id: str):
    sheet = f"Packaging_{_safe_name(product_name)}"
    data = read_sheet(sheet)
    for i, row in enumerate(data):
        if row.get("id") == entry_id:
            delete_row(sheet, i)
            return {"success": True}
    raise HTTPException(status_code=404, detail="Not found")
