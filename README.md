# Matira — FMCG Product Management System

A full-stack product management application for FMCG (Fast Moving Consumer Goods) operations. Track products, purchases, packaging costs, sales, gifting, and view financial analytics — all backed by Google Sheets as the database.

---

## Tech Stack

| Layer    | Technology                                      |
| -------- | ----------------------------------------------- |
| Frontend | React 18, Vite 5, TailwindCSS 3, Recharts      |
| Backend  | Python FastAPI, Uvicorn                          |
| Database | Google Sheets API v4                             |
| UI Libs  | Radix UI, Lucide Icons, Framer Motion            |
| Forms    | React Hook Form                                  |
| State    | TanStack React Query (server state caching)      |

---

## Project Structure

```
matira_app/
├── backend/
│   ├── main.py                    # FastAPI entry point
│   ├── requirements.txt           # Python dependencies
│   ├── .env                       # Environment variables
│   ├── client_secret.json         # Google OAuth credentials
│   ├── token.json                 # Cached auth token
│   ├── routers/
│   │   ├── products.py            # Product CRUD
│   │   ├── purchases.py           # Purchase tracking & inventory
│   │   ├── sales.py               # Sales & payment management
│   │   ├── packaging.py           # Packaging cost calculator
│   │   ├── gifting.py             # Gift tracking
│   │   ├── dashboard.py           # Analytics & KPIs
│   │   └── account.py             # App info & backup
│   └── services/
│       ├── sheets.py              # Google Sheets API wrapper
│       ├── calculator.py          # Cost & margin calculations
│       └── scraper.py             # Market price scraper
│
├── frontend/
│   └── matira-ui/
│       ├── package.json
│       ├── vite.config.js         # Proxy /api → backend
│       └── src/
│           ├── App.jsx            # Root routing
│           ├── pages/             # Dashboard, Products, Purchases, Sales, Packaging, Gifting, Account
│           ├── components/        # DataTable, Modal, KpiCard, Sidebar, etc.
│           ├── lib/
│           │   ├── api.js         # Axios API client
│           │   ├── utils.js       # Formatting utilities
│           │   └── brandAssets.js # Brand theme
│           └── index.css          # Tailwind imports
│
└── .claude/
    └── launch.json                # Dev server configurations
```

---

## Prerequisites

- **Python 3.10+**
- **Node.js 18+** with npm
- **Google Cloud Project** with Sheets API & Drive API enabled
- **OAuth 2.0 credentials** (`client_secret.json`) — Desktop app type

---

## Setup

### 1. Clone & Navigate

```bash
git clone <repo-url>
cd matira_app
```

### 2. Backend Setup

```bash
cd backend

# Create virtual environment (optional but recommended)
python -m venv venv
venv\Scripts\activate        # Windows
# source venv/bin/activate   # macOS/Linux

# Install dependencies
pip install -r requirements.txt
```

### 3. Configure Environment

Create `backend/.env`:

```env
SPREADSHEET_ID=your_google_spreadsheet_id_here
CLIENT_SECRET_FILE=client_secret.json
TOKEN_FILE=token.json
```

Place your Google OAuth `client_secret.json` in the `backend/` directory.

### 4. Google Sheets Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a project or select an existing one
3. Enable **Google Sheets API** and **Google Drive API**
4. Create **OAuth 2.0 Client ID** (Desktop application type)
5. Download the credentials JSON and save as `backend/client_secret.json`
6. Create a blank Google Spreadsheet and copy its ID from the URL:
   ```
   https://docs.google.com/spreadsheets/d/SPREADSHEET_ID_HERE/edit
   ```
7. Paste the ID into `backend/.env` as `SPREADSHEET_ID`

> **First run:** The app will open a browser window for Google OAuth consent. After authorization, `token.json` is created automatically for subsequent runs.

### 5. Frontend Setup

```bash
cd frontend/matira-ui

# Install dependencies
npm install
```

---

## Running the App

### Start Backend (Port 8000)

```bash
cd backend
python -m uvicorn main:app --host 0.0.0.0 --port 8000
```

> **Important:** Do NOT use `--reload` flag. It causes ECONNRESET crashes due to Google Sheets API connection drops during file-change restarts.

### Start Frontend (Port 5174)

```bash
cd frontend/matira-ui
npx vite --port 5174
```

### Access the App

Open **http://localhost:5174** in your browser.

The Vite dev server proxies all `/api/*` requests to the backend on port 8000.

---

## API Endpoints

### Products — `/api/products`
| Method | Endpoint     | Description          |
| ------ | ------------ | -------------------- |
| GET    | `/`          | List all products    |
| POST   | `/`          | Add new product      |
| PUT    | `/{id}`      | Update product       |
| DELETE | `/{id}`      | Delete product       |
| GET    | `/meta`      | Container & sticker options |

### Purchases — `/api/purchases`
| Method | Endpoint                        | Description              |
| ------ | ------------------------------- | ------------------------ |
| GET    | `/`                             | All purchases (all products) |
| GET    | `/{product_name}`               | Purchases for a product  |
| GET    | `/{product_name}/inventory`     | Inventory summary        |
| POST   | `/`                             | Add purchase             |
| PUT    | `/{product_name}/{id}`          | Update purchase          |
| DELETE | `/{product_name}/{id}`          | Delete purchase          |

