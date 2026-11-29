import React, { useState, useEffect, useMemo } from 'react';
import {
  Kanban, ArrowLeftRight, Clock, CheckCircle2, XCircle, ShieldCheck, Tag,
  Wallet, Eye, EyeOff, AlertCircle, Package, Send, Check, X, QrCode, Edit3, Trash2,
  Search, Filter, ArrowUpDown, Plus, User, AlertTriangle, Star, RefreshCw
} from 'lucide-react';
import UserEditListingModal from './UserEditListingModal';

export default function TradeDeskView({ user, onOpenChat, onOpenAuth, onOpenPostListing }) {
  const [activeTab, setActiveTab] = useState('my_listings'); // 'my_listings', 'incoming', 'outgoing', 'pawn'
  const [incomingOffers, setIncomingOffers] = useState([]);
  const [outgoingOffers, setOutgoingOffers] = useState([]);
  const [myItems, setMyItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [handoverOffer, setHandoverOffer] = useState(null);
  const [otpInput, setOtpInput] = useState('');
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [verifyOtpProgress, setVerifyOtpProgress] = useState(0);
  const [verifyOtpStep, setVerifyOtpStep] = useState(0);
  const [declineOffer, setDeclineOffer] = useState(null);
  const [declineReason, setDeclineReason] = useState('');
  const [ratingOffer, setRatingOffer] = useState(null);
  const [ratingScore, setRatingScore] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [ratingTags, setRatingTags] = useState([]);
  const [toastMsg, setToastMsg] = useState('');
  const [editingItem, setEditingItem] = useState(null);

  // Filtering & Sorting States for My Listings
  const [statusFilter, setStatusFilter] = useState('all'); // 'all', 'active', 'pending_review', 'rejected', 'Hidden', 'Swapped'
  const [priceSort, setPriceSort] = useState('default'); // 'default', 'price_asc', 'price_desc'
  const [dateSort, setDateSort] = useState('newest'); // 'newest', 'oldest'
  const [itemSearchQuery, setItemSearchQuery] = useState('');

  const loadData = () => {
    if (!user) {
      setLoading(false);
      return;
    }

    setLoading(true);
    Promise.all([
      fetch('/api/offers/incoming', { credentials: 'include' })
        .then(r => (!r.ok ? fetch('/api/offers.php?action=incoming', { credentials: 'include' }) : r))
        .then(r => r.json())
        .catch(() => ({ offers: [] })),
      fetch('/api/offers/outgoing', { credentials: 'include' })
        .then(r => (!r.ok ? fetch('/api/offers.php?action=outgoing', { credentials: 'include' }) : r))
        .then(r => r.json())
        .catch(() => ({ offers: [] })),
      fetch('/api/items/my', { credentials: 'include' })
        .then(r => (!r.ok ? fetch('/api/items.php?action=my_items', { credentials: 'include' }) : r))
        .then(r => r.json())
        .catch(() => ({ items: [] }))
    ]).then(([inc, out, my]) => {
      setIncomingOffers(inc.offers || []);
      setOutgoingOffers(out.offers || []);
      setMyItems(my.items || []);
      setLoading(false);
    });
  };

  useEffect(() => {
    loadData();
  }, [user]);

  // Client-Side Filtered & Sorted Listings
  const filteredMyItems = useMemo(() => {
    let result = [...myItems];

    // Status Filter
    if (statusFilter !== 'all') {
      if (statusFilter === 'active') {
        result = result.filter(i => i.status === 'Active');
      } else if (statusFilter === 'pending_review') {
        result = result.filter(i => i.status === 'pending_review');
      } else if (statusFilter === 'rejected') {
        result = result.filter(i => i.status === 'rejected');
      } else if (statusFilter === 'Hidden') {
        result = result.filter(i => i.status === 'Hidden');
      } else if (statusFilter === 'Swapped') {
        result = result.filter(i => i.status === 'Swapped');
      }
    }

    // Search Query (title, wanted, serial/IMEI, description)
    if (itemSearchQuery.trim()) {
      const q = itemSearchQuery.toLowerCase();
      result = result.filter(i =>
        (i.title || '').toLowerCase().includes(q) ||
        (i.wanted || '').toLowerCase().includes(q) ||
        (i.serial_imei || '').toLowerCase().includes(q) ||
        (i.description || '').toLowerCase().includes(q)
      );
    }

    // Sorting
    result.sort((a, b) => {
      if (priceSort === 'price_asc') {
        return Number(a.est_value || 0) - Number(b.est_value || 0);
      }
      if (priceSort === 'price_desc') {
        return Number(b.est_value || 0) - Number(a.est_value || 0);
      }
      if (dateSort === 'oldest') {
        return new Date(a.created_at || 0) - new Date(b.created_at || 0);
      }
      // default: newest first
      return new Date(b.created_at || 0) - new Date(a.created_at || 0);
    });

    return result;
  }, [myItems, statusFilter, itemSearchQuery, priceSort, dateSort]);

  // Status Counts
  const statusCounts = useMemo(() => {
    return {
      all: myItems.length,
      active: myItems.filter(i => i.status === 'Active').length,
      pending: myItems.filter(i => i.status === 'pending_review').length,
      rejected: myItems.filter(i => i.status === 'rejected').length,
      hidden: myItems.filter(i => i.status === 'Hidden').length,
      swapped: myItems.filter(i => i.status === 'Swapped').length
    };
  }, [myItems]);

  const handleRespond = async (offerId, decision, reason = '') => {
    try {
      const respondPayload = JSON.stringify({ offer_id: offerId, decision, decline_reason: reason });
      const res = await fetch('/api/offers/respond', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: respondPayload
      }).then(r => (!r.ok ? fetch('/api/offers.php?action=respond', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: respondPayload }) : r));
      const data = await res.json();
      if (data.success) {
        setToastMsg(data.message || 'Updated offer status.');
        loadData();
      } else {
        alert(data.message || 'Could not update offer.');
      }
    } catch {}
  };

  const handleConfirmDecline = async () => {
    if (!declineOffer) return;
    const finalReason = (declineReason || 'Estimated market value mismatch or looking for different items').trim();
    await handleRespond(declineOffer.id, 'Declined', finalReason);
    setDeclineOffer(null);
    setDeclineReason('');
  };

  const handleRateSubmit = async (e) => {
    e.preventDefault();
    if (!ratingOffer) return;
    try {
      const res = await fetch('/api/offers/rate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          offer_id: ratingOffer.id,
          rating: ratingScore,
          comment: ratingComment,
          tags: ratingTags
        })
      });
      const data = await res.json();
      if (data.success) {
        setToastMsg('Trader rating submitted! Thank you.');
        setRatingOffer(null);
        setRatingComment('');
        setRatingTags([]);
        loadData();
      } else {
        alert(data.message || 'Could not submit rating.');
      }
    } catch {
      alert('Network error submitting rating.');
    }
  };

  const handleVerifyOtp = async () => {
    if (!handoverOffer || !otpInput.trim() || isVerifyingOtp) return;
    setIsVerifyingOtp(true);
    setVerifyOtpProgress(10);
    setVerifyOtpStep(1);

    const interval = setInterval(() => {
      setVerifyOtpProgress(p => (p >= 92 ? 92 : p + 3));
    }, 120);

    const v1 = setTimeout(() => setVerifyOtpStep(2), 1400);
    const v2 = setTimeout(() => setVerifyOtpStep(3), 2800);

    try {
      const fetchPromise = fetch('/api/offers/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ offer_id: handoverOffer.id, otp: otpInput.trim() })
      });

      // 4.5-second processing window
      const [res] = await Promise.all([
        fetchPromise,
        new Promise(resolve => setTimeout(resolve, 4500))
      ]);

      clearInterval(interval);
      clearTimeout(v1);
      clearTimeout(v2);
      setVerifyOtpProgress(100);

      const data = await res.json();
      setIsVerifyingOtp(false);
      if (data.success) {
        setToastMsg('Dual-OTP Handover Verified! Escrow released and swap marked complete.');
        setHandoverOffer(null);
        setOtpInput('');
        loadData();
      } else {
        alert(data.message || 'Invalid verification code.');
      }
    } catch {
      clearInterval(interval);
      clearTimeout(v1);
      clearTimeout(v2);
      setIsVerifyingOtp(false);
      alert('Network error verifying code. Please try again.');
    }
  };

  const handleToggleHideItem = async (item) => {
    const newStatus = item.status === 'Active' ? 'Hidden' : 'Active';
    try {
      const res = await fetch('/api/items/toggle_status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id: item.id, status: newStatus })
      });
      const data = await res.json();
      if (data.success) {
        setToastMsg(`Listing ${newStatus === 'Hidden' ? 'hidden from marketplace' : 'made active live'}!`);
        loadData();
      }
    } catch {}
  };

  const handleDeleteItem = async (item) => {
    if (!window.confirm(`Are you sure you want to permanently delete "${item.title}"? This cannot be undone.`)) return;
    try {
      const res = await fetch('/api/items/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id: item.id })
      });
      const data = await res.json();
      if (data.success) {
        setToastMsg('Listing deleted permanently.');
        loadData();
      }
    } catch {}
  };

  const handleRedeemPawn = async (itemId) => {
    if (!confirm('Settle buyback total and redeem this collateral?')) return;
    try {
      const res = await fetch('/api/pawn/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id: itemId })
      });
      const data = await res.json();
      if (data.success) {
        setToastMsg('Collateral redeemed successfully!');
        loadData();
      }
    } catch {}
  };

  const handleLiquidatePawn = async (itemId) => {
    if (!confirm('Convert this expired collateral to a Quick Sale listing on the marketplace?')) return;
    try {
      const res = await fetch('/api/pawn/liquidate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id: itemId })
      });
      const data = await res.json();
      if (data.success) {
        setToastMsg('Collateral converted to Quick Sale.');
        loadData();
      }
    } catch {}
  };

  const formatNaira = (val) => '₦' + Number(val || 0).toLocaleString('en-NG');

  // If user is unauthenticated, render sign-in guard
  if (!user) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 flex-1 w-full">
        <div className="p-8 sm:p-12 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center max-w-lg mx-auto shadow-sm">
          <div className="w-16 h-16 rounded-2xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center mx-auto mb-4 border border-sky-100 dark:border-sky-900">
            <Kanban className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white mb-2">
            Sign In to Access Your Trade Desk
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 leading-relaxed">
            Your Trade Desk is strictly personalized to your account. Sign in to inspect your listings, track compliance review statuses, and execute barter handovers safely.
          </p>
          {onOpenAuth && (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-6 py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs border-0 cursor-pointer shadow-md hover:shadow-lg transition-all inline-flex items-center gap-2"
            >
              <User className="w-4 h-4" />
              <span>Log In or Register</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex-1 w-full">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="mb-4 p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 text-emerald-800 dark:text-emerald-300 text-xs flex justify-between items-center animate-in fade-in">
          <span className="font-medium">{toastMsg}</span>
          <button onClick={() => setToastMsg('')} className="border-0 bg-transparent cursor-pointer font-bold text-slate-400 hover:text-slate-600">&times;</button>
        </div>
      )}

      {/* Top Desk Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-6 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Trader Operations Desk
          </h2>
          <p className="text-xs text-slate-500 mb-0">
            Logged in as <strong>{user?.full_name}</strong> ({user?.email}) &bull; Only your personal listings and active deals are displayed.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onOpenPostListing && (
            <button
              type="button"
              onClick={onOpenPostListing}
              className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs border-0 cursor-pointer shadow-xs flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Post New Listing</span>
            </button>
          )}
          <div className="text-xs font-semibold px-3 py-2 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-sky-500" />
            <span>Escrow Protected</span>
          </div>
        </div>
      </div>

      {/* Stats Cluster */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
          <span className="text-[11px] text-slate-400 font-semibold block mb-1">My Posted Listings</span>
          <span className="text-2xl font-bold text-slate-900 dark:text-white">{myItems.length}</span>
        </div>
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
          <span className="text-[11px] text-slate-400 font-semibold block mb-1">Incoming Proposals</span>
          <span className="text-2xl font-bold text-sky-600 dark:text-sky-400">{incomingOffers.length}</span>
        </div>
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
          <span className="text-[11px] text-slate-400 font-semibold block mb-1">Outgoing Proposals</span>
          <span className="text-2xl font-bold text-slate-900 dark:text-white">{outgoingOffers.length}</span>
        </div>
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
          <span className="text-[11px] text-slate-400 font-semibold block mb-1">KYC Trader Tier</span>
          <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 capitalize flex items-center gap-1 mt-1">
            <CheckCircle2 className="w-4 h-4" />
            <span>{user?.kyc_status || 'Unverified'} (Tier {user?.kyc_tier || 1})</span>
          </span>
        </div>
      </div>

      {/* Desk Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 mb-6 gap-2 text-xs font-semibold overflow-x-auto pb-1">
        {[
          { key: 'my_listings', label: `My Items (${myItems.length})` },
          { key: 'incoming', label: `Incoming Offers (${incomingOffers.length})` },
          { key: 'outgoing', label: `Sent Offers (${outgoingOffers.length})` },
          { key: 'pawn', label: 'Pawn Collateral Desk' }
        ].map(t => (
          <button
            key={t.key}
            onClick={() => setActiveTab(t.key)}
            className={`pb-2.5 px-3 border-b-2 cursor-pointer transition-all whitespace-nowrap ${
              activeTab === t.key
                ? 'border-sky-600 text-sky-600 dark:text-sky-400 font-bold'
                : 'border-transparent text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: My Items & Filtering Controls */}
      {activeTab === 'my_listings' && (
        <div className="space-y-4">
          
          {/* Filtering and Search Control Bar */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 shadow-xs">
            <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
              
              {/* Search Bar */}
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Filter your items by title, serial number, wanted exchange..."
                  value={itemSearchQuery}
                  onChange={(e) => setItemSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500/20"
                />
              </div>

              {/* Price & Date Sorting Controls */}
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 text-xs text-slate-500">
                  <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                  <select
                    value={priceSort}
                    onChange={(e) => setPriceSort(e.target.value)}
                    className="py-1.5 px-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 outline-none cursor-pointer"
                  >
                    <option value="default">Price: Any / Default</option>
                    <option value="price_asc">Price: Low to High</option>
                    <option value="price_desc">Price: High to Low</option>
                  </select>
                </div>

                <div className="flex items-center gap-1.5 text-xs text-slate-500">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <select
                    value={dateSort}
                    onChange={(e) => setDateSort(e.target.value)}
                    className="py-1.5 px-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 outline-none cursor-pointer"
                  >
                    <option value="newest">Date: Newest First</option>
                    <option value="oldest">Date: Oldest First</option>
                  </select>
                </div>

                {(statusFilter !== 'all' || itemSearchQuery.trim() || priceSort !== 'default' || dateSort !== 'newest') && (
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('all');
                      setItemSearchQuery('');
                      setPriceSort('default');
                      setDateSort('newest');
                    }}
                    className="px-2.5 py-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 border-0 bg-transparent cursor-pointer font-medium"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            {/* Status Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-1 text-xs">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">Status:</span>
              
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors border ${
                  statusFilter === 'all'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-transparent'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-transparent hover:border-slate-300'
                }`}
              >
                All ({statusCounts.all})
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('active')}
                className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors border ${
                  statusFilter === 'active'
                    ? 'bg-emerald-600 text-white border-transparent'
                    : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                }`}
              >
                Approved &amp; Live ({statusCounts.active})
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('pending_review')}
                className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors border ${
                  statusFilter === 'pending_review'
                    ? 'bg-amber-600 text-white border-transparent'
                    : 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                }`}
              >
                Pending Review ({statusCounts.pending})
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('rejected')}
                className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors border ${
                  statusFilter === 'rejected'
                    ? 'bg-rose-600 text-white border-transparent'
                    : 'bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                }`}
              >
                Disapproved ({statusCounts.rejected})
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('Hidden')}
                className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors border ${
                  statusFilter === 'Hidden'
                    ? 'bg-slate-700 text-white border-transparent'
                    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                }`}
              >
                Hidden ({statusCounts.hidden})
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('Swapped')}
                className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors border ${
                  statusFilter === 'Swapped'
                    ? 'bg-blue-600 text-white border-transparent'
                    : 'bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                }`}
              >
                Swapped ({statusCounts.swapped})
              </button>
            </div>
          </div>

          {/* Listings Output */}
          {filteredMyItems.length === 0 ? (
            <div className="text-center py-12 p-6 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <Package className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <div className="text-sm font-bold text-slate-800 dark:text-slate-200">
                {myItems.length === 0
                  ? "You haven't posted any items yet."
                  : "No listings match your selected filter criteria."}
              </div>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto mb-4">
                {myItems.length === 0
                  ? "Ready to swap or pawn an item? Post your listing to have it reviewed by compliance."
                  : "Try clearing your search query or switching to 'All Statuses'."}
              </p>
              {myItems.length === 0 && onOpenPostListing && (
                <button
                  type="button"
                  onClick={onOpenPostListing}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs border-0 cursor-pointer shadow-xs inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Post Your First Listing</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredMyItems.map(item => (
                <div
                  key={item.id}
                  className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between shadow-xs"
                >
                  <div>
                    {/* Header: Status Badge & ID */}
                    <div className="flex items-center justify-between mb-2">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        item.status === 'Active'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'
                          : item.status === 'pending_review'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-700'
                          : item.status === 'rejected'
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-300 dark:border-rose-700'
                          : item.status === 'Hidden'
                          ? 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-300'
                          : item.status === 'Swapped'
                          ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                          : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                      }`}>
                        {item.status === 'pending_review'
                          ? 'Pending Admin Review'
                          : item.status === 'Active'
                          ? 'Live on Marketplace'
                          : item.status === 'rejected'
                          ? 'Disapproved / Rejected'
                          : item.status === 'Hidden'
                          ? 'Hidden by You'
                          : item.status}
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono">#{item.id}</span>
                    </div>

                    {/* Image Viewport */}
                    <div className="aspect-video w-full rounded-xl bg-slate-100 dark:bg-slate-800 overflow-hidden mb-3 relative group">
                      <img
                        src={item.image_path}
                        alt=""
                        className="w-full h-full object-cover"
                        onError={(e) => { e.currentTarget.src = 'assets/img/phone.svg'; }}
                      />
                      {item.gallery && item.gallery.length > 1 && (
                        <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/60 text-white text-[10px] font-medium backdrop-blur-xs">
                          {item.gallery.length} photos
                        </span>
                      )}
                    </div>

                    {/* Listing Title & Valuation */}
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white mb-1">{item.title}</h4>
                    <div className="text-xs text-slate-500 mb-2">
                      Valuation: <strong className="text-sky-600 dark:text-sky-400">{formatNaira(item.est_value)}</strong> &bull; {item.mode}
                    </div>

                    {/* Wanted Target */}
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-600 dark:text-slate-300 mb-3 space-y-1">
                      <span className="text-[10px] font-bold text-slate-400 block uppercase">Wanted:</span>
                      <span className="line-clamp-1 font-medium text-slate-800 dark:text-slate-200">{item.wanted}</span>
                      {item.serial_imei && (
                        <div className="text-[10px] text-slate-400 pt-1 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between">
                          <span>Serial/IMEI:</span>
                          <span className="font-mono text-emerald-600 dark:text-emerald-400 font-bold">{item.serial_imei}</span>
                        </div>
                      )}
                    </div>

                    {/* Disapproved Notice Banner (Requirement) */}
                    {item.status === 'rejected' && (
                      <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-900 dark:text-rose-200 text-xs mb-3 space-y-1.5">
                        <div className="flex items-center gap-1.5 font-bold text-rose-700 dark:text-rose-400">
                          <XCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>Disapproved by Compliance Desk</span>
                        </div>
                        <p className="text-[11px] text-rose-800 dark:text-rose-300 mb-0 leading-relaxed">
                          Reason: {item.admin_review_notes || 'Listing requires clearer photos or valuation adjustment.'}
                        </p>
                        <button
                          type="button"
                          onClick={() => setEditingItem(item)}
                          className="mt-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs border-0 cursor-pointer transition-colors flex items-center gap-1 shadow-xs"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit &amp; Resubmit for Review</span>
                        </button>
                      </div>
                    )}

                    {/* Pending Review Notice */}
                    {item.status === 'pending_review' && (
                      <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-300 text-[11px] mb-3 flex items-center gap-2">
                        <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>Awaiting compliance review before going live.</span>
                      </div>
                    )}
                  </div>

                  {/* Actions Footer */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>{new Date(item.created_at).toLocaleDateString()}</span>
                      <span className="text-[10px] capitalize">{item.category}</span>
                    </div>

                    {/* Listing Management Controls (Edit, Hide/Unhide, Delete) */}
                    <div className="flex items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setEditingItem(item)}
                        className="flex-1 py-1.5 px-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium text-xs border-0 cursor-pointer transition-colors flex items-center justify-center gap-1"
                        title="Edit listing details"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-sky-500" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleHideItem(item)}
                        className="flex-1 py-1.5 px-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium text-xs border-0 cursor-pointer transition-colors flex items-center justify-center gap-1"
                        title={item.status === 'Active' ? 'Hide listing from public search' : 'Restore listing to public marketplace'}
                      >
                        {item.status === 'Active' ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5 text-amber-500" />
                            <span>Hide</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5 text-emerald-500" />
                            <span>Unhide</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteItem(item)}
                        className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-900/50 text-red-600 dark:text-red-400 border-0 cursor-pointer transition-colors"
                        title="Delete listing permanently"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Incoming Offers */}
      {activeTab === 'incoming' && (
        <div className="space-y-3">
          {incomingOffers.length === 0 ? (
            <div className="text-center py-12 text-xs text-slate-400 border rounded-2xl bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
              No incoming proposals at the moment.
            </div>
          ) : (
            incomingOffers.map(offer => (
              <div
                key={offer.id}
                className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col md:flex-row justify-between gap-4 items-start md:items-center shadow-xs"
              >
                <div>
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">{offer.my_item_title}</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                      offer.status === 'Accepted'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        : offer.status === 'In Escrow'
                        ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                        : offer.status === 'Declined'
                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                    }`}>
                      {offer.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mb-1">
                    Offered: <strong className="text-slate-900 dark:text-white">{offer.offered_item}</strong> &bull; Cash top-up: <strong className="text-emerald-600">{offer.cash_topup}</strong>
                  </p>
                  <div className="text-[11px] text-slate-400 flex items-center gap-2 flex-wrap mb-1">
                    <span>Trader: <strong className="text-slate-700 dark:text-slate-300">{offer.proposer_name}</strong></span>
                    {offer.proposer_location && <span>&bull; {offer.proposer_location}</span>}
                    <span>&bull; {new Date(offer.created_at).toLocaleDateString()}</span>
                  </div>
                  {offer.note && <p className="text-[11px] text-slate-500 italic mb-0">"{offer.note}"</p>}
                  {offer.status === 'Declined' && offer.decline_reason && (
                    <div className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                      Reason: {offer.decline_reason}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                  {offer.status === 'Pending' && (
                    <>
                      <button
                        onClick={() => handleRespond(offer.id, 'In Escrow')}
                        className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 border-0 cursor-pointer shadow-xs transition-colors"
                      >
                        Accept Deal
                      </button>
                      <button
                        onClick={() => {
                          setDeclineOffer(offer);
                          setDeclineReason('');
                        }}
                        className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer bg-transparent transition-colors"
                      >
                        Decline
                      </button>
                    </>
                  )}
                  {offer.status === 'In Escrow' && (
                    <button
                      onClick={() => setHandoverOffer(offer)}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white bg-sky-600 hover:bg-sky-500 border-0 cursor-pointer flex items-center gap-1.5 shadow-xs transition-colors"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Dual-OTP Handover</span>
                    </button>
                  )}
                  {offer.status === 'Accepted' && (
                    offer.already_reviewed ? (
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Trader Rated</span>
                      </span>
                    ) : (
                      <button
                        onClick={() => setRatingOffer(offer)}
                        className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 cursor-pointer flex items-center gap-1 shadow-xs transition-colors"
                      >
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                        <span>Rate Trader</span>
                      </button>
                    )
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 3: Outgoing Proposals */}
      {activeTab === 'outgoing' && (
        <div className="space-y-3">
          {outgoingOffers.length === 0 ? (
            <div className="text-center py-12 text-xs text-slate-400 border rounded-2xl bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
              You haven't proposed any swaps yet. Browse the marketplace and make an offer on items you like!
            </div>
          ) : (
            outgoingOffers.map(offer => (
              <div
                key={offer.id}
                className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shadow-xs"
              >
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  {offer.target_item_img ? (
                    <img
                      src={offer.target_item_img}
                      alt={offer.target_item_title}
                      className="w-16 h-16 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 text-slate-400">
                      <Package className="w-7 h-7" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        Target: {offer.target_item_title}
                      </span>
                      {offer.target_item_value && (
                        <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                          ({formatNaira(offer.target_item_value)})
                        </span>
                      )}
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                        offer.status === 'Accepted'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : offer.status === 'In Escrow'
                          ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                          : offer.status === 'Declined'
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      }`}>
                        {offer.status}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 mb-1">
                      You Offered: <strong className="text-slate-900 dark:text-white">{offer.offered_item}</strong>
                      {offer.cash_topup && (
                        <> &bull; Top-up: <strong className="text-emerald-600">{offer.cash_topup}</strong></>
                      )}
                    </p>

                    <div className="text-[11px] text-slate-400 flex items-center gap-2 flex-wrap">
                      <span>Owner: <strong className="text-slate-700 dark:text-slate-300">{offer.owner_name}</strong></span>
                      {offer.owner_location && <span>&bull; {offer.owner_location}</span>}
                      <span>&bull; {new Date(offer.created_at).toLocaleDateString()}</span>
                    </div>

                    {offer.status === 'Declined' && offer.decline_reason && (
                      <div className="mt-2 p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-[11px] text-rose-800 dark:text-rose-300">
                        <strong>Decline Reason:</strong> {offer.decline_reason}
                      </div>
                    )}
                  </div>
                </div>

                {/* Outgoing Action Buttons */}
                <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                  {offer.status === 'In Escrow' && (
                    <button
                      onClick={() => setHandoverOffer(offer)}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white bg-sky-600 hover:bg-sky-500 border-0 cursor-pointer flex items-center gap-1.5 shadow-xs transition-colors"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Dual-OTP Handover</span>
                    </button>
                  )}

                  {offer.status === 'Accepted' && (
                    offer.already_reviewed ? (
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Trader Rated</span>
                      </span>
                    ) : (
                      <button
                        onClick={() => setRatingOffer(offer)}
                        className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 cursor-pointer flex items-center gap-1 shadow-xs transition-colors"
                      >
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                        <span>Rate Seller</span>
                      </button>
                    )
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 4: Pawn Collateral Desk */}
      {activeTab === 'pawn' && (
        <div className="space-y-3">
          {myItems.filter(i => i.mode === 'Pawn / Quick Sale').length === 0 ? (
            <div className="text-center py-12 text-xs text-slate-400 border rounded-2xl bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
              No active pawned collateral listings.
            </div>
          ) : (
            myItems.filter(i => i.mode === 'Pawn / Quick Sale').map(item => {
              const isRedeemed = Boolean(item.redeemed_at);
              const isLiquidated = Number(item.is_liquidated) === 1;

              return (
                <div
                  key={item.id}
                  className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3"
                >
                  <div>
                    <h4 className="text-sm font-bold mb-1 text-slate-900 dark:text-white">{item.title}</h4>
                    <p className="text-xs text-slate-500 mb-0">
                      Advance: <strong>{formatNaira(item.pawn_advance)}</strong> &bull; Buyback Total (10% fee): <strong className="text-sky-600 dark:text-sky-400">{formatNaira(item.pawn_buyback)}</strong>
                    </p>
                    <span className="text-[11px] text-amber-600 flex items-center gap-1 mt-1 font-semibold">
                      <Clock className="w-3.5 h-3.5" />
                      Due by: {item.pawn_due_date || 'In 14 days'}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    {!isRedeemed && !isLiquidated ? (
                      <>
                        <button
                          onClick={() => handleRedeemPawn(item.id)}
                          className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 border-0 cursor-pointer shadow-xs"
                        >
                          Redeem
                        </button>
                        <button
                          onClick={() => handleLiquidatePawn(item.id)}
                          className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-amber-700 bg-amber-50 dark:bg-amber-950 border border-amber-300 dark:border-amber-800 cursor-pointer"
                        >
                          Liquidate
                        </button>
                      </>
                    ) : (
                      <span className="text-xs font-bold text-slate-400">
                        {isRedeemed ? 'Redeemed' : 'Liquidated'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Dual-OTP Handover Modal */}
      {handoverOffer && (() => {
        const isOwner = Number(handoverOffer.owner_id) === Number(user?.id);
        const myCode = isOwner ? (handoverOffer.owner_otp || '----') : (handoverOffer.proposer_otp || '----');
        const partnerName = isOwner 
          ? (handoverOffer.proposer_name || 'Trading Partner') 
          : (handoverOffer.owner_name || 'Item Owner');
        const itemTitle = isOwner ? handoverOffer.my_item_title : (handoverOffer.target_item_title || handoverOffer.item_title);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
            <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 shadow-2xl text-slate-900 dark:text-slate-100 max-h-[92vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-1.5 font-bold text-sm">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Dual-OTP Handover Exchange</span>
                </div>
                <button
                  onClick={() => { setHandoverOffer(null); setOtpInput(''); }}
                  className="border-0 bg-transparent text-slate-400 hover:text-slate-600 cursor-pointer text-base"
                >
                  &times;
                </button>
              </div>

              <div className="mb-3">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Trading Deal:</span>
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate mb-0.5">
                  {itemTitle}
                </p>
                <p className="text-[11px] text-slate-500 mb-0">
                  Trading with: <strong>{partnerName}</strong>
                </p>
              </div>

              <div className="p-3.5 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-center mb-3">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block mb-0.5">Your Verification Code to Provide to {partnerName}:</span>
                <span className="text-3xl font-mono font-bold text-sky-600 dark:text-sky-400 tracking-widest">{myCode}</span>
                <p className="text-[10px] text-slate-400 mt-1 mb-0">Show or tell this 4-digit code to {partnerName} after physically inspecting the item.</p>
              </div>

              {isVerifyingOtp ? (
                <div className="p-4 rounded-xl border border-sky-300 dark:border-sky-800 bg-sky-50/80 dark:bg-sky-950/40 text-xs space-y-2.5 animate-in fade-in text-center my-2">
                  <div className="w-12 h-12 rounded-xl bg-white dark:bg-slate-800 border border-sky-200 dark:border-sky-800 flex items-center justify-center mx-auto text-sky-600 dark:text-sky-400">
                    <RefreshCw className="w-6 h-6 animate-spin" />
                  </div>
                  <div>
                    <h5 className="font-bold text-sm text-sky-900 dark:text-sky-200 mb-1">
                      Authenticating Dual-OTP Exchange Key
                    </h5>
                    <p className="text-[11px] text-sky-700 dark:text-sky-300 mb-2 font-medium">
                      {verifyOtpStep <= 1 && "Verifying partner 4-digit security code against escrow contract..."}
                      {verifyOtpStep === 2 && "Validating physical inspection & dual-token signatures..."}
                      {verifyOtpStep >= 3 && "Cryptographically executing escrow release & clearing collateral..."}
                    </p>
                  </div>

                  {/* Animated Progress Bar */}
                  <div className="w-full h-2 bg-sky-200 dark:bg-sky-900 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 transition-all duration-150 rounded-full"
                      style={{ width: `${verifyOtpProgress}%` }}
                    />
                  </div>
                  <span className="font-mono text-[10px] text-sky-600 dark:text-sky-400 font-bold block">{verifyOtpProgress}% verified</span>
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Enter {partnerName}'s 4-Digit Code *</label>
                    <input
                      type="text"
                      maxLength={4}
                      value={otpInput}
                      onChange={e => setOtpInput(e.target.value)}
                      placeholder="e.g. 5192"
                      className="w-full px-3 py-2 text-center text-xl font-mono font-bold tracking-widest border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl outline-none focus:border-sky-500"
                    />
                    <span className="text-[10px] text-slate-400 block mt-1">Ask {partnerName} for their 4-digit code displayed on their device.</span>
                  </div>
                  <button
                    disabled={otpInput.trim().length < 4}
                    onClick={handleVerifyOtp}
                    className={`w-full py-2.5 rounded-xl text-xs font-semibold text-white border-0 cursor-pointer shadow-sm transition-colors ${
                      otpInput.trim().length < 4
                        ? 'bg-slate-300 dark:bg-slate-700 cursor-not-allowed'
                        : 'bg-emerald-600 hover:bg-emerald-500'
                    }`}
                  >
                    Confirm Physical Handover &amp; Release Escrow
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Decline Reason Modal */}
      {declineOffer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-2xl text-slate-900 dark:text-slate-100 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-100 dark:border-slate-800">
              <h4 className="font-bold text-sm text-slate-900 dark:text-white">Decline Swap Proposal</h4>
              <button onClick={() => setDeclineOffer(null)} className="border-0 bg-transparent text-slate-400 hover:text-slate-600 cursor-pointer text-base">
                &times;
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              Let <strong>{declineOffer.proposer_name || 'the trader'}</strong> know why you're declining this offer:
            </p>
            <div className="space-y-1.5 mb-3">
              {[
                'Estimated market value mismatch',
                'Not looking for this offered item',
                'Cash top-up is insufficient',
                'Item already committed to another trade deal'
              ].map(preset => (
                <button
                  type="button"
                  key={preset}
                  onClick={() => setDeclineReason(preset)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors border cursor-pointer ${
                    declineReason === preset
                      ? 'border-rose-500 bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 font-semibold'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <textarea
              value={declineReason}
              onChange={e => setDeclineReason(e.target.value)}
              placeholder="Or write a custom polite note..."
              rows={2}
              className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs mb-3 outline-none focus:border-rose-500"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDeclineOffer(null)}
                className="flex-1 py-2 rounded-xl text-xs font-semibold text-slate-600 border border-slate-300 dark:border-slate-700 bg-transparent cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDecline}
                className="flex-1 py-2 rounded-xl text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 border-0 cursor-pointer shadow-xs"
              >
                Confirm Decline
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rate Trader Modal */}
      {ratingOffer && (() => {
        const isOwner = Number(ratingOffer.owner_id) === Number(user?.id);
        const partnerName = isOwner ? (ratingOffer.proposer_name || 'Trading Partner') : (ratingOffer.owner_name || 'Seller');

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
            <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-2xl text-slate-900 dark:text-slate-100 max-h-[92vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-1.5 font-bold text-sm">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
                  <span>Rate Trading Experience</span>
                </div>
                <button onClick={() => setRatingOffer(null)} className="border-0 bg-transparent text-slate-400 hover:text-slate-600 cursor-pointer text-base">
                  &times;
                </button>
              </div>

              <p className="text-xs text-slate-500 mb-3">
                How was your physical handover and barter exchange with <strong>{partnerName}</strong>?
              </p>

              {/* Star Rating */}
              <div className="flex justify-center items-center gap-2 mb-4 py-2 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
                {[1, 2, 3, 4, 5].map(star => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRatingScore(star)}
                    className="p-1 border-0 bg-transparent cursor-pointer hover:scale-110 transition-transform"
                  >
                    <Star
                      className={`w-6 h-6 ${
                        star <= ratingScore
                          ? 'fill-amber-400 text-amber-500'
                          : 'text-slate-300 dark:text-slate-600'
                      }`}
                    />
                  </button>
                ))}
              </div>

              {/* Quick Tags */}
              <div className="mb-3">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Highlight Trader Strengths:
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {['Pristine Condition', 'Prompt Meetup', 'Honest Description', 'Smooth Handover', 'Polite & Verified'].map(tag => {
                    const isSelected = ratingTags.includes(tag);
                    return (
                      <button
                        type="button"
                        key={tag}
                        onClick={() => {
                          if (isSelected) {
                            setRatingTags(ratingTags.filter(t => t !== tag));
                          } else {
                            setRatingTags([...ratingTags, tag]);
                          }
                        }}
                        className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-sky-600 text-white border-transparent'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Comment */}
              <div className="mb-4">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Review Comment (Optional)
                </label>
                <textarea
                  value={ratingComment}
                  onChange={e => setRatingComment(e.target.value)}
                  placeholder="Share details about the exchange..."
                  rows={2}
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none focus:border-sky-500"
                />
              </div>

              <button
                type="button"
                onClick={handleRateSubmit}
                className="w-full py-2.5 rounded-xl text-xs font-bold text-white bg-sky-600 hover:bg-sky-500 border-0 cursor-pointer shadow-sm transition-colors"
              >
                Submit Review
              </button>
            </div>
          </div>
        );
      })()}

      {/* User Edit Listing Modal */}
      {editingItem && (
        <UserEditListingModal
          item={editingItem}
          onClose={() => setEditingItem(null)}
          onUpdated={() => {
            setToastMsg('Listing updated successfully!');
            loadData();
          }}
        />
      )}
    </div>
  );
}
