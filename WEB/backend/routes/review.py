"""
routes/review.py - Review management routes.

POST /add-review                - Add a review (1 per user per product, JWT protected)
                                  48-hour cooldown: user cannot add a NEW review for the same
                                  product within 48 hours of their last submission.
GET  /reviews/{productId}       - Get all reviews for a product
PUT  /update-review/{reviewId}  - Edit own review (no cooldown on updates)
DELETE /delete-review/{reviewId}- Delete own review
GET  /platform-stats/{productId}- Aggregate reviews by purchasePlatform for a product
"""
import uuid
from datetime import datetime, timedelta

from fastapi import APIRouter, HTTPException, status, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

from database import reviews_col, products_col
from models.review import ReviewCreate, ReviewOut, ReviewUpdate
from routes.auth import get_current_customer

router = APIRouter(tags=["Reviews"])

REVIEW_COOLDOWN_HOURS = 48


def serialize_review(doc: dict) -> dict:
    doc.pop("_id", None)
    return doc


def _recalc_product_rating(product_id: str):
    """Recalculate avgRating and reviewCount on the product document."""
    all_reviews = list(reviews_col().find({"productId": product_id}))
    new_count = len(all_reviews)
    new_avg = round(sum(r["rating"] for r in all_reviews) / new_count, 2) if new_count > 0 else 0.0
    products_col().update_one(
        {"productId": product_id},
        {"$set": {
            "avgRating": new_avg,
            "rating": new_avg,
            "reviewCount": new_count,
            "lastUpdated": datetime.utcnow(),
        }}
    )
    return new_avg, new_count


# ---------------------------------------------------------------------------
# POST /add-review  (JWT Protected)
# ---------------------------------------------------------------------------
@router.post("/add-review", status_code=status.HTTP_201_CREATED)
def add_review(
    data: ReviewCreate,
    current_customer: dict = Depends(get_current_customer)
):
    customer_id = current_customer["customerId"]
    customer_name = current_customer["name"]

    # Ensure the product exists
    product = products_col().find_one({"productId": data.productId})
    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Product '{data.productId}' not found."
        )

    # One review per user per product (unique index enforces this)
    existing = reviews_col().find_one({
        "productId": data.productId,
        "customerId": customer_id
    })
    if existing:
        # Check 48-hour cooldown on the existing review
        reviewed_at = existing.get("reviewedAt") or existing.get("timestamp")
        if reviewed_at:
            cooldown_end = reviewed_at + timedelta(hours=REVIEW_COOLDOWN_HOURS)
            if datetime.utcnow() < cooldown_end:
                remaining = cooldown_end - datetime.utcnow()
                hours_left = int(remaining.total_seconds() // 3600)
                mins_left = int((remaining.total_seconds() % 3600) // 60)
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=f"You can review this product again in {hours_left}h {mins_left}m.",
                    headers={"X-Cooldown-Remaining": str(int(remaining.total_seconds()))},
                )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You have already submitted a review for this product."
        )

    # Insert the review
    now = datetime.utcnow()
    review_id = str(uuid.uuid4())
    review_doc = {
        "reviewId": review_id,
        "productId": data.productId,
        "customerId": customer_id,
        "customerName": customer_name,
        "rating": data.rating,
        "review": data.review,
        "keyword": data.keyword,
        "deliveryRating": data.deliveryRating,
        "deliveryKeyword": data.deliveryKeyword,
        "priceRating": data.priceRating,
        "priceKeyword": data.priceKeyword,
        "purchasePlatform": data.purchasePlatform,
        "reviewedAt": now,
        "timestamp": now,
    }
    reviews_col().insert_one(review_doc)

    new_avg, new_count = _recalc_product_rating(data.productId)

    return {
        "message": "Review submitted successfully.",
        "reviewId": review_id,
        "newAvgRating": new_avg,
        "reviewCount": new_count,
    }


# ---------------------------------------------------------------------------
# GET /reviews/{productId}
# ---------------------------------------------------------------------------
@router.get("/reviews/{productId}")
def get_reviews(productId: str):
    reviews = list(
        reviews_col()
        .find({"productId": productId})
        .sort("timestamp", -1)
    )
    return [serialize_review(r) for r in reviews]


