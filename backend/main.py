from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import JSONResponse
from routers import products, purchases, packaging, sales, gifting, dashboard, account
import os
import threading
import logging
import traceback

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("matira")

app = FastAPI(title="Matira Business App", version="2.0.0")

# ── Global exception handler — prevents crashes from killing the server ──
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled error on {request.method} {request.url.path}: {exc}")
    logger.error(traceback.format_exc())
    return JSONResponse(
        status_code=500,
        content={"detail": f"Internal server error: {str(exc)}"}
    )

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(products.router)
app.include_router(purchases.router)
app.include_router(packaging.router)
app.include_router(sales.router)
app.include_router(gifting.router)
app.include_router(dashboard.router)
app.include_router(account.router)

# Serve product images/assets
ASSETS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assests")
if os.path.exists(ASSETS_DIR):
    app.mount("/assests", StaticFiles(directory=ASSETS_DIR), name="assests")

@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/api/migrate")
def run_migration():
    """Fix Products sheet data: move created_at from containers column, batch update."""
    from services.sheets import get_service, _with_retry, SPREADSHEET_ID
    service = get_service()
    results = []

    NEW_HEADERS = ["id", "name", "category", "unit", "containers", "notes", "created_at"]

    try:
        raw = _with_retry(lambda: service.spreadsheets().values().get(
            spreadsheetId=SPREADSHEET_ID, range="Products"
        ).execute())
        all_rows = raw.get("values", [])
    except Exception as e:
        return {"migrated": [f"Error reading Products: {e}"]}

    if len(all_rows) < 2:
        return {"migrated": ["Products: no data rows"]}

    # Build corrected sheet: header + all data rows
    fixed_rows = [NEW_HEADERS]
    changed = False

    for row in all_rows[1:]:
        padded = row + [""] * (9 - len(row))  # pad to at least 9

        if len(row) >= 9:
            # Old 9-col format: id, name, cat, unit, purchase_cost, sell_price, containers, notes, created_at
            fixed = [padded[0], padded[1], padded[2], padded[3], padded[6], padded[7], padded[8]]
            changed = True
        elif len(row) >= 5 and not padded[6] and padded[4] and "-" in padded[4] and len(padded[4]) >= 10:
            # Date stuck in containers column (position 4), created_at (position 6) is empty
            fixed = [padded[0], padded[1], padded[2], padded[3], "", "", padded[4]]
            changed = True
        else:
            fixed = [padded[0], padded[1], padded[2], padded[3], padded[4], padded[5], padded[6]]

        fixed_rows.append(fixed)

    if changed or all_rows[0] != NEW_HEADERS:
        # Single batch write: header + all data
        _with_retry(lambda: service.spreadsheets().values().update(
            spreadsheetId=SPREADSHEET_ID,
            range="Products!A1",
            valueInputOption="USER_ENTERED",
            body={"values": fixed_rows}
        ).execute())
        results.append(f"Products: fixed {len(fixed_rows) - 1} rows")
    else:
        results.append("Products: OK")

    return {"migrated": results}