### Sales — `/api/sales`
| Method | Endpoint                             | Description         |
| ------ | ------------------------------------ | ------------------- |
| GET    | `/`                                  | All sales           |
| GET    | `/{product_name}`                    | Sales for a product |
| POST   | `/`                                  | Create sale         |
| PUT    | `/{product_name}/{id}`               | Update sale         |
| PATCH  | `/{product_name}/{id}/mark-paid`     | Mark as paid        |
| DELETE | `/{product_name}/{id}`               | Delete sale         |

### Packaging — `/api/packaging`
| Method | Endpoint                 | Description              |
| ------ | ------------------------ | ------------------------ |
| GET    | `/all`                   | All packaging configs    |
| GET    | `/{product_name}`        | Configs for a product    |
| POST   | `/calculate`             | Calculate cost (dry run) |
| POST   | `/`                      | Save packaging config    |
| PUT    | `/{product_name}/{id}`   | Update config            |
| DELETE | `/{product_name}/{id}`   | Delete config            |

### Gifting — `/api/gifting`
| Method | Endpoint                 | Description         |
| ------ | ------------------------ | ------------------- |
| GET    | `/`                      | All gifts           |
| GET    | `/{product_name}`        | Gifts for a product |
| POST   | `/`                      | Add gift            |
| PUT    | `/{product_name}/{id}`   | Update gift         |
| DELETE | `/{product_name}/{id}`   | Delete gift         |

### Dashboard — `/api/dashboard`
| Method | Endpoint              | Description                  |
| ------ | --------------------- | ---------------------------- |
| GET    | `/kpis`               | Revenue, profit, margin, etc |
| GET    | `/revenue-by-month`   | Monthly revenue trend        |
| GET    | `/revenue-by-product` | Revenue by product           |
| GET    | `/top-customers`      | Top 10 customers             |
| GET    | `/payment-status`     | Payment status breakdown     |
| GET    | `/market-prices`      | Our prices vs market         |

### Account — `/api/account`
| Method | Endpoint   | Description                        |
| ------ | ---------- | ---------------------------------- |
| GET    | `/info`    | App version & spreadsheet metadata |
| GET    | `/backup`  | Download full sheet as .xlsx       |

---

## Google Sheets Schema

The app auto-creates these sheets when you add a product:

| Sheet Name               | Purpose                       |
| ------------------------ | ----------------------------- |
| `Products`               | Product catalog               |
| `Purchases_{ProductName}`| Purchase records per product  |
| `Sales_{ProductName}`    | Sales records per product     |
| `Packaging_{ProductName}`| Packaging configs per product |
| `Gifting_{ProductName}`  | Gift records per product      |

### ID Formats
- Products: `P001`, `P002`, ...
- Purchases: `PUR0001`, `PUR0002`, ...
- Sales: `SAL0001`, `SAL0002`, ...
- Packaging: `PKG0001`, `PKG0002`, ...
- Gifting: `GFT0001`, `GFT0002`, ...

---

## Features

- **Product Catalog** — Add products with category, unit (kg/litre/piece), and container options
- **Purchase Tracking** — Record raw material buys with vendor, quantity, cost, and sell price per unit
- **Packaging Calculator** — Configure packaging variants with container, sticker, hot seal, GST; auto-calculates total cost and gross margin
- **Sales Management** — Multi-product cart checkout, payment tracking (Paid/Pending/Partial), wholesale discount support
- **Gifting** — Track gifts by recipient, relationship, and occasion
- **Dashboard** — KPIs, revenue charts, top customers, payment status, market price comparison
- **Backup** — Download entire Google Sheet as timestamped .xlsx file
- **Sortable Tables** — Click column headers to sort ascending/descending

---

## Backup & Recovery

### Download Backup
Go to **Account** tab → Click **Download Backup**. This downloads the entire Google Sheet as `Matira_Backup_YYYY-MM-DD_HH-MM-SS.xlsx`.

### Restore from Backup
If data gets corrupted, provide the backup `.xlsx` file and it can be used to rebuild the Google Sheet data.

---

## Troubleshooting

| Issue | Solution |
| ----- | -------- |
| Backend ECONNRESET crashes | Don't use `--reload` flag with uvicorn |
| Port 8000 already in use | Kill stale processes: `taskkill /F /IM python.exe` (Windows) |
| Products page empty | Backend is down — restart it |
| Google auth popup not appearing | Delete `token.json` and restart backend |
| API timeout (30s) | Google Sheets rate limit — wait and retry |
| Dashboard shows stale data | Cache TTL is 30s — refresh after 30 seconds |

---

## Environment Variables

| Variable            | Description                    | Example                                      |
| ------------------- | ------------------------------ | -------------------------------------------- |
| `SPREADSHEET_ID`    | Google Sheets spreadsheet ID   | `1iH7xEH-wFORBeZ9jLddv-9O7itFF-x0B5Pl0SBMGdDw` |
| `CLIENT_SECRET_FILE`| OAuth credentials filename     | `client_secret.json`                         |
| `TOKEN_FILE`        | Cached auth token filename     | `token.json`                                 |

---

## License

Private — All rights reserved.