# ---------------------------------------------------------------------------
# PUT /update-review/{reviewId} (JWT Protected) — No cooldown on updates
# ---------------------------------------------------------------------------
@router.put("/update-review/{reviewId}", status_code=status.HTTP_200_OK)
def update_review(
    reviewId: str,
    data: ReviewUpdate,
    current_customer: dict = Depends(get_current_customer)
):
    customer_id = current_customer["customerId"]

    review = reviews_col().find_one({"reviewId": reviewId})
    if not review:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Review not found.")

    if review["customerId"] != customer_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You are not authorized to edit this review.")

    reviews_col().update_one(
        {"reviewId": reviewId},
        {"$set": {
            "rating": data.rating,
            "review": data.review,
            "keyword": data.keyword,
            "deliveryRating": data.deliveryRating,
            "deliveryKeyword": data.deliveryKeyword,
            "priceRating": data.priceRating,
            "priceKeyword": data.priceKeyword,
            "purchasePlatform": data.purchasePlatform,
            "timestamp": datetime.utcnow(),
            # Note: reviewedAt is NOT updated on edits — cooldown is only for new reviews
        }}
    )

    new_avg, new_count = _recalc_product_rating(review["productId"])

    return {
        "message": "Review updated successfully.",
        "newAvgRating": new_avg,
        "reviewCount": new_count,
    }


# ---------------------------------------------------------------------------
# DELETE /delete-review/{reviewId} (JWT Protected)
# ---------------------------------------------------------------------------
@router.delete("/delete-review/{reviewId}", status_code=status.HTTP_200_OK)
def delete_review(
    reviewId: str,
    current_customer: dict = Depends(get_current_customer)
):
    customer_id = current_customer["customerId"]

    review = reviews_col().find_one({"reviewId": reviewId})
    if not review:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Review not found.")

    if review["customerId"] != customer_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You are not authorized to delete this review.")

    reviews_col().delete_one({"reviewId": reviewId})

    new_avg, new_count = _recalc_product_rating(review["productId"])

    return {
        "message": "Review deleted successfully.",
        "newAvgRating": new_avg,
        "reviewCount": new_count,
    }


# ---------------------------------------------------------------------------
# GET /platform-stats/{productId}
# Aggregate reviews by purchasePlatform to show which platform users prefer
# ---------------------------------------------------------------------------
@router.get("/platform-stats/{productId}")
def get_platform_stats(productId: str):
    reviews = list(reviews_col().find({"productId": productId}))

    stats = {}
    for r in reviews:
        platform = r.get("purchasePlatform") or "Other"
        if platform not in stats:
            stats[platform] = {
                "platform": platform,
                "reviewCount": 0,
                "totalRating": 0,
                "totalDeliveryRating": 0,
                "deliveryRatingCount": 0,
                "totalPriceRating": 0,
                "priceRatingCount": 0,
            }
        s = stats[platform]
        s["reviewCount"] += 1
        s["totalRating"] += r.get("rating", 0)
        if r.get("deliveryRating") is not None:
            s["totalDeliveryRating"] += r["deliveryRating"]
            s["deliveryRatingCount"] += 1
        if r.get("priceRating") is not None:
            s["totalPriceRating"] += r["priceRating"]
            s["priceRatingCount"] += 1

    result = []
    for platform, s in stats.items():
        avg_rating = round(s["totalRating"] / s["reviewCount"], 2) if s["reviewCount"] > 0 else 0
        avg_delivery = round(s["totalDeliveryRating"] / s["deliveryRatingCount"], 2) if s["deliveryRatingCount"] > 0 else None
        avg_price = round(s["totalPriceRating"] / s["priceRatingCount"], 2) if s["priceRatingCount"] > 0 else None
        result.append({
            "platform": platform,
            "reviewCount": s["reviewCount"],
            "avgRating": avg_rating,
            "avgDeliveryRating": avg_delivery,
            "avgPriceRating": avg_price,
        })

    # Sort by avgRating descending (best platform first)
    result.sort(key=lambda x: (x["avgRating"] or 0), reverse=True)
    return result
