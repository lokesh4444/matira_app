import os
import time
import threading
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from google.auth.transport.requests import Request
from googleapiclient.discovery import build
from dotenv import load_dotenv

load_dotenv()

SCOPES = [
    "https://www.googleapis.com/auth/spreadsheets",
    "https://www.googleapis.com/auth/drive"
]

SPREADSHEET_ID = os.getenv("SPREADSHEET_ID")
CLIENT_SECRET_FILE = os.getenv("CLIENT_SECRET_FILE", "client_secret.json")
TOKEN_FILE = os.getenv("TOKEN_FILE", "token.json")

# ── Cache service client & known sheets ──────────────────────────────
_service_cache = None
_service_lock = threading.Lock()
_known_sheets: set = set()  # Sheets we've already confirmed exist
_api_lock = threading.Lock()  # Serialize all API calls
_api_semaphore = threading.Semaphore(2)  # Max 2 concurrent Google API calls
_last_api_call = 0
_API_MIN_INTERVAL = 0.25  # min seconds between API calls (was 0.15)


def _throttle():
    """Ensure minimum interval between API calls to avoid segfaults."""
    global _last_api_call
    _api_semaphore.acquire()
    try:
        with _api_lock:
            now = time.time()
            elapsed = now - _last_api_call
            if elapsed < _API_MIN_INTERVAL:
                time.sleep(_API_MIN_INTERVAL - elapsed)
            _last_api_call = time.time()
    finally:
        _api_semaphore.release()


def _with_retry(action, retries: int = 3, delay: float = 1.0):
    global _service_cache
    last_error = None
    for attempt in range(retries):
        try:
            _throttle()
            return action()
        except (ConnectionError, ConnectionResetError, OSError) as exc:
            # Connection died — force rebuild the service client
            last_error = exc
            with _service_lock:
                _service_cache = None
            if attempt < retries - 1:
                time.sleep(delay * (attempt + 1))
        except Exception as exc:
            last_error = exc
            if attempt < retries - 1:
                time.sleep(delay)
    raise RuntimeError(f"Google Sheets operation failed after {retries} attempts: {last_error}")


def get_service():
    global _service_cache
    with _service_lock:
        # Return cached service if still valid
        if _service_cache is not None:
            try:
                creds = _service_cache._http.credentials
                if creds.valid:
                    return _service_cache
            except Exception:
                pass

        creds = None
        if os.path.exists(TOKEN_FILE):
            creds = Credentials.from_authorized_user_file(TOKEN_FILE, SCOPES)

        if not creds or not creds.valid:
            if creds and creds.expired and creds.refresh_token:
                creds.refresh(Request())
            else:
                flow = InstalledAppFlow.from_client_secrets_file(CLIENT_SECRET_FILE, SCOPES)
                creds = flow.run_local_server(port=0)
            with open(TOKEN_FILE, "w") as f:
                f.write(creds.to_json())

        _service_cache = _with_retry(lambda: build("sheets", "v4", credentials=creds))
        return _service_cache


def ensure_sheet_exists(sheet_name: str, headers: list):
    # Skip API call if we already know the sheet exists
    if sheet_name in _known_sheets:
        return

    service = get_service()
    spreadsheet = _with_retry(
        lambda: service.spreadsheets().get(spreadsheetId=SPREADSHEET_ID).execute()
    )
    existing = [s["properties"]["title"] for s in spreadsheet["sheets"]]

    # Cache all existing sheet names
    _known_sheets.update(existing)

    if sheet_name not in existing:
        _with_retry(lambda: service.spreadsheets().batchUpdate(
            spreadsheetId=SPREADSHEET_ID,
            body={"requests": [{"addSheet": {"properties": {"title": sheet_name}}}]}
        ).execute())
        _with_retry(lambda: service.spreadsheets().values().update(
            spreadsheetId=SPREADSHEET_ID,
            range=f"{sheet_name}!A1",
            valueInputOption="USER_ENTERED",
            body={"values": [headers]}
        ).execute())
        _known_sheets.add(sheet_name)
    else:
        _known_sheets.add(sheet_name)


