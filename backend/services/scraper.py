import httpx
from bs4 import BeautifulSoup
from datetime import datetime

FALLBACK = {
    "Ghee":        {"wholesale": 950,  "retail": 1100, "unit": "per kg"},
    "Gur":         {"wholesale": 280,  "retail": 320,  "unit": "per kg"},
    "Mustard Oil": {"wholesale": 160,  "retail": 200,  "unit": "per litre"},
    "Paneer":      {"wholesale": 320,  "retail": 420,  "unit": "per kg"},
}


async def fetch_market_prices():
    prices = {}
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            resp = await client.get(
                "https://agmarknet.gov.in/PriceAndArrivals/DatewiseCommodityReport.aspx",
                follow_redirects=True
            )
            soup = BeautifulSoup(resp.text, "html.parser")
            table = soup.find("table", {"id": "cphBody_GridPriceData"})
            if table:
                for row in table.find_all("tr")[1:10]:
                    cols = [c.get_text(strip=True) for c in row.find_all("td")]
                    if len(cols) >= 6:
                        prices[cols[0]] = {
                            "min": cols[3], "max": cols[4], "modal": cols[5],
                            "source": "Agmarknet",
                            "updated": datetime.now().strftime("%d-%b-%Y %H:%M")
                        }
    except Exception:
        pass

    for product, data in FALLBACK.items():
        if product not in prices:
            prices[product] = {
                "wholesale": data["wholesale"],
                "retail": data["retail"],
                "unit": data["unit"],
                "source": "Kolkata market estimate",
                "updated": datetime.now().strftime("%d-%b-%Y %H:%M")
            }
    return prices


def compare_with_market(sell_price, market_retail):
    if not market_retail:
        return {}
    diff = sell_price - market_retail
    pct = round(diff / market_retail * 100, 1)
    if diff < -10:
        status, label = "below_market", f"₹{abs(diff):.0f} below market — consider raising price"
    elif diff > 10:
        status, label = "above_market", f"₹{diff:.0f} above market — monitor carefully"
    else:
        status, label = "competitive", "Priced competitively ✓"
    return {"status": status, "label": label, "difference": round(diff, 2), "percent": pct}
