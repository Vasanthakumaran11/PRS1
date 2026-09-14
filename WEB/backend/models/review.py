"""
models/review.py - Pydantic schemas for product reviews.
"""
from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


class ReviewCreate(BaseModel):
    productId: str
    rating: float = Field(..., ge=1.0, le=5.0)
    review: str = Field(..., min_length=1, max_length=2000)
    keyword: Optional[str] = None            # Overall: Super / Good / Average / Poor

    # Delivery experience
    deliveryRating: Optional[float] = Field(None, ge=1.0, le=5.0)
    deliveryKeyword: Optional[str] = None    # Fast / On Time / Late / Terrible

    # Price value
    priceRating: Optional[float] = Field(None, ge=1.0, le=5.0)
    priceKeyword: Optional[str] = None       # Excellent Value / Fair / Overpriced

    # Platform the user purchased from
    purchasePlatform: Optional[str] = None   # Amazon / Flipkart / Blinkit / Zepto / Swiggy / BigBasket / Other


class ReviewOut(BaseModel):
    reviewId: str
    productId: str
    customerId: str
    customerName: str
    rating: float
    review: str
    keyword: Optional[str] = None

    deliveryRating: Optional[float] = None
    deliveryKeyword: Optional[str] = None
    priceRating: Optional[float] = None
    priceKeyword: Optional[str] = None
    purchasePlatform: Optional[str] = None

    reviewedAt: Optional[datetime] = None
    timestamp: datetime


class ReviewUpdate(BaseModel):
    rating: float = Field(..., ge=1.0, le=5.0)
    review: str = Field(..., min_length=1, max_length=2000)
    keyword: Optional[str] = None
    deliveryRating: Optional[float] = Field(None, ge=1.0, le=5.0)
    deliveryKeyword: Optional[str] = None
    priceRating: Optional[float] = Field(None, ge=1.0, le=5.0)
    priceKeyword: Optional[str] = None
    purchasePlatform: Optional[str] = None
