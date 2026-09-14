"""
routes/comparison.py - Platform comparison routes.

Parses household data CSVs from the Data/ folder and returns
structured cross-platform product comparison data.

GET /compare/household  - Full cross-platform comparison (Blinkit, Zepto, Swiggy, BigBasket)
GET /compare/optimize   - Filter & sort by price/delivery/rating
"""
import csv
import os
import re
import logging
from typing import Optional, List
from fastapi import APIRouter, Query
from database import reviews_col

logger = logging.getLogger(__name__)
router = APIRouter(tags=["Comparison"])

# Resolve Data directory relative to this file (backend/routes/comparison.py → ../../Data/)
_BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DATA_DIR = os.path.join(_BASE_DIR, "Data")

PLATFORM_CONFIGS = [
    {
        "name": "BigBasket",
        "file": "household_data.csv",
        "color": "#84cc16",
        "logo": "BB",
        "columns": {
            "name": "Product Name",
            "qty": "Quantity / Weight / Volume",
            "price": "Current Price",
            "status": "Stock Availability Status",
            "image": "Product Image URL",
            "link": "Product Link",
        },
    },
    {
        "name": "Blinkit",
        "file": "blinkit_household_data.csv",
        "color": "#f59e0b",
        "logo": "BL",
        "columns": {
            "name": "Product Name",
            "qty": "Quantity / Weight / Volume",
            "price": "Current Price",
            "status": "Stock Availability Status",
            "image": "Product Image URL",
            "link": "Product Link",
        },
    },
    {
        "name": "Zepto",
        "file": "zepto_household_data.csv",
        "color": "#8b5cf6",
        "logo": "ZP",
        "columns": {
            "name": "Product Name",
            "qty": "Quantity / Weight / Volume",
            "price": "Current Price",
            "status": "Stock Availability Status",
            "image": "Product Image URL",
            "link": "Product Link",
        },
    },
    {
        "name": "Swiggy",
        "file": "swiggy_household_data.csv",
        "color": "#f97316",
        "logo": "SW",
        "columns": {
            "name": "Product Name",
            "qty": "Quantity / Weight / Volume",
            "price": "Current Price",
            "status": "Stock Availability Status",
            "image": "Product Image URL",
            "link": "Product Link",
        },
    },
]

QUICK_COMMERCE_FILE = "quick_commerce_comparison.csv"


def _parse_price(raw: str) -> Optional[float]:
    """Extract numeric price from strings like '₹89', 'Rs.60', '79.2', 'N/A'."""
    if not raw or raw.strip() in ("N/A", "", "-"):
        return None
    cleaned = re.sub(r"[^\d.]", "", raw.replace(",", ""))
    try:
        return float(cleaned)
    except ValueError:
        return None


def _load_platform_data(config: dict) -> List[dict]:
    filepath = os.path.join(DATA_DIR, config["file"])
    if not os.path.exists(filepath):
        logger.warning("Data file not found: %s", filepath)
        return []

    items = []
    cols = config["columns"]
    try:
        with open(filepath, encoding="utf-8", errors="replace") as f:
            reader = csv.DictReader(f)
            for row in reader:
                name = (row.get(cols["name"]) or "").strip()
                if not name:
                    continue
                price_raw = (row.get(cols["price"]) or "").strip()
                price = _parse_price(price_raw)
                status = (row.get(cols["status"]) or "").strip()
                items.append({
                    "name": name,
                    "qty": (row.get(cols["qty"]) or "").strip(),
                    "price": price,
                    "priceRaw": price_raw,
                    "inStock": "in stock" in status.lower(),
                    "image": (row.get(cols["image"]) or "").strip(),
                    "link": (row.get(cols["link"]) or "").strip(),
                    "platform": config["name"],
                    "platformColor": config["color"],
                    "platformLogo": config["logo"],
                })
    except Exception as exc:
        logger.error("Error reading %s: %s", filepath, exc)
    return items


def _load_quick_commerce_comparison() -> List[dict]:
    filepath = os.path.join(DATA_DIR, QUICK_COMMERCE_FILE)
    if not os.path.exists(filepath):
        return []

    rows = []
    try:
        with open(filepath, encoding="utf-8", errors="replace") as f:
            reader = csv.DictReader(f)
            for row in reader:
                orig = (row.get("Original Product Name") or "").strip()
                if not orig:
                    continue

                blinkit_price = _parse_price(row.get("Blinkit Price", ""))
                zepto_price = _parse_price(row.get("Zepto Price", ""))
                swiggy_price = _parse_price(row.get("Swiggy Price", ""))

                rows.append({
                    "originalName": orig,
                    "blinkit": {
                        "name": (row.get("Blinkit Product Name") or "N/A").strip(),
                        "price": blinkit_price,
                        "priceRaw": (row.get("Blinkit Price") or "N/A").strip(),
                        "qty": (row.get("Blinkit Quantity") or "N/A").strip(),
                        "link": (row.get("Blinkit Link") or "").strip(),
                        "inStock": (row.get("Blinkit Status") or "").lower() == "in stock",
                    },
                    "zepto": {
                        "name": (row.get("Zepto Product Name") or "N/A").strip(),
                        "price": zepto_price,
                        "priceRaw": (row.get("Zepto Price") or "N/A").strip(),
                        "qty": (row.get("Zepto Quantity") or "N/A").strip(),
                        "link": (row.get("Zepto Link") or "").strip(),
                        "inStock": (row.get("Zepto Status") or "").lower() == "in stock",
                    },
                    "swiggy": {
                        "name": (row.get("Swiggy Product Name") or "N/A").strip(),
                        "price": swiggy_price,
                        "priceRaw": (row.get("Swiggy Price") or "N/A").strip(),
                        "qty": (row.get("Swiggy Quantity") or "N/A").strip(),
                        "link": (row.get("Swiggy Link") or "").strip(),
                        "inStock": (row.get("Swiggy Status") or "").lower() == "in stock",
                    },
                })
    except Exception as exc:
        logger.error("Error reading quick_commerce_comparison.csv: %s", exc)
    return rows


