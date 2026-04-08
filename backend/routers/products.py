from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from services.sheets import ensure_sheet_exists, read_sheet, append_row, delete_row, update_row, find_row_index

router = APIRouter(prefix="/api/products", tags=["products"])

SHEET = "Products"
HEADERS = ["id", "name", "category", "unit", "containers", "notes", "created_at"]

CONTAINERS = {
    "250ml_pet_jar":      {"label": "250 ml PET Jar",      "price": 7.50},
    "500ml_pet_jar":      {"label": "500 ml PET Jar",      "price": 12.00},
    "900ml_pet_jar":      {"label": "900 ml PET Jar",      "price": 15.00},
    "500ml_round_bottle": {"label": "500 ml Round Bottle", "price": 11.00},
}

STICKERS = {
    "450ml":        {"label": "450 ml Sticker",        "price": 5.00},
    "950ml":        {"label": "950 ml Sticker",        "price": 5.00},
    "180ml":        {"label": "180 ml Sticker",        "price": 4.00},
    "round_logo":   {"label": "Round Logo Sticker",    "price": 2.50},
    "500ml_bottle": {"label": "500 ml Bottle Sticker", "price": 3.00},
}


class Product(BaseModel):
    name: str
    category: str
    unit: str
    containers: Optional[str] = ""
    notes: Optional[str] = ""


def _safe_name(name: str) -> str:
    return name.strip().replace(" ", "_")


def _create_product_sheets(product_id: str, product_name: str):
    safe = _safe_name(product_name)
    ensure_sheet_exists(f"Purchases_{safe}", [
        "id", "product_id", "product_name", "date", "vendor",
        "quantity", "unit", "total_amount", "per_unit_cost",
        "sell_price_per_unit", "item_description", "payment_mode", "notes"
    ])
    ensure_sheet_exists(f"Sales_{safe}", [
        "id", "product_id", "product_name", "date", "customer_name",
        "customer_phone", "package_config", "quantity_units",
        "sell_price_per_unit", "total_value", "payment_status",
        "payment_mode", "amount_received", "balance_due", "sale_type", "notes"
    ])
    ensure_sheet_exists(f"Packaging_{safe}", [
        "id", "product_id", "product_name", "variant_name",
        "container_type", "container_price", "container_gst",
        "sticker_type", "sticker_price", "hot_seal", "fill_quantity_kg",
        "total_cost_per_unit", "sell_price", "gross_margin",
        "margin_percent", "created_at"
    ])
    ensure_sheet_exists(f"Gifting_{safe}", [
        "id", "product_id", "product_name", "date", "recipient",
        "relationship", "package_config", "quantity",
        "occasion", "estimated_value", "notes"
    ])


def _next_id(rows: list, prefix: str, width: int) -> str:
    max_num = 0
    for row in rows:
        raw_id = str(row.get("id", "")).strip()
        if raw_id.startswith(prefix):
            suffix = raw_id[len(prefix):]
            if suffix.isdigit():
                max_num = max(max_num, int(suffix))
    return f"{prefix}{max_num + 1:0{width}d}"


@router.get("/meta")
def get_meta():
    return {"containers": CONTAINERS, "stickers": STICKERS}


@router.get("/")
def list_products():
    return read_sheet(SHEET)


@router.post("/")
def add_product(product: Product):
    ensure_sheet_exists(SHEET, HEADERS)
    existing = read_sheet(SHEET)

    # Check for duplicates
    for p in existing:
        if p.get("name", "").strip().lower() == product.name.strip().lower():
            raise HTTPException(status_code=400, detail=f"Product '{product.name}' already exists")

    product_id = _next_id(existing, "P", 3)
    row = [
        product_id, product.name, product.category, product.unit,
        product.containers or "", product.notes or "",
        datetime.now().strftime("%Y-%m-%d %H:%M")
    ]
    append_row(SHEET, row)
    _create_product_sheets(product_id, product.name)
    return {"success": True, "product_id": product_id,
            "message": f"Product '{product.name}' added and sheets created"}


@router.put("/{product_id}")
def update_product(product_id: str, product: Product):
    ensure_sheet_exists(SHEET, HEADERS)
    # Check duplicate name
    rows = read_sheet(SHEET)
    for other in rows:
        if other.get("id") != product_id and other.get("name", "").strip().lower() == product.name.strip().lower():
            raise HTTPException(status_code=400, detail=f"Product '{product.name}' already exists")
    i = find_row_index(SHEET, product_id)
    if i < 0:
        raise HTTPException(status_code=404, detail="Product not found")
    # Get created_at from existing row
    existing = next((r for r in rows if r.get("id") == product_id), {})
    updated = [
        product_id, product.name, product.category, product.unit,
        product.containers or "", product.notes or "",
        existing.get("created_at", "")
    ]
    update_row(SHEET, i, updated)
    return {"success": True}


@router.delete("/{product_id}")
def delete_product(product_id: str):
    ensure_sheet_exists(SHEET, HEADERS)
    rows = read_sheet(SHEET)
    for i, row in enumerate(rows):
        if row.get("id") == product_id:
            delete_row(SHEET, i)
            return {"success": True}
    raise HTTPException(status_code=404, detail="Product not found")
