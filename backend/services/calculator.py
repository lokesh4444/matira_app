def calculate_package_cost(purchase_cost_per_kg, fill_quantity_kg, container_price,
                           container_gst, sticker_price, hot_seal):
    raw = round(purchase_cost_per_kg * fill_quantity_kg, 2)
    container = round(container_price * (1.18 if container_gst else 1.0), 2)
    sticker = round(sticker_price, 2)
    seal = 1.0 if hot_seal else 0.0
    total = round(raw + container + sticker + seal, 2)
    return {
        "raw_material_cost": raw,
        "container_cost": container,
        "sticker_cost": sticker,
        "hot_seal_cost": seal,
        "total_cost_per_unit": total
    }


def calculate_margin(sell_price, total_cost):
    margin = round(sell_price - total_cost, 2)
    pct = round((margin / sell_price * 100), 2) if sell_price > 0 else 0
    return {"gross_margin": margin, "margin_percent": pct}