def _get_platform_delivery_stats() -> dict:
    """Pull avg delivery rating per platform from user-submitted reviews."""
    pipeline = [
        {"$match": {"purchasePlatform": {"$ne": None}}},
        {"$group": {
            "_id": "$purchasePlatform",
            "avgDelivery": {"$avg": "$deliveryRating"},
            "avgOverall": {"$avg": "$rating"},
            "count": {"$sum": 1},
        }},
    ]
    results = list(reviews_col().aggregate(pipeline))
    return {
        r["_id"]: {
            "avgDelivery": round(r["avgDelivery"], 2) if r["avgDelivery"] else None,
            "avgOverall": round(r["avgOverall"], 2) if r["avgOverall"] else None,
            "reviewCount": r["count"],
        }
        for r in results
    }


# ---------------------------------------------------------------------------
# GET /compare/household
# ---------------------------------------------------------------------------
@router.get("/compare/household")
def get_household_comparison():
    """
    Returns:
    - platforms: list of platform metadata
    - comparison: list of products with prices across all platforms (from quick_commerce_comparison.csv)
    - allPlatformItems: all items per platform (flat list)
    - deliveryStats: aggregated delivery ratings from user reviews
    """
    quick_rows = _load_quick_commerce_comparison()

    # Load BigBasket separately (it's the "original" in the quick-commerce CSV)
    bb_items = _load_platform_data(PLATFORM_CONFIGS[0])  # BigBasket

    # Merge BigBasket prices into quick_rows
    bb_lookup = {item["name"].lower(): item for item in bb_items}
    for row in quick_rows:
        orig_lower = row["originalName"].lower()
        # Try to find BigBasket match
        bb_match = None
        for bb_name, bb_item in bb_lookup.items():
            # Simple contains match
            if orig_lower in bb_name or bb_name in orig_lower:
                bb_match = bb_item
                break
        row["bigbasket"] = {
            "name": bb_match["name"] if bb_match else row["originalName"],
            "price": bb_match["price"] if bb_match else None,
            "priceRaw": bb_match["priceRaw"] if bb_match else "N/A",
            "qty": bb_match["qty"] if bb_match else "N/A",
            "link": bb_match["link"] if bb_match else "",
            "image": bb_match["image"] if bb_match else "",
            "inStock": bb_match["inStock"] if bb_match else False,
        }

    delivery_stats = _get_platform_delivery_stats()

    platforms = [
        {
            "name": cfg["name"],
            "color": cfg["color"],
            "logo": cfg["logo"],
            "deliveryStats": delivery_stats.get(cfg["name"]),
        }
        for cfg in PLATFORM_CONFIGS
    ]

    return {
        "platforms": platforms,
        "comparison": quick_rows,
        "deliveryStats": delivery_stats,
    }


# ---------------------------------------------------------------------------
# GET /compare/optimize
# ---------------------------------------------------------------------------
@router.get("/compare/optimize")
def optimize_comparison(
    max_price: Optional[float] = Query(None, description="Maximum price filter"),
    min_delivery_rating: Optional[float] = Query(None, ge=1, le=5, description="Minimum delivery rating"),
    sort_by: str = Query("price", description="Sort by: price | delivery | rating"),
    in_stock_only: bool = Query(True, description="Only show in-stock items"),
):
    """
    Returns the best platform for each product based on the given filters.
    Uses prices from CSVs and delivery ratings from user reviews.
    """
    quick_rows = _load_quick_commerce_comparison()
    delivery_stats = _get_platform_delivery_stats()

    results = []
    for row in quick_rows:
        options = []

        for platform_key, platform_name in [
            ("blinkit", "Blinkit"),
            ("zepto", "Zepto"),
            ("swiggy", "Swiggy"),
        ]:
            p = row.get(platform_key, {})
            if in_stock_only and not p.get("inStock"):
                continue
            price = p.get("price")
            if price is None:
                continue
            if max_price is not None and price > max_price:
                continue

            p_stats = delivery_stats.get(platform_name, {})
            avg_delivery = p_stats.get("avgDelivery")
            if min_delivery_rating is not None and (avg_delivery is None or avg_delivery < min_delivery_rating):
                continue

            options.append({
                "platform": platform_name,
                "price": price,
                "priceRaw": p.get("priceRaw"),
                "qty": p.get("qty"),
                "link": p.get("link"),
                "inStock": p.get("inStock"),
                "avgDeliveryRating": avg_delivery,
                "avgOverallRating": p_stats.get("avgOverall"),
            })

        if not options:
            continue

        # Sort options
        if sort_by == "delivery":
            options.sort(key=lambda x: (x["avgDeliveryRating"] or 0), reverse=True)
        elif sort_by == "rating":
            options.sort(key=lambda x: (x["avgOverallRating"] or 0), reverse=True)
        else:  # price (default)
            options.sort(key=lambda x: x["price"])

        results.append({
            "productName": row["originalName"],
            "bestOption": options[0] if options else None,
            "allOptions": options,
        })

    return {"results": results, "filtersApplied": {
        "maxPrice": max_price,
        "minDeliveryRating": min_delivery_rating,
        "sortBy": sort_by,
        "inStockOnly": in_stock_only,
    }}
