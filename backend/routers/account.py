from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from services.sheets import get_service, SPREADSHEET_ID
import io

router = APIRouter(prefix="/api/account", tags=["account"])


@router.get("/info")
def get_info():
    """Return basic app and spreadsheet info."""
    service = get_service()
    meta = service.spreadsheets().get(
        spreadsheetId=SPREADSHEET_ID,
        fields="properties.title,sheets.properties.title"
    ).execute()
    title = meta.get("properties", {}).get("title", "Unknown")
    sheets = [s["properties"]["title"] for s in meta.get("sheets", [])]
    return {
        "app_name": "Matira",
        "app_version": "1.0.0",
        "spreadsheet_id": SPREADSHEET_ID,
        "spreadsheet_title": title,
        "sheets": sheets,
        "sheet_count": len(sheets),
    }


@router.get("/backup")
def download_backup():
    """Export the entire Google Sheet as an Excel (.xlsx) file."""
    service = get_service()
    # Use Drive API to export as xlsx
    from googleapiclient.discovery import build
    drive = build("drive", "v3", credentials=service._http.credentials)
    request = drive.files().export_media(
        fileId=SPREADSHEET_ID,
        mimeType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    buf = io.BytesIO()
    from googleapiclient.http import MediaIoBaseDownload
    downloader = MediaIoBaseDownload(buf, request)
    done = False
    while not done:
        _, done = downloader.next_chunk()
    buf.seek(0)

    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=matira_backup.xlsx"}
    )