def read_sheet(sheet_name: str):
    service = get_service()
    try:
        result = _with_retry(lambda: service.spreadsheets().values().get(
            spreadsheetId=SPREADSHEET_ID,
            range=sheet_name
        ).execute())
    except Exception:
        return []
    rows = result.get("values", [])
    if not rows or len(rows) < 2:
        return []
    headers = rows[0]
    return [
        dict(zip(headers, row + [""] * (len(headers) - len(row))))
        for row in rows[1:]
    ]


def append_row(sheet_name: str, values: list):
    service = get_service()
    _with_retry(lambda: service.spreadsheets().values().append(
        spreadsheetId=SPREADSHEET_ID,
        range=sheet_name,
        valueInputOption="USER_ENTERED",
        insertDataOption="INSERT_ROWS",
        body={"values": [values]}
    ).execute())


def get_raw_headers(sheet_name: str) -> list:
    """Return the actual header row from a sheet as-is."""
    service = get_service()
    try:
        result = _with_retry(lambda: service.spreadsheets().values().get(
            spreadsheetId=SPREADSHEET_ID,
            range=f"{sheet_name}!1:1"
        ).execute())
        rows = result.get("values", [])
        return rows[0] if rows else []
    except Exception:
        return []


def rewrite_headers(sheet_name: str, new_headers: list):
    """Overwrite just the header row (row 1) with new headers."""
    service = get_service()
    _with_retry(lambda: service.spreadsheets().values().update(
        spreadsheetId=SPREADSHEET_ID,
        range=f"{sheet_name}!A1",
        valueInputOption="USER_ENTERED",
        body={"values": [new_headers]}
    ).execute())


def rewrite_row(sheet_name: str, row_num_1based: int, values: list):
    """Write values to a specific 1-based row number."""
    service = get_service()
    _with_retry(lambda: service.spreadsheets().values().update(
        spreadsheetId=SPREADSHEET_ID,
        range=f"{sheet_name}!A{row_num_1based}",
        valueInputOption="USER_ENTERED",
        body={"values": [values]}
    ).execute())


def find_row_index(sheet_name: str, entry_id: str) -> int:
    """Find row index by ID (column A). Returns 0-based data index or -1."""
    service = get_service()
    result = _with_retry(lambda: service.spreadsheets().values().get(
        spreadsheetId=SPREADSHEET_ID,
        range=f"{sheet_name}!A:A"
    ).execute())
    col_a = result.get("values", [])
    for i, cell in enumerate(col_a):
        if i == 0:
            continue  # skip header
        if cell and cell[0] == entry_id:
            return i - 1  # 0-based data index
    return -1


def update_row(sheet_name: str, row_index: int, values: list):
    """Update an entire row (row_index is 0-based data index, header is row 0)."""
    service = get_service()
    row_num = row_index + 2  # +1 for header, +1 for 1-based
    _with_retry(lambda: service.spreadsheets().values().update(
        spreadsheetId=SPREADSHEET_ID,
        range=f"{sheet_name}!A{row_num}",
        valueInputOption="USER_ENTERED",
        body={"values": [values]}
    ).execute())


def delete_row(sheet_name: str, row_index: int):
    service = get_service()
    spreadsheet = _with_retry(
        lambda: service.spreadsheets().get(spreadsheetId=SPREADSHEET_ID).execute()
    )
    sheet_id = None
    for s in spreadsheet["sheets"]:
        if s["properties"]["title"] == sheet_name:
            sheet_id = s["properties"]["sheetId"]
            break
    if sheet_id is None:
        return
    _with_retry(lambda: service.spreadsheets().batchUpdate(
        spreadsheetId=SPREADSHEET_ID,
        body={"requests": [{
            "deleteDimension": {
                "range": {
                    "sheetId": sheet_id,
                    "dimension": "ROWS",
                    "startIndex": row_index + 1,
                    "endIndex": row_index + 2
                }
            }
        }]}
    ).execute())
