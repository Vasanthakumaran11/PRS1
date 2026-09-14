import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  ArrowLeft, BarChart2, Filter, SlidersHorizontal, Truck, DollarSign,
  ExternalLink, CheckCircle, XCircle, Star, TrendingDown, Award, RefreshCw
} from 'lucide-react';
import { comparisonAPI } from '../services/api';
import { toast } from 'react-hot-toast';

// ── Platform branding ──────────────────────────────────────────────────────
const PLATFORM_META = {
  BigBasket: { color: '#84cc16', bg: 'bg-lime-50 dark:bg-lime-950/20', border: 'border-lime-300 dark:border-lime-800', badge: 'bg-lime-500', text: 'text-lime-700 dark:text-lime-400', abbr: 'BB' },
  Blinkit:   { color: '#f59e0b', bg: 'bg-amber-50 dark:bg-amber-950/20', border: 'border-amber-300 dark:border-amber-800', badge: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-400', abbr: 'BL' },
  Zepto:     { color: '#8b5cf6', bg: 'bg-violet-50 dark:bg-violet-950/20', border: 'border-violet-300 dark:border-violet-800', badge: 'bg-violet-500', text: 'text-violet-700 dark:text-violet-400', abbr: 'ZP' },
  Swiggy:    { color: '#f97316', bg: 'bg-orange-50 dark:bg-orange-950/20', border: 'border-orange-300 dark:border-orange-800', badge: 'bg-orange-500', text: 'text-orange-700 dark:text-orange-400', abbr: 'SW' },
};

const PLATFORMS = ['BigBasket', 'Blinkit', 'Zepto', 'Swiggy'];

function PlatformBadge({ name }) {
  const meta = PLATFORM_META[name] || { badge: 'bg-gray-500', abbr: name?.slice(0, 2).toUpperCase() };
  return (
    <span className={`inline-flex items-center justify-center w-8 h-8 rounded-lg ${meta.badge} text-white text-xs font-black shadow-sm`}>
      {meta.abbr}
    </span>
  );
}

function StarRow({ value, color = 'text-yellow-400' }) {
  if (!value) return <span className="text-gray-400 text-xs">No data</span>;
  return (
    <span className={`flex items-center gap-1 font-bold text-sm ${color}`}>
      <Star className="w-3.5 h-3.5 fill-current" /> {value.toFixed(1)}
    </span>
  );
}

// ── Price cell ─────────────────────────────────────────────────────────────
function PriceCell({ platformName, data, isBest }) {
  const meta = PLATFORM_META[platformName] || {};
  const inStock = data?.inStock;
  const price = data?.price;

  return (
    <td className={`px-4 py-4 text-center border-b border-gray-100 dark:border-gray-700 transition-colors ${isBest ? `${meta.bg} ${meta.border} border-l-2 border-r-2` : ''}`}>
      {price != null ? (
        <div className="flex flex-col items-center gap-1">
          <span className={`text-lg font-black ${isBest ? meta.text : 'text-gray-900 dark:text-gray-100'}`}>
            ₹{price.toFixed(0)}
          </span>
          <span className="text-xs text-gray-400">{data.qty}</span>
          <div className={`flex items-center gap-1 text-xs font-semibold ${inStock ? 'text-green-600' : 'text-red-400'}`}>
            {inStock ? <CheckCircle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
            {inStock ? 'In Stock' : 'Out of Stock'}
          </div>
          {inStock && data.link && (
            <a href={data.link} target="_blank" rel="noopener noreferrer"
               className={`flex items-center gap-1 text-xs font-bold mt-1 ${meta.text} hover:underline`}>
              Buy <ExternalLink className="w-3 h-3" />
            </a>
          )}
          {isBest && (
            <span className={`text-[10px] font-black ${meta.badge} text-white px-2 py-0.5 rounded-full mt-1`}>
              BEST PRICE
            </span>
          )}
        </div>
      ) : (
        <span className="text-gray-300 dark:text-gray-600 text-sm">—</span>
      )}
    </td>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────
const ComparisonPage = () => {
  const [searchParams] = useSearchParams();
  const productName = searchParams.get('product') || '';

  const [data, setData] = useState(null);
  const [optimized, setOptimized] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isOptLoading, setIsOptLoading] = useState(false);
  const [showOptimizer, setShowOptimizer] = useState(false);
  const [activeTab, setActiveTab] = useState('comparison'); // 'comparison' | 'optimizer'

  // Optimizer filters
  const [maxPrice, setMaxPrice] = useState('');
  const [minDelivery, setMinDelivery] = useState('');
  const [sortBy, setSortBy] = useState('price');
  const [inStockOnly, setInStockOnly] = useState(true);

  const fetchData = useCallback(async () => {
    try {
      setIsLoading(true);
      const res = await comparisonAPI.getHousehold();
      setData(res.data);
    } catch (err) {
      toast.error('Failed to load platform data.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleOptimize = async () => {
    try {
      setIsOptLoading(true);
      const params = {
        sort_by: sortBy,
        in_stock_only: inStockOnly,
      };
      if (maxPrice) params.max_price = parseFloat(maxPrice);
      if (minDelivery) params.min_delivery_rating = parseFloat(minDelivery);

      const res = await comparisonAPI.optimize(params);
      setOptimized(res.data);
      setActiveTab('optimizer');
    } catch (err) {
      toast.error('Optimization failed.');
    } finally {
      setIsOptLoading(false);
    }
  };

  // ── Loading state ────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 pt-24 flex flex-col items-center justify-center gap-4">
        <div className="flex gap-3">
          {PLATFORMS.map(p => (
            <div key={p} className="w-12 h-12 rounded-xl animate-pulse" style={{ backgroundColor: PLATFORM_META[p]?.color }} />
          ))}
        </div>
        <p className="text-gray-500 dark:text-gray-400 font-semibold animate-pulse">Loading platform comparison…</p>
      </div>
    );
  }

  const comparison = data?.comparison || [];
  const deliveryStats = data?.deliveryStats || {};

  // Filter rows matching the product name if passed via URL
  const filteredRows = productName
    ? comparison.filter(row =>
        row.originalName.toLowerCase().includes(productName.toLowerCase().slice(0, 8)) ||
        productName.toLowerCase().includes(row.originalName.toLowerCase().slice(0, 8))
      )
    : comparison;

  const displayRows = filteredRows.length > 0 ? filteredRows : comparison;

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 pt-20 pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* ── Header ── */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8 pt-6">
          <div className="flex items-center gap-4">
            <Link to={-1}
              className="p-2 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:text-teal-700 hover:border-teal-400 transition-colors shadow-sm">
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <BarChart2 className="w-6 h-6 text-teal-600" />
                <h1 className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-gray-100 tracking-tight">
                  Platform Comparison
                </h1>
              </div>
              {productName && (
                <p className="text-sm text-gray-500 dark:text-gray-400 font-medium">
                  Showing results for: <span className="font-bold text-teal-700 dark:text-teal-400">{productName}</span>
                </p>
              )}
            </div>
          </div>

          {/* Platform badges */}
          <div className="flex items-center gap-2">
            {PLATFORMS.map(p => (
              <div key={p} className="flex flex-col items-center gap-1">
                <PlatformBadge name={p} />
                <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400">{p}</span>
              </div>
            ))}
          </div>
        </div>

        {/* ── Platform Delivery Stats Cards ── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
          {PLATFORMS.map(pName => {
            const meta = PLATFORM_META[pName];
            const stats = deliveryStats[pName] || {};
            return (
              <div key={pName} className={`rounded-2xl border ${meta.border} ${meta.bg} p-4 shadow-sm`}>
                <div className="flex items-center gap-2 mb-3">
                  <PlatformBadge name={pName} />
                  <span className={`font-bold text-sm ${meta.text}`}>{pName}</span>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-gray-600 dark:text-gray-400">
                    <span className="flex items-center gap-1"><Star className="w-3 h-3 text-yellow-500 fill-current" />Overall</span>
                    <StarRow value={stats.avgOverall} />
                  </div>
                  <div className="flex items-center justify-between text-xs text-gray-600 dark:text-gray-400">
                    <span className="flex items-center gap-1"><Truck className="w-3 h-3 text-blue-500" />Delivery</span>
                    <StarRow value={stats.avgDelivery} color="text-blue-500" />
                  </div>
                  <div className="text-xs text-gray-400 dark:text-gray-500">
                    {stats.reviewCount ? `${stats.reviewCount} review${stats.reviewCount > 1 ? 's' : ''}` : 'No reviews yet'}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* ── Tab Bar ── */}
        <div className="flex gap-2 mb-6 bg-white dark:bg-gray-800 rounded-2xl p-1.5 border border-gray-200 dark:border-gray-700 shadow-sm w-fit">
          <button
            onClick={() => setActiveTab('comparison')}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all ${activeTab === 'comparison' ? 'bg-teal-700 text-white shadow-sm' : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'}`}
          >
            <BarChart2 className="w-4 h-4" /> Price Comparison
          </button>
          <button
            onClick={() => setActiveTab('optimizer')}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all ${activeTab === 'optimizer' ? 'bg-teal-700 text-white shadow-sm' : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'}`}
          >
            <SlidersHorizontal className="w-4 h-4" /> Optimize & Filter
          </button>
        </div>

        {/* ── COMPARISON TAB ── */}
        {activeTab === 'comparison' && (
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px]">
                <thead>
                  <tr className="border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900">
                    <th className="text-left px-6 py-4 text-xs font-black text-gray-500 dark:text-gray-400 uppercase tracking-wider w-48">Product</th>
                    {PLATFORMS.map(p => {
                      const meta = PLATFORM_META[p];
                      return (
                        <th key={p} className={`px-4 py-4 text-center text-xs font-black uppercase tracking-wider ${meta.text}`}>
                          <div className="flex flex-col items-center gap-1.5">
                            <PlatformBadge name={p} />
                            {p}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {displayRows.map((row, idx) => {
                    // Find best price among in-stock options
                    const prices = PLATFORMS.map(p => {
                      const key = p.toLowerCase();
                      return { platform: p, price: row[key]?.price, inStock: row[key]?.inStock };
                    }).filter(x => x.price != null && x.inStock);
                    const bestPrice = prices.length > 0 ? Math.min(...prices.map(x => x.price)) : null;

                    return (
                      <tr key={idx} className="hover:bg-gray-50 dark:hover:bg-gray-900/50 transition-colors">
                        <td className="px-6 py-4 border-b border-gray-100 dark:border-gray-700">
                          <p className="font-bold text-gray-900 dark:text-gray-100 text-sm leading-tight">{row.originalName}</p>
                        </td>
                        {PLATFORMS.map(p => {
                          const key = p.toLowerCase();
                          const cellData = row[key];
                          const isBest = bestPrice != null && cellData?.price === bestPrice && cellData?.inStock;
                          return <PriceCell key={p} platformName={p} data={cellData} isBest={isBest} />;
                        })}
                      </tr>
                    );
                  })}

                  {displayRows.length === 0 && (
                    <tr>
                      <td colSpan={5} className="text-center py-16 text-gray-400 dark:text-gray-500 font-semibold">
                        No products found for this comparison.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ── OPTIMIZER TAB ── */}
        {activeTab === 'optimizer' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

            {/* Filter Panel */}
            <div className="lg:col-span-1">
              <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-6 shadow-sm sticky top-24">
                <h3 className="flex items-center gap-2 text-lg font-black text-gray-900 dark:text-gray-100 mb-6">
                  <Filter className="w-5 h-5 text-teal-600" /> Optimization Filters
                </h3>

                <div className="space-y-5">
                  {/* Max Price */}
                  <div>
                    <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
                      <DollarSign className="w-3.5 h-3.5 inline mr-1" /> Max Price (₹)
                    </label>
                    <input
                      type="number"
                      placeholder="e.g. 100"
                      value={maxPrice}
                      onChange={e => setMaxPrice(e.target.value)}
                      className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-medium text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-all"
                    />
                  </div>

                  {/* Min Delivery Rating */}
                  <div>
                    <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
                      <Truck className="w-3.5 h-3.5 inline mr-1" /> Min Delivery Rating
                    </label>
                    <div className="flex gap-2">
                      {[1,2,3,4,5].map(n => (
                        <button
                          key={n}
                          onClick={() => setMinDelivery(minDelivery == n ? '' : n)}
                          className={`flex-1 py-2 rounded-xl text-sm font-black transition-all ${minDelivery == n ? 'bg-teal-700 text-white shadow-sm' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-600'}`}
                        >
                          {n}★
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Sort By */}
                  <div>
                    <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">Sort By</label>
                    <div className="space-y-2">
                      {[
                        { value: 'price', label: 'Lowest Price', icon: <TrendingDown className="w-3.5 h-3.5" /> },
                        { value: 'delivery', label: 'Best Delivery', icon: <Truck className="w-3.5 h-3.5" /> },
                        { value: 'rating', label: 'Best Rated', icon: <Star className="w-3.5 h-3.5" /> },
                      ].map(opt => (
                        <button
                          key={opt.value}
                          onClick={() => setSortBy(opt.value)}
                          className={`w-full flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all ${sortBy === opt.value ? 'bg-teal-700 text-white shadow-sm' : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'}`}
                        >
                          {opt.icon} {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* In Stock Only */}
                  <label className="flex items-center gap-3 cursor-pointer">
                    <div
                      onClick={() => setInStockOnly(!inStockOnly)}
                      className={`relative w-12 h-6 rounded-full transition-colors ${inStockOnly ? 'bg-teal-600' : 'bg-gray-300 dark:bg-gray-600'}`}
                    >
                      <div className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-transform ${inStockOnly ? 'translate-x-7' : 'translate-x-1'}`} />
                    </div>
                    <span className="text-sm font-bold text-gray-700 dark:text-gray-300">In Stock Only</span>
                  </label>

                  <button
                    onClick={handleOptimize}
                    disabled={isOptLoading}
                    className="w-full py-3.5 bg-gradient-to-r from-teal-600 to-teal-700 text-white font-black rounded-xl hover:from-teal-700 hover:to-teal-800 transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {isOptLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Award className="w-4 h-4" />}
                    {isOptLoading ? 'Optimizing…' : 'Find Best Deals'}
                  </button>
                </div>
              </div>
            </div>

            {/* Results */}
            <div className="lg:col-span-2 space-y-4">
              {!optimized && (
                <div className="bg-white dark:bg-gray-800 rounded-2xl border border-dashed border-gray-300 dark:border-gray-600 p-16 text-center shadow-sm">
                  <SlidersHorizontal className="w-12 h-12 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
                  <p className="text-gray-500 dark:text-gray-400 font-semibold text-lg">Set your filters and click "Find Best Deals"</p>
                  <p className="text-gray-400 dark:text-gray-500 text-sm mt-2">We'll pick the best platform for each product based on your preferences.</p>
                </div>
              )}

              {optimized && optimized.results.length === 0 && (
                <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-12 text-center shadow-sm">
                  <XCircle className="w-12 h-12 text-red-400 mx-auto mb-4" />
                  <p className="text-gray-700 dark:text-gray-300 font-bold text-lg">No results match your filters.</p>
                  <p className="text-gray-400 text-sm mt-2">Try relaxing the price or delivery rating filters.</p>
                </div>
              )}

              {optimized && optimized.results.map((result, idx) => {
                const best = result.bestOption;
                const meta = PLATFORM_META[best?.platform] || {};
                return (
                  <div key={idx} className={`bg-white dark:bg-gray-800 rounded-2xl border ${meta.border || 'border-gray-200 dark:border-gray-700'} shadow-sm overflow-hidden transition-all hover:shadow-md`}>
                    <div className={`flex items-center justify-between px-6 py-4 ${meta.bg || ''} border-b ${meta.border || 'border-gray-100 dark:border-gray-700'}`}>
                      <h4 className="font-bold text-gray-900 dark:text-gray-100">{result.productName}</h4>
                      {best && (
                        <div className="flex items-center gap-2">
                          <PlatformBadge name={best.platform} />
                          <span className={`text-sm font-black ${meta.text}`}>{best.platform}</span>
                          <span className={`text-xs font-black ${meta.badge} text-white px-2 py-0.5 rounded-full`}>BEST</span>
                        </div>
                      )}
                    </div>

                    <div className="px-6 py-4">
                      {best ? (
                        <div className="flex flex-wrap items-center gap-6">
                          <div className="text-center">
                            <p className={`text-3xl font-black ${meta.text}`}>₹{best.price?.toFixed(0)}</p>
                            <p className="text-xs text-gray-400 mt-0.5">{best.qty}</p>
                          </div>
                          {best.avgDeliveryRating && (
                            <div className="text-center">
                              <p className="text-xs font-bold text-gray-400 uppercase tracking-wide mb-1">Delivery</p>
                              <StarRow value={best.avgDeliveryRating} color="text-blue-500" />
                            </div>
                          )}
                          {best.avgOverallRating && (
                            <div className="text-center">
                              <p className="text-xs font-bold text-gray-400 uppercase tracking-wide mb-1">Rating</p>
                              <StarRow value={best.avgOverallRating} />
                            </div>
                          )}
                          <div className="ml-auto">
                            {best.link ? (
                              <a href={best.link} target="_blank" rel="noopener noreferrer"
                                 className={`inline-flex items-center gap-2 px-5 py-2.5 ${meta.badge} text-white text-sm font-bold rounded-xl hover:opacity-90 transition-all shadow-sm`}>
                                Buy Now <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            ) : (
                              <span className="text-gray-400 text-sm">No link available</span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <p className="text-gray-400 text-sm">No options match your filters for this product.</p>
                      )}

                      {/* All options comparison */}
                      {result.allOptions.length > 1 && (
                        <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-700">
                          <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">All options</p>
                          <div className="flex flex-wrap gap-2">
                            {result.allOptions.map((opt, oi) => {
                              const om = PLATFORM_META[opt.platform] || {};
                              return (
                                <div key={oi} className={`flex items-center gap-2 text-xs px-3 py-1.5 rounded-lg border ${om.border || 'border-gray-200'} ${om.bg || ''}`}>
                                  <PlatformBadge name={opt.platform} />
                                  <span className={`font-bold ${om.text}`}>₹{opt.price?.toFixed(0)}</span>
                                  {opt.link && (
                                    <a href={opt.link} target="_blank" rel="noopener noreferrer" className={`${om.text} hover:underline`}>
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

      </div>
    </div>
  );
};

export default ComparisonPage;
