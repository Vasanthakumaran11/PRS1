import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Star, ShoppingCart, X, CheckCircle, ThumbsUp, ChevronRight, Truck, DollarSign, Store, BarChart2 } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { productAPI, reviewAPI, cartAPI } from '../services/api';
import { getPlatformBadge, getProductDetailUrl } from '../utils/productUtils';
import { useAuth } from '../context/AuthContext';

const ProductDetailsPage = () => {
  const { productId } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated, openAuthModal } = useAuth();

  const [product, setProduct] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeImage, setActiveImage] = useState('');
  const [reviewViewMode, setReviewViewMode] = useState('summary');
  const [ratingInput, setRatingInput] = useState(5);
  const [reviewKeyword, setReviewKeyword] = useState('');
  const [showDetailedReview, setShowDetailedReview] = useState(false);
  const [reviewText, setReviewText] = useState('');
  const [reviewFilter, setReviewFilter] = useState('All');
  const [selectedSize, setSelectedSize] = useState('');
  const [reviewSort, setReviewSort] = useState('newest');
  const [relatedProducts, setRelatedProducts] = useState([]);

  // Delivery / Price / Platform fields for new review
  const [deliveryRating, setDeliveryRating] = useState(0);
  const [deliveryKeyword, setDeliveryKeyword] = useState('');
  const [priceRating, setPriceRating] = useState(0);
  const [priceKeyword, setPriceKeyword] = useState('');
  const [purchasePlatform, setPurchasePlatform] = useState('');

  // Platform stats from reviews
  const [platformStats, setPlatformStats] = useState([]);

  // Cooldown state
  const [cooldownMessage, setCooldownMessage] = useState('');
  
  // Auth & Review Edit/Delete states
  const customerId = localStorage.getItem('customerId');
  const [editingReviewId, setEditingReviewId] = useState(null);
  const [editRating, setEditRating] = useState(5);
  const [editKeyword, setEditKeyword] = useState('');
  const [editText, setEditText] = useState('');
  const [showEditDetailed, setShowEditDetailed] = useState(false);
  
  useEffect(() => {
    const fetchProductData = async () => {
      try {
        setIsLoading(true);
        const [prodRes, revRes] = await Promise.all([
          productAPI.getById(productId),
          reviewAPI.getByProduct(productId)
        ]);
        const fetchedProduct = prodRes.data;
        setProduct(fetchedProduct);
        setReviews(revRes.data);
        setActiveImage(fetchedProduct.image);

        // Load platform stats (aggregated from reviews)
        try {
          const statsRes = await reviewAPI.getPlatformStats(productId);
          setPlatformStats(statsRes.data || []);
        } catch (_) { /* ignore */ }

        // Fetch related products from same category, excluding current product
        if (fetchedProduct.category) {
          try {
            const relRes = await productAPI.getByCategory(fetchedProduct.category);
            const filteredRel = (relRes.data || [])
              .filter(p => p.productId !== fetchedProduct.productId)
              .slice(0, 4);
            setRelatedProducts(filteredRel);
          } catch (relErr) {
            console.error('Error loading related products:', relErr);
            setRelatedProducts([]);
          }
        }
      } catch (error) {
        console.error('Error fetching product details:', error);
        toast.error('Failed to load product details.');
      } finally {
        setIsLoading(false);
      }
    };
    fetchProductData();
  }, [productId]);

  const handleEditClick = (review) => {
    setEditingReviewId(review.reviewId);
    setEditRating(review.rating);
    setEditKeyword(review.keyword || '');
    setEditText(review.review || '');
    setShowEditDetailed(!!review.review && review.review !== review.keyword);
  };

  const handleEditSubmit = async (e, reviewId) => {
    e.preventDefault();
    if (!editKeyword && !showEditDetailed) {
      toast.error('Please select a quick response or write a detailed review.');
      return;
    }
    if (showEditDetailed && !editText.trim()) {
      toast.error('Please enter a detailed review.');
      return;
    }

    try {
      await reviewAPI.updateReview(reviewId, {
        rating: editRating,
        review: showEditDetailed ? editText : editKeyword,
        keyword: editKeyword || null
      });

      toast.success('Review updated successfully!');
      setEditingReviewId(null);
      
      // Refresh details
      const [prodRes, revRes] = await Promise.all([
        productAPI.getById(productId),
        reviewAPI.getByProduct(productId)
      ]);
      setProduct(prodRes.data);
      setReviews(revRes.data);
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to update review.");
    }
  };

  const handleDeleteClick = async (reviewId) => {
    if (!window.confirm("Are you sure you want to delete your review?")) return;
    try {
      await reviewAPI.deleteReview(reviewId);
      toast.success("Review deleted successfully!");
      
      // Refresh details
      const [prodRes, revRes] = await Promise.all([
        productAPI.getById(productId),
        reviewAPI.getByProduct(productId)
      ]);
      setProduct(prodRes.data);
      setReviews(revRes.data);
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to delete review.");
    }
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!reviewKeyword && !showDetailedReview) {
      toast.error('Please select a quick response or write a detailed review.');
      return;
    }
    if (showDetailedReview && !reviewText.trim()) {
      toast.error('Please enter a detailed review.');
      return;
    }

    setCooldownMessage('');
    try {
      await reviewAPI.addReview({
        productId,
        rating: ratingInput,
        review: showDetailedReview ? reviewText : reviewKeyword,
        keyword: reviewKeyword || null,
        deliveryRating: deliveryRating || null,
        deliveryKeyword: deliveryKeyword || null,
        priceRating: priceRating || null,
        priceKeyword: priceKeyword || null,
        purchasePlatform: purchasePlatform || null,
      });

      toast.success('Review Submitted Successfully!');

      const [prodRes, revRes, statsRes] = await Promise.all([
        productAPI.getById(productId),
        reviewAPI.getByProduct(productId),
        reviewAPI.getPlatformStats(productId),
      ]);
      setProduct(prodRes.data);
      setReviews(revRes.data);
      setPlatformStats(statsRes.data || []);

      setReviewText('');
      setReviewKeyword('');
      setShowDetailedReview(false);
      setRatingInput(5);
      setDeliveryRating(0);
      setDeliveryKeyword('');
      setPriceRating(0);
      setPriceKeyword('');
      setPurchasePlatform('');
      setReviewViewMode('read');
    } catch (error) {
      const detail = error.response?.data?.detail || 'Failed to submit review.';
      if (error.response?.status === 429) {
        setCooldownMessage(detail);
        toast.error(detail);
      } else {
        toast.error(detail);
      }
    }
  };

  const addToCart = async () => {
    try {
      await cartAPI.add({ productId: product.productId });
      window.dispatchEvent(new Event('cartUpdated'));
      toast.success(product.name);
    } catch (error) {
      toast.error("Failed to add to cart. Are you logged in?");
    }
  };

  if (isLoading) {
    return <div className="pt-24 text-center min-h-screen">Loading Product Details...</div>;
  }

  if (!product) {
    return <div className="pt-24 text-center min-h-screen">Product Not Found</div>;
  }

  // Related products logic fetched by category

  const filteredReviews = reviewFilter === 'All' ? reviews : reviews.filter(r => r.rating === parseInt(reviewFilter));

  const sortedReviews = [...filteredReviews].sort((a, b) => {
    if (reviewSort === 'highest') {
      return b.rating - a.rating;
    } else if (reviewSort === 'lowest') {
      return a.rating - b.rating;
    } else {
      // newest
      return new Date(b.timestamp || b.createdAt) - new Date(a.timestamp || a.createdAt);
    }
  });

  // Dynamic Histogram Data
  const totalReviews = reviews.length;
  const histogram = [5, 4, 3, 2, 1].map(stars => {
    const count = reviews.filter(r => r.rating === stars).length;
    const pct = totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0;
    return { stars, pct };
  });

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 pt-20 pb-36">
      
      {/* Breadcrumbs */}
      <div className="bg-white dark:bg-gray-800 border-b border-gray-100 dark:border-gray-700 mb-6 py-3">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-sm text-gray-500 dark:text-gray-400 flex items-center gap-2">
          <Link to="/" className="hover:text-teal-600 transition">Home</Link>
          <ChevronRight className="w-4 h-4" />
          <Link to={`/category/${product.category}`} className="hover:text-teal-600 transition capitalize">{product.category}</Link>
          <ChevronRight className="w-4 h-4" />
          <span className="text-gray-900 dark:text-gray-100 font-medium">{product.name}</span>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Top Section */}
        <div className="flex flex-col md:flex-row gap-12 bg-white dark:bg-gray-800 rounded-2xl p-6 lg:p-8 shadow-[0_2px_8px_-2px_rgba(0,0,0,0.05)] border border-gray-100 dark:border-gray-700 mb-8">
          
          {/* Left: Images */}
          <div className="w-full md:w-1/2 flex flex-col">
            <div className="relative aspect-square rounded-2xl overflow-hidden bg-white dark:bg-gray-950 shadow-sm mb-4 border border-gray-100 dark:border-gray-800 p-6 flex items-center justify-center group">
              <img 
                src={activeImage} 
                alt={product.name} 
                className="w-full h-full object-contain origin-center group-hover:scale-105 transition-transform duration-500 cursor-zoom-in"
              />
            </div>
            {/* Thumbnails */}
            <div className="flex gap-4 overflow-x-auto pb-2 no-scrollbar">
              <button 
                onClick={() => setActiveImage(product.image)}
                className={`w-20 h-20 sm:w-24 sm:h-24 flex-shrink-0 rounded-xl overflow-hidden border-2 transition-all ${activeImage === product.image ? 'border-teal-700 shadow-md ring-2 ring-teal-100' : 'border-gray-200 dark:border-gray-700 opacity-70 hover:opacity-100 hover:border-teal-300'}`}
              >
                <img src={product.image} className="w-full h-full object-cover" />
              </button>
              {product.thumbnails && product.thumbnails.length > 0 && product.thumbnails.map((thumb, idx) => (
                <button 
                  key={idx}
                  onClick={() => setActiveImage(thumb)}
                  className={`w-20 h-20 sm:w-24 sm:h-24 flex-shrink-0 rounded-xl overflow-hidden border-2 transition-all ${activeImage === thumb ? 'border-teal-700 shadow-md ring-2 ring-teal-100' : 'border-gray-200 dark:border-gray-700 opacity-70 hover:opacity-100 hover:border-teal-300'}`}
                >
                  <img src={thumb} alt={`Thumbnail ${idx}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          </div>

          {/* Right: Details */}
          <div className="w-full md:w-1/2 flex flex-col justify-start">
            <span className="text-sm text-gray-500 dark:text-gray-400 uppercase tracking-widest font-semibold mb-2">{product.category}</span>
            <h1 className="text-3xl lg:text-4xl font-extrabold text-gray-900 dark:text-gray-100 mb-3">{product.name}</h1>
            
            <div className="flex items-center mb-6 border-b border-gray-100 dark:border-gray-700 pb-6">
              <div className="flex text-yellow-400 mr-2">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className={`w-5 h-5 ${i < Math.floor(product.rating || 0) ? 'fill-current' : 'text-gray-300'}`} />
                ))}
              </div>
              <span className="text-lg font-medium text-teal-700">{product.rating || '0'}</span>
              <span className="mx-2 text-gray-300">|</span>
              <a href="#reviews" className="text-gray-500 dark:text-gray-400 hover:text-teal-700 cursor-pointer underline underline-offset-4">{(product.reviewsCount || product.reviewCount || 0)?.toLocaleString()} ratings</a>
            </div>

            <div className="text-5xl font-black text-gray-900 dark:text-gray-100 mb-8 inline-flex items-baseline gap-2 tabular-nums tracking-tight">
              ₹{Math.round(product.platforms?.amazon?.price || product.price_amazon || product.price_flipkart || 0).toLocaleString('en-IN')}
              {getPlatformBadge(product.productId)}
              {product.mrp && Math.round(product.mrp) > Math.round(product.platforms?.amazon?.price || product.price_amazon || product.price_flipkart || 0) && (
                <span className="text-2xl text-gray-400 dark:text-gray-500 line-through ml-3 font-normal">
                  ₹{Math.round(product.mrp).toLocaleString('en-IN')}
                </span>
              )}
              <span className="text-lg text-green-600 font-bold uppercase tracking-normal ml-3">
                {product.availability || 'In Stock'}
              </span>
            </div>

            <p className="text-gray-600 dark:text-gray-400 text-lg leading-relaxed mb-6">{product.description || 'No description available'}</p>
            
            {product.category === 'fashion' && product.available_sizes && (
              <div className="mb-6 animate-in fade-in duration-300">
                <h3 className="font-bold text-gray-900 dark:text-gray-100 mb-2 text-sm uppercase tracking-wider">Select Size</h3>
                <div className="flex gap-2.5">
                  {product.available_sizes.split(',').map((size) => {
                    const s = size.strip ? size.strip() : size.trim();
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSelectedSize(s)}
                        className={`w-12 h-12 flex items-center justify-center rounded-xl border-2 font-bold transition-all ${selectedSize === s ? 'border-teal-700 bg-teal-50 text-teal-700 dark:border-teal-500 dark:bg-teal-950/30 dark:text-teal-400 shadow-sm' : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:border-gray-300 dark:hover:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-900'}`}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="bg-gray-50 dark:bg-gray-900 rounded-2xl p-6 border border-gray-100 dark:border-gray-700 mb-8">
              <h3 className="font-semibold text-gray-900 dark:text-gray-100 mb-2">Platform Decision Suggestion</h3>
              <p className="text-gray-600 dark:text-gray-400 text-sm mb-4">Add this item to your cart to get the best platform and price suggestions tailored to your budget!</p>
              <div className="flex flex-wrap gap-3">
                <button
                    onClick={addToCart}
                    className="px-8 py-4 bg-yellow-400 text-gray-900 dark:text-gray-100 rounded-xl font-bold hover:bg-yellow-500 transition-colors shadow-sm flex items-center justify-center"
                  >
                  <ShoppingCart className="w-5 h-5 mr-2" /> Add to Cart
                </button>
                <Link
                  to={`/compare?product=${encodeURIComponent(product.name)}&productId=${product.productId}`}
                  className="px-8 py-4 bg-gradient-to-r from-teal-600 to-teal-700 text-white rounded-xl font-bold hover:from-teal-700 hover:to-teal-800 transition-all shadow-sm flex items-center justify-center gap-2"
                >
                  <BarChart2 className="w-5 h-5" /> Compare Platforms
                </Link>
              </div>

              {/* Platform stats from user reviews */}
              {platformStats.length > 0 && (
                <div className="mt-5 pt-5 border-t border-gray-200 dark:border-gray-700">
                  <p className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-3">Based on buyer reviews</p>
                  <div className="flex flex-wrap gap-2">
                    {platformStats.slice(0, 4).map((ps) => (
                      <div key={ps.platform} className="flex items-center gap-1.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-1.5 text-xs">
                        <Store className="w-3 h-3 text-teal-600" />
                        <span className="font-bold text-gray-800 dark:text-gray-200">{ps.platform}</span>
                        <span className="text-yellow-500 font-bold">★ {ps.avgRating}</span>
                        {ps.avgDeliveryRating && <span className="text-teal-600 font-semibold"><Truck className="w-2.5 h-2.5 inline" /> {ps.avgDeliveryRating}</span>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Specifications Section */}
            <h3 className="font-bold text-gray-900 dark:text-gray-100 text-xl mb-4">Specifications</h3>
            <div className="border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden text-sm">
              <div className="flex border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900">
                <div className="w-1/3 p-3 font-semibold text-gray-700 dark:text-gray-300 border-r border-gray-200 dark:border-gray-700">Brand</div>
                <div className="w-2/3 p-3 text-gray-600 dark:text-gray-400">{product.brand || 'PremiumMaker'}</div>
              </div>
              <div className="flex border-b border-gray-200 dark:border-gray-700">
                <div className="w-1/3 p-3 font-semibold text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-gray-900 border-r border-gray-200 dark:border-gray-700">Model Name</div>
                <div className="w-2/3 p-3 text-gray-600 dark:text-gray-400">{product.name}</div>
              </div>
              <div className="flex border-b border-gray-200 dark:border-gray-700">
                <div className="w-1/3 p-3 font-semibold text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-gray-900 border-r border-gray-200 dark:border-gray-700">Source Store</div>
                <div className="w-2/3 p-3 text-gray-600 dark:text-gray-400">
                  {product.source_url ? (
                    <a href={product.detail_link} target="_blank" rel="noopener noreferrer" className="text-teal-700 dark:text-teal-400 hover:underline">
                      {new URL(product.source_url).hostname.replace('www.', '')}
                    </a>
                  ) : 'Local Store'}
                </div>
              </div>
              {product.available_sizes && (
                <div className="flex border-b border-gray-200 dark:border-gray-700">
                  <div className="w-1/3 p-3 font-semibold text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-gray-900 border-r border-gray-200 dark:border-gray-700">Available Sizes</div>
                  <div className="w-2/3 p-3 text-gray-600 dark:text-gray-400">{product.available_sizes}</div>
                </div>
              )}
              <div className="flex">
                <div className="w-1/3 p-3 font-semibold text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-gray-900 border-r border-gray-200 dark:border-gray-700">Availability</div>
                <div className="w-2/3 p-3 text-gray-600 dark:text-gray-400">{product.availability || 'In Stock'}</div>
              </div>
            </div>

          </div>
        </div>

        {/* Full Width Division */}
        <hr className="my-12 border-t border-gray-200 dark:border-gray-800" />

        {/* Reviews Section */}
        {/* Reviews Section */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 lg:p-10 shadow-[0_2px_8px_-2px_rgba(0,0,0,0.05)] border border-gray-100 dark:border-gray-700 mb-8" id="reviews">
          
          {/* STATE: SUMMARY (Default View) */}
          {reviewViewMode === 'summary' && (
            <div className="max-w-2xl mx-auto flex flex-col items-center text-center animate-in fade-in duration-300">
              <h2 className="text-3xl font-black text-gray-900 dark:text-gray-100 mb-3">Customer Reviews</h2>
              <p className="text-gray-500 dark:text-gray-400 mb-8 max-w-md leading-relaxed">Honest feedback from verified purchasers to help you make the best decision for your needs.</p>
              
              <div className="flex flex-col items-center mb-10 bg-gray-50 dark:bg-gray-900 w-full py-10 rounded-3xl border border-gray-100 dark:border-gray-700/80 shadow-inner">
                <div className="flex items-center mb-2">
                  <Star className="w-12 h-12 fill-current text-yellow-400 mr-4 drop-shadow-sm" />
                  <span className="text-6xl font-black text-gray-900 dark:text-gray-100 tracking-tighter">{product.rating || '0'}</span>
                </div>
                <p className="text-gray-500 dark:text-gray-400 font-bold mb-1">out of 5.0</p>
                <p className="text-sm font-semibold text-gray-400 dark:text-gray-500 mt-2">{(product.reviewsCount || product.reviewCount || 0)?.toLocaleString()} global ratings</p>
                
                {/* Visual Histogram */}
                <div className="w-full max-w-sm mt-8 space-y-3.5 px-6">
                  {histogram.map((row) => (
                    <div key={row.stars} className="flex items-center text-sm font-bold">
                      <span className="text-gray-700 dark:text-gray-300 w-12">{row.stars} star</span>
                      <div className="flex-1 mx-4 bg-gray-200 dark:bg-gray-700 h-2.5 rounded-full overflow-hidden shadow-inner">
                        <div className="bg-yellow-400 h-full rounded-full transition-all duration-1000" style={{width: `${row.pct}%`}}></div>
                      </div>
                      <span className="text-gray-500 dark:text-gray-400 w-10 text-right">{row.pct}%</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-4 w-full justify-center">
                <button
                  onClick={() => {
                    if (!isAuthenticated) {
                      openAuthModal('Sign in to write a review.');
                      return;
                    }
                    setReviewViewMode('write');
                  }}
                  className="px-8 py-4 bg-teal-700 text-white font-bold rounded-xl hover:bg-teal-800 dark:bg-teal-700 dark:text-white dark:hover:bg-teal-800 transition-all shadow-md text-lg"
                >
                  Write a Review
                </button>
                <button 
                  onClick={() => setReviewViewMode('read')}
                  className="px-8 py-4 bg-white dark:bg-gray-800 text-teal-700 dark:text-gray-100 border-2 border-teal-700 dark:border-gray-600 font-bold rounded-xl hover:bg-slate-50 dark:hover:bg-gray-700 transition-all text-lg"
                >
                  Read All Reviews ({filteredReviews.length})
                </button>
              </div>
            </div>
          )}

          {/* STATE: WRITE REVIEW */}
          {reviewViewMode === 'write' && (
            <div className="w-full lg:w-3/4 max-w-3xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-300">
               <div className="flex justify-between items-center mb-8 border-b border-gray-100 dark:border-gray-700 pb-5">
                 <div>
                   <h3 className="text-2xl font-black text-gray-900 dark:text-gray-100">Contribute your feedback</h3>
                   <p className="text-gray-500 dark:text-gray-400 mt-1">Your honesty helps thousands of users make better choices.</p>
                 </div>
                 <button onClick={() => setReviewViewMode('summary')} className="text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 p-2.5 rounded-full">
                    <X className="w-5 h-5" />
                 </button>
               </div>
               
               <form onSubmit={handleReviewSubmit} className="space-y-8">
                  {/* Step 1: Star Rating */}
                  <div className="bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700/80 p-6 sm:p-8 rounded-2xl shadow-sm">
                    <label className="block text-base font-bold text-gray-900 dark:text-gray-100 mb-4">1. Rate your overall experience</label>
                    <div className="flex gap-2.5">
                      {[1,2,3,4,5].map(star => (
                        <button 
                          type="button" 
                          key={star} 
                          onClick={() => setRatingInput(star)}
                          className={`p-1.5 transition-transform hover:scale-110 ${ratingInput >= star ? 'text-yellow-400 drop-shadow-sm' : 'text-gray-300 dark:text-gray-700'}`}
                        >
                          <Star className="w-10 h-10 fill-current" />
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Step 2: Keyword */}
                  <div className="bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700/80 p-6 sm:p-8 rounded-2xl shadow-sm">
                    <label className="block text-base font-bold text-gray-900 dark:text-gray-100 mb-4">2. Choose a quick response summarizing your thoughts</label>
                    <div className="flex flex-wrap gap-3">
                      {['Super', 'Good', 'Average', 'Poor'].map(kw => (
                        <button
                          type="button"
                          key={kw}
                          onClick={() => setReviewKeyword(kw)}
                          className={`px-8 py-3 rounded-full border-2 text-base font-bold transition-all ${reviewKeyword === kw ? 'bg-teal-700 text-white border-teal-700 shadow-md scale-105' : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-600 hover:border-gray-300 dark:hover:border-gray-500 hover:bg-gray-50 dark:hover:bg-gray-700'}`}
                        >
                          {kw}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Step 3: Delivery Experience */}
                  <div className="bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700/80 p-6 sm:p-8 rounded-2xl shadow-sm">
                    <label className="flex items-center gap-2 text-base font-bold text-gray-900 dark:text-gray-100 mb-4">
                      <Truck className="w-5 h-5 text-teal-600" /> 3. Delivery Experience <span className="text-xs font-normal text-gray-400">(optional)</span>
                    </label>
                    <div className="flex gap-2.5 mb-4">
                      {[1,2,3,4,5].map(star => (
                        <button
                          type="button"
                          key={star}
                          onClick={() => setDeliveryRating(star)}
                          className={`p-1 transition-transform hover:scale-110 ${deliveryRating >= star ? 'text-blue-400 drop-shadow-sm' : 'text-gray-300 dark:text-gray-700'}`}
                        >
                          <Star className="w-8 h-8 fill-current" />
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {['Fast', 'On Time', 'Late', 'Terrible'].map(kw => (
                        <button
                          type="button"
                          key={kw}
                          onClick={() => setDeliveryKeyword(kw)}
                          className={`px-5 py-2 rounded-full border-2 text-sm font-bold transition-all ${deliveryKeyword === kw ? 'bg-blue-600 text-white border-blue-600 shadow-md' : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-600 hover:border-blue-300 hover:bg-blue-50 dark:hover:bg-gray-700'}`}
                        >
                          {kw}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Step 4: Price Rating */}
                  <div className="bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700/80 p-6 sm:p-8 rounded-2xl shadow-sm">
                    <label className="flex items-center gap-2 text-base font-bold text-gray-900 dark:text-gray-100 mb-4">
                      <DollarSign className="w-5 h-5 text-green-600" /> 4. Price / Value for Money <span className="text-xs font-normal text-gray-400">(optional)</span>
                    </label>
                    <div className="flex gap-2.5 mb-4">
                      {[1,2,3,4,5].map(star => (
                        <button
                          type="button"
                          key={star}
                          onClick={() => setPriceRating(star)}
                          className={`p-1 transition-transform hover:scale-110 ${priceRating >= star ? 'text-green-500 drop-shadow-sm' : 'text-gray-300 dark:text-gray-700'}`}
                        >
                          <Star className="w-8 h-8 fill-current" />
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {['Excellent Value', 'Fair', 'Overpriced'].map(kw => (
                        <button
                          type="button"
                          key={kw}
                          onClick={() => setPriceKeyword(kw)}
                          className={`px-5 py-2 rounded-full border-2 text-sm font-bold transition-all ${priceKeyword === kw ? 'bg-green-600 text-white border-green-600 shadow-md' : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-600 hover:border-green-300 hover:bg-green-50 dark:hover:bg-gray-700'}`}
                        >
                          {kw}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Step 5: Platform Purchased From */}
                  <div className="bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700/80 p-6 sm:p-8 rounded-2xl shadow-sm">
                    <label className="flex items-center gap-2 text-base font-bold text-gray-900 dark:text-gray-100 mb-4">
                      <Store className="w-5 h-5 text-purple-600" /> 5. Where did you buy this? <span className="text-xs font-normal text-gray-400">(optional)</span>
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { name: 'Amazon', color: 'bg-orange-500' },
                        { name: 'Flipkart', color: 'bg-blue-600' },
                        { name: 'Blinkit', color: 'bg-yellow-500' },
                        { name: 'Zepto', color: 'bg-purple-600' },
                        { name: 'Swiggy', color: 'bg-orange-500' },
                        { name: 'BigBasket', color: 'bg-green-600' },
                        { name: 'Reliance Digital', color: 'bg-red-600' },
                        { name: 'Other', color: 'bg-gray-500' },
                      ].map(({ name: pName, color }) => (
                        <button
                          type="button"
                          key={pName}
                          onClick={() => setPurchasePlatform(pName)}
                          className={`px-5 py-2 rounded-full border-2 text-sm font-bold transition-all ${
                            purchasePlatform === pName
                              ? `${color} text-white border-transparent shadow-md scale-105`
                              : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-600 hover:border-gray-300 hover:bg-gray-50'
                          }`}
                        >
                          {pName}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Step 6: Detailed Review */}
                  <div className="bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700/80 p-6 sm:p-8 rounded-2xl shadow-inner">
                    <label className="flex items-start sm:items-center cursor-pointer group mb-1">
                      <input 
                        type="checkbox" 
                        className="w-6 h-6 rounded border-gray-300 text-teal-700 focus:ring-teal-500 cursor-pointer mt-0.5 sm:mt-0 shadow-sm"
                        checked={showDetailedReview}
                        onChange={(e) => setShowDetailedReview(e.target.checked)}
                      />
                      <span className="ml-4 text-base font-bold text-gray-900 dark:text-gray-100 group-hover:text-teal-700 transition-colors">
                        I am ready to provide a detailed review in a sentence or paragraph.
                      </span>
                    </label>

                    {showDetailedReview && (
                      <div className="animate-in fade-in slide-in-from-top-2 duration-300 mt-6">
                        <textarea 
                          required={showDetailedReview}
                          value={reviewText}
                          onChange={(e) => setReviewText(e.target.value)}
                          rows="8" 
                          className="w-full bg-white dark:bg-gray-800 border-2 border-gray-200 dark:border-gray-600 rounded-xl px-5 py-5 focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none transition-all resize-none text-base text-gray-900 dark:text-gray-100 shadow-inner"
                          placeholder="Write your honest detailed review here. Be highly descriptive about what you liked or disliked."
                        />
                      </div>
                    )}
                  </div>

                  {cooldownMessage && (
                    <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl p-4 text-amber-700 dark:text-amber-400 text-sm font-semibold flex items-center gap-2">
                      ⏳ {cooldownMessage}
                    </div>
                  )}

                  <div className="flex gap-4 pt-4">
                    <button type="button" onClick={() => setReviewViewMode('summary')} className="px-8 py-4 bg-transparent border-2 border-gray-300 dark:border-gray-600 font-bold rounded-xl text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-900 transition-colors text-lg">
                      Cancel
                    </button>
                    <button type="submit" className="flex-1 py-4 bg-teal-700 text-white font-bold rounded-xl hover:bg-teal-800 transition-all shadow-md text-lg flex justify-center items-center">
                      Submit Review <CheckCircle className="ml-2 w-6 h-6" />
                    </button>
                  </div>
               </form>
            </div>
          )}

          {/* STATE: READ REVIEWS */}
          {reviewViewMode === 'read' && (
             <div className="w-full lg:w-4/5 max-w-4xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-300">
               
               <div className="flex justify-between items-center mb-10 border-b border-gray-100 dark:border-gray-700 pb-5">
                 <div className="flex items-center gap-5">
                   <button onClick={() => setReviewViewMode('summary')} className="text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white transition-colors bg-gray-100 dark:bg-gray-700/80 hover:bg-gray-200 dark:hover:bg-gray-600 p-3 rounded-full hidden sm:flex border border-gray-200 dark:border-gray-600 shadow-sm">
                      <ChevronRight className="w-6 h-6 rotate-180" />
                   </button>
                   <div>
                     <h3 className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-gray-100 tracking-tight">Customer Feedback</h3>
                     <p className="text-gray-500 dark:text-gray-400 mt-1">Read what others have to say.</p>
                   </div>
                 </div>
                 <button onClick={() => setReviewViewMode('write')} className="px-6 py-3 bg-teal-700 text-white font-bold rounded-xl hover:bg-teal-800 dark:bg-teal-700 dark:text-white dark:hover:bg-teal-800 transition-all shadow-md">
                    Add Review
                 </button>
               </div>

               {/* Review Filters */}
               <div className="flex flex-wrap items-center justify-between gap-4 mb-10 bg-gray-50 dark:bg-gray-900 p-4 rounded-2xl border border-gray-100 dark:border-gray-700">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-sm font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider pl-2 pr-1">Filter:</span>
                    {['All', '5', '4', '3', '2', '1'].map(val => (
                      <button 
                        key={val}
                        onClick={() => setReviewFilter(val)}
                        className={`px-6 py-2.5 rounded-full text-sm font-bold transition-all ${reviewFilter === val ? 'bg-teal-700 text-white dark:bg-gray-100 dark:text-gray-900 shadow-md' : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'}`}
                      >
                        {val === 'All' ? 'All Reviews' : `${val} Stars`}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 pl-2">
                    <span className="text-sm font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Sort:</span>
                    <select
                      value={reviewSort}
                      onChange={(e) => setReviewSort(e.target.value)}
                      className="bg-white dark:bg-gray-850 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 px-4 py-2.5 rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-teal-500"
                    >
                      <option value="newest">Newest First</option>
                      <option value="highest">Highest Rating</option>
                      <option value="lowest">Lowest Rating</option>
                    </select>
                  </div>
                </div>

               <div className="space-y-6">
                 {sortedReviews.length > 0 ? sortedReviews.map((review, idx) => (
                    <div key={review.reviewId || review.customerId || `review-${idx}`} className="bg-white dark:bg-gray-800 border-2 border-gray-100 dark:border-gray-700/80 p-8 rounded-3xl block w-full transition-shadow hover:shadow-md">
                      {editingReviewId === review.reviewId ? (
                        <form onSubmit={(e) => handleEditSubmit(e, review.reviewId)} className="space-y-6 animate-in fade-in duration-200">
                          <div className="flex justify-between items-center pb-3 border-b border-gray-100 dark:border-gray-750">
                            <h4 className="font-bold text-lg text-gray-900 dark:text-gray-100">Edit your review</h4>
                            <button 
                              type="button" 
                              onClick={() => setEditingReviewId(null)}
                              className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 bg-gray-100 dark:bg-gray-700 p-1.5 rounded-full"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                          
                          {/* Rating selection */}
                          <div>
                            <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">Rating</label>
                            <div className="flex gap-2.5">
                              {[1,2,3,4,5].map(star => (
                                <button 
                                  type="button" 
                                  key={star} 
                                  onClick={() => setEditRating(star)}
                                  className={`p-1.5 transition-transform hover:scale-110 ${editRating >= star ? 'text-yellow-400' : 'text-gray-300 dark:text-gray-700'}`}
                                >
                                  <Star className="w-8 h-8 fill-current" />
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Keyword Selection */}
                          <div>
                            <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">Quick response</label>
                            <div className="flex flex-wrap gap-2">
                              {['Super', 'Good', 'Average', 'Poor'].map(kw => (
                                <button
                                  type="button"
                                  key={kw}
                                  onClick={() => setEditKeyword(kw)}
                                  className={`px-4 py-2 rounded-full border text-sm font-semibold transition-all ${editKeyword === kw ? 'bg-teal-700 text-white border-teal-700 shadow-sm' : 'bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-gray-300 hover:bg-gray-50'}`}
                                >
                                  {kw}
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Detailed review checkbox */}
                          <div className="bg-gray-50 dark:bg-gray-900/50 p-4 rounded-xl border border-gray-100 dark:border-gray-700">
                            <label className="flex items-center cursor-pointer select-none">
                              <input 
                                type="checkbox" 
                                className="w-5 h-5 rounded border-gray-300 text-teal-700 focus:ring-teal-500 cursor-pointer shadow-sm"
                                checked={showEditDetailed}
                                onChange={(e) => setShowEditDetailed(e.target.checked)}
                              />
                              <span className="ml-3 text-sm font-bold text-gray-900 dark:text-gray-150">
                                Provide a detailed review
                              </span>
                            </label>
                            
                            {showEditDetailed && (
                              <div className="mt-4 animate-in fade-in duration-200">
                                <textarea 
                                  required={showEditDetailed}
                                  value={editText}
                                  onChange={(e) => setEditText(e.target.value)}
                                  rows="4" 
                                  className="w-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg px-4 py-3 outline-none text-sm text-gray-900 dark:text-gray-100 shadow-inner"
                                  placeholder="Edit your detailed review..."
                                />
                              </div>
                            )}
                          </div>

                          <div className="flex gap-3">
                            <button 
                              type="button" 
                              onClick={() => setEditingReviewId(null)}
                              className="px-5 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg text-sm font-bold text-gray-700 dark:text-gray-350 hover:bg-gray-50"
                            >
                              Cancel
                            </button>
                            <button 
                              type="submit" 
                              className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-sm font-bold shadow-sm"
                            >
                              Save Changes
                            </button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="flex items-center justify-between mb-5">
                            <div className="flex items-center">
                              <div className="w-14 h-14 rounded-full bg-gradient-to-tr from-gray-200 to-gray-300 dark:from-gray-700 dark:to-gray-600 flex items-center justify-center text-gray-600 dark:text-gray-300 font-black text-xl mr-5 object-cover shadow-sm border-2 border-white dark:border-gray-800 relative z-0">
                                {(review.customerName || 'U')?.charAt(0).toUpperCase()}
                                <div className="absolute -bottom-1 -right-1 bg-green-500 rounded-full w-4 h-4 border-2 border-white dark:border-gray-800 z-10"></div>
                              </div>
                              <div>
                                <h4 className="font-bold text-gray-900 dark:text-gray-100 text-lg leading-tight">{review.customerName || 'Anonymous User'}</h4>
                                <p className="text-sm font-semibold text-gray-400 mt-1">Reviewed on {new Date(review.timestamp || review.createdAt).toLocaleDateString()}</p>
                              </div>
                            </div>
                          </div>
                          
                          <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-5 pb-5 border-b border-gray-100 dark:border-gray-700/50">
                            <div className="flex items-center bg-gray-50 dark:bg-gray-900 px-4 py-2 rounded-xl border border-gray-100 dark:border-gray-700 w-fit">
                              <div className="flex text-yellow-400 mr-2.5">
                                {[...Array(5)].map((_, i) => (
                                  <Star key={i} className={`w-4 h-4 ${i < review.rating ? 'fill-current' : 'text-gray-200 dark:text-gray-750'}`} />
                                ))}
                              </div>
                              <span className="text-sm font-black text-gray-900 dark:text-gray-100">{review.rating}.0</span>
                            </div>
                            
                            {review.keyword && (
                              <span className="text-sm font-bold text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700/80 px-4 py-2 rounded-xl border border-transparent dark:border-gray-600 shadow-sm w-fit">
                                 {review.keyword}
                              </span>
                            )}

                            {review.deliveryKeyword && (
                              <span className="text-xs font-bold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/30 px-3 py-2 rounded-xl border border-blue-200 dark:border-blue-800 flex items-center gap-1 w-fit">
                                <Truck className="w-3 h-3" /> {review.deliveryKeyword}
                                {review.deliveryRating && <span className="ml-1 opacity-75">★{review.deliveryRating}</span>}
                              </span>
                            )}

                            {review.priceKeyword && (
                              <span className="text-xs font-bold text-green-700 dark:text-green-400 bg-green-50 dark:bg-green-950/30 px-3 py-2 rounded-xl border border-green-200 dark:border-green-800 flex items-center gap-1 w-fit">
                                <DollarSign className="w-3 h-3" /> {review.priceKeyword}
                                {review.priceRating && <span className="ml-1 opacity-75">★{review.priceRating}</span>}
                              </span>
                            )}

                            {review.purchasePlatform && (
                              <span className="text-xs font-bold text-purple-700 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/30 px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800 flex items-center gap-1 w-fit">
                                <Store className="w-3 h-3" /> {review.purchasePlatform}
                              </span>
                            )}

                            {review.rating >= 4 && (
                               <span className="text-xs font-bold text-green-700 flex items-center bg-green-50 px-3 py-2 rounded-xl border border-green-200 ml-auto mr-0">
                                 <CheckCircle className="w-4 h-4 mr-1.5" /> Verified Purchase
                               </span>
                            )}
                          </div>

                          <p className="text-gray-700 dark:text-gray-300 leading-relaxed mb-6 text-base lg:text-lg">{review.review || 'No text provided'}</p>
                          
                          <div className="flex items-center gap-5 pt-2">
                             <button className="flex items-center text-sm text-gray-600 dark:text-gray-400 font-bold hover:text-teal-700 dark:hover:text-teal-400 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 px-5 py-2.5 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition flex-shrink-0 shadow-sm">
                                <ThumbsUp className="w-4 h-4 mr-2" /> Helpful (12)
                             </button>
                             <span className="text-sm font-semibold text-gray-400 border-l border-gray-200 dark:border-gray-700 pl-5 cursor-pointer hover:text-red-500 dark:hover:text-red-400 transition-colors">Report</span>
                             
                             {review.customerId === customerId && (
                               <>
                                 <span className="mx-2 text-gray-300">|</span>
                                 <button 
                                   onClick={() => handleEditClick(review)}
                                   className="text-sm font-bold text-teal-700 hover:text-teal-800 dark:text-teal-400 transition-colors"
                                 >
                                   Edit
                                 </button>
                                 <span className="mx-2 text-gray-300">|</span>
                                 <button 
                                   onClick={() => handleDeleteClick(review.reviewId)}
                                   className="text-sm font-bold text-red-650 hover:text-red-750 dark:text-red-400 transition-colors"
                                 >
                                   Delete
                                 </button>
                               </>
                             )}
                          </div>
                        </>
                      )}
                    </div>
                  )) : (
                   <div className="py-20 text-center bg-gray-50 dark:bg-gray-900 border-2 border-dashed border-gray-200 dark:border-gray-700 rounded-3xl">
                     <p className="text-gray-500 dark:text-gray-400 font-bold mb-4 text-xl">No reviews matching this specific filter.</p>
                     <button onClick={() => setReviewFilter('All')} className="text-teal-700 dark:text-teal-400 font-bold hover:underline">Clear Filters</button>
                   </div>
                 )}
                </div>

               <div className="mt-10 flex justify-center pb-6">
                 <button className="px-10 py-4 bg-white dark:bg-gray-800 border-2 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 font-bold rounded-xl hover:bg-gray-50 dark:hover:bg-gray-700 hover:border-gray-300 dark:hover:border-gray-600 transition shadow-sm text-lg">
                   Load More Reviews
                 </button>
               </div>
             </div>
          )}
        </div>

        {/* Related Products */}
        {relatedProducts.length > 0 && (
          <div className="mb-8">
            <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-6">Related products you might like</h2>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              {relatedProducts.map(rp => (
                <Link to={getProductDetailUrl(rp)} key={rp.productId || rp.id} className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 p-4 hover:shadow-md transition group block">
                   <div className="aspect-square bg-gray-50 dark:bg-gray-900 rounded-lg overflow-hidden mb-4">
                     <img src={rp.image} className="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
                   </div>
                   <h4 className="font-semibold text-gray-800 dark:text-gray-200 line-clamp-1 mb-1">{rp.name}</h4>
                   <div className="flex text-yellow-400 mb-2">
                      {[...Array(5)].map((_, i) => (
                        <Star key={i} className={`w-3 h-3 ${i < Math.floor(rp.rating) ? 'fill-current' : 'text-gray-300'}`} />
                      ))}
                      <span className="text-xs text-gray-500 dark:text-gray-400 ml-1">{rp.reviewsCount}</span>
                    </div>
                   <span className="font-bold text-gray-900 dark:text-gray-100">₹{Math.round(rp.price || 0)}</span>
                </Link>
              ))}
            </div>
          </div>
        )}

      </div>

      {/* Sticky Bottom Action Bar */}
      <div className="fixed bottom-0 left-0 w-full bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700 py-3 px-4 shadow-[0_-10px_40px_-15px_rgba(0,0,0,0.1)] z-40">
        <div className="max-w-7xl mx-auto flex items-center justify-between sm:justify-end gap-3 sm:gap-6">
          <div className="hidden sm:flex items-center mr-auto">
            <img src={product.image} className="w-14 h-14 rounded-lg object-cover mr-4 border border-gray-200 dark:border-gray-700 shadow-sm" />
            <div>
              <p className="font-bold text-gray-900 dark:text-gray-100 truncate max-w-[250px]">{product.name}</p>
              <div className="flex items-center text-yellow-400 mt-0.5">
                  {[...Array(5)].map((_, i) => (
                    <Star key={i} className={`w-3 h-3 ${i < Math.floor(product.rating) ? 'fill-current' : 'text-gray-300'}`} />
                  ))}
                  <span className="text-xs text-gray-500 dark:text-gray-400 ml-1 font-medium">{product.reviewsCount || product.reviewCount || 0}</span>
              </div>
            </div>
          </div>
          
          <div className="hidden sm:flex flex-col items-end mr-4">
             <span className="text-2xl font-black text-gray-900 dark:text-gray-100 leading-none flex items-center">
               ₹{Math.round(product.platforms?.amazon?.price || product.price_amazon || product.price_flipkart || 0)}
               {getPlatformBadge(product.productId)}
             </span>
             <span className="text-xs text-green-600 font-bold uppercase mt-1">In Stock</span>
          </div>

          <button 
            onClick={() => navigate(-1)}
            className="flex-1 sm:flex-none flex items-center justify-center px-6 py-3 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-900 rounded-xl font-bold transition-colors"
          >
             Skip / Back
          </button>
          <button 
            onClick={addToCart}
            className="flex-1 sm:flex-none flex items-center justify-center px-8 py-3 bg-yellow-400 text-gray-900 dark:text-gray-100 rounded-xl font-bold hover:bg-yellow-500 transition-colors shadow-sm"
          >
            <ShoppingCart className="w-5 h-5 mr-2" /> Add to Cart
          </button>
        </div>
      </div>

    </div>
  );
};

export default ProductDetailsPage;
