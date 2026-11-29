import React, { useState, useEffect } from 'react';
import { X, ShieldCheck, BadgeCheck, CheckCircle2, Award, Phone, FileText, UploadCloud, Clock, AlertTriangle, ArrowUpRight, Sparkles, Building2, MapPin, RefreshCw } from 'lucide-react';

export default function KycModal({ user, onClose, onSuccess }) {
  const [kycData, setKycData] = useState(null);
  const [fetchingStatus, setFetchingStatus] = useState(true);

  // Form states
  const [tier, setTier] = useState('2');
  const [ninBvn, setNinBvn] = useState(user?.nin_bvn || '');
  const [bvnNumber, setBvnNumber] = useState('');
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [idType, setIdType] = useState('NIN');
  const [businessName, setBusinessName] = useState(user?.business_name || '');
  const [businessAddress, setBusinessAddress] = useState(user?.business_address || '');
  const [cacNumber, setCacNumber] = useState('');
  const [idFile, setIdFile] = useState(null);
  const [idPreview, setIdPreview] = useState(null);
  const [cacPreview, setCacPreview] = useState(null);
  const [proofAddressPreview, setProofAddressPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [kycProgress, setKycProgress] = useState(0);
  const [kycStep, setKycStep] = useState(0);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  // Upgrade form toggle (for approved Tier 2 traders)
  const [showUpgradeForm, setShowUpgradeForm] = useState(false);
  const [viewingTierTab, setViewingTierTab] = useState('2');

  useEffect(() => {
    let isMounted = true;
    const authHeaders = user?.id ? { 'Authorization': `Bearer ${user.id}:${user.email || ''}` } : {};
    const statusQuery = user?.id ? `&user_id=${encodeURIComponent(user.id)}&email=${encodeURIComponent(user.email || '')}` : '';

    fetch(`/api/kyc.php?action=status${statusQuery}`, {
      headers: authHeaders,
      credentials: 'include'
    })
      .then(r => {
        if (!r.ok) {
          return fetch(`/api/kyc/status${user?.id ? `?user_id=${encodeURIComponent(user.id)}` : ''}`, {
            headers: authHeaders,
            credentials: 'include'
          }).catch(() => r);
        }
        return r;
      })
      .then(r => r.json())
      .then(json => {
        if (isMounted && json.success) {
          const d = json.data || json;
          setKycData(d);
          if (d.verification) {
            if (d.verification.full_name) setFullName(d.verification.full_name);
            if (d.verification.phone) setPhone(d.verification.phone);
            if (d.verification.nin_bvn) setNinBvn(d.verification.nin_bvn);
            if (d.verification.business_name) setBusinessName(d.verification.business_name);
            if (d.verification.business_address) setBusinessAddress(d.verification.business_address);
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (isMounted) setFetchingStatus(false);
      });
    return () => { isMounted = false; };
  }, [user]);

  const currentStatus = kycData?.kyc_status || user?.kyc_status || 'unverified';
  const currentTier = Number(kycData?.kyc_tier || user?.kyc_tier || 1);
  const verification = kycData?.verification;

  const compressAndSet = (file, setter) => {
    if (!file) return;
    if (file.type === 'application/pdf') {
      const reader = new FileReader();
      reader.onload = (ev) => setter(ev.target.result);
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const MAX_DIM = 1600;
        let width = img.width;
        let height = img.height;
        if (width > MAX_DIM || height > MAX_DIM) {
          if (width > height) {
            height = Math.round((height * MAX_DIM) / width);
            width = MAX_DIM;
          } else {
            width = Math.round((width * MAX_DIM) / height);
            height = MAX_DIM;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        setter(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => setter(ev.target.result);
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setIdFile(file);
    compressAndSet(file, setIdPreview);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const targetTier = showUpgradeForm || currentStatus === 'approved' ? 3 : parseInt(tier, 10);

    if (targetTier === 2) {
      const cleanNin = ninBvn.trim().replace(/\D/g, '');
      const cleanBvn = bvnNumber.trim().replace(/\D/g, '');
      if (!cleanNin || cleanNin.length !== 11) {
        setError('Please provide a valid 11-digit National Identification Number (NIN).');
        setLoading(false);
        return;
      }
      if (!cleanBvn || cleanBvn.length !== 11) {
        setError('Please provide a valid 11-digit Bank Verification Number (BVN).');
        setLoading(false);
        return;
      }
      if (!idPreview) {
        setError('NIN Card or NIMC Slip upload is compulsory for Tier 2 verification.');
        setLoading(false);
        return;
      }
    }

    if (targetTier === 3) {
      if (!businessName.trim()) {
        setError('Registered business or store name is required for Tier 3 Merchant status.');
        setLoading(false);
        return;
      }
      if (!cacNumber.trim()) {
        setError('CAC Registration Number is mandatory for Tier 3.');
        setLoading(false);
        return;
      }
      if (!cacPreview) {
        setError('CAC Registration Document upload is mandatory for Tier 3.');
        setLoading(false);
        return;
      }
      if (!proofAddressPreview) {
        setError('Proof of Address upload is mandatory for Tier 3.');
        setLoading(false);
        return;
      }
    }

    setKycStep(1);
    setKycProgress(10);

    const interval = setInterval(() => {
      setKycProgress(p => (p >= 92 ? 92 : p + 3));
    }, 120);

    const k1 = setTimeout(() => setKycStep(2), 1400);
    const k2 = setTimeout(() => setKycStep(3), 2800);

    try {
      const submitPayload = JSON.stringify({
        user_id: user?.id,
        user_email: user?.email,
        tier: targetTier,
        full_name: fullName || user?.full_name || 'Trader',
        phone: phone || user?.phone || '',
        nin_bvn: (ninBvn || user?.nin_bvn || '').trim(),
        bvn_number: bvnNumber.trim(),
        id_type: 'NIN',
        id_document_data: idPreview || undefined,
        business_name: businessName.trim(),
        business_address: businessAddress.trim(),
        cac_number: cacNumber.trim(),
        cac_document_data: cacPreview || undefined,
        proof_of_address_data: proofAddressPreview || undefined
      });

      const requestHeaders = {
        'Content-Type': 'application/json',
        ...(user?.id ? { 'Authorization': `Bearer ${user.id}:${user.email || ''}` } : {})
      };

      const executeSubmit = async () => {
        let response;
        try {
          response = await fetch('/api/kyc.php?action=submit', {
            method: 'POST',
            headers: requestHeaders,
            credentials: 'include',
            body: submitPayload
          });
        } catch (_) {
          // Network failure on php endpoint, proceed to fallback
        }

        if (!response || !response.ok) {
          try {
            const nodeResponse = await fetch('/api/kyc/submit', {
              method: 'POST',
              headers: requestHeaders,
              credentials: 'include',
              body: submitPayload
            });
            if (nodeResponse.ok || !response) {
              response = nodeResponse;
            }
          } catch (_) {
            // Keep original response if fallback fails as well
          }
        }
        return response;
      };

      // 4.5-second processing window
      const [res] = await Promise.all([
        executeSubmit(),
        new Promise(resolve => setTimeout(resolve, 4500))
      ]);

      clearInterval(interval);
      clearTimeout(k1);
      clearTimeout(k2);
      setKycProgress(100);

      let data;
      try {
        data = await res.json();
      } catch (_) {
        throw new Error(`Server returned error status (${res.status}). Please check your connection.`);
      }
      setLoading(false);

      if (data.success) {
        setSubmitted(true);
        onSuccess && onSuccess(data.data);
      } else {
        setError(data.message || 'Verification could not be submitted.');
      }
    } catch (err) {
      clearInterval(interval);
      clearTimeout(k1);
      clearTimeout(k2);
      setLoading(false);
      setError(err.message || 'Connection error while submitting verification.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
      <div className="w-full max-w-md rounded-2xl border shadow-2xl p-6 overflow-hidden flex flex-col bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 max-h-[90vh] overflow-y-auto relative">
        {/* Full-Modal Identity Verification Overlay */}
        {loading && (
          <div className="absolute inset-0 z-50 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs rounded-2xl flex flex-col items-center justify-center p-6 text-center animate-in fade-in">
            <div className="w-16 h-16 rounded-2xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 flex items-center justify-center mb-4 text-sky-600 dark:text-sky-400 shadow-sm">
              <RefreshCw className="w-8 h-8 animate-spin" />
            </div>
            <h4 className="font-bold text-base text-slate-900 dark:text-white mb-1">
              Verifying &amp; Encrypting KYC Dossier
            </h4>
            <p className="text-xs text-slate-500 max-w-xs mx-auto mb-4 leading-relaxed">
              {kycStep <= 1 && "Encrypting government identification data and uploaded documents..."}
              {kycStep === 2 && "Validating NIN / BVN check digits against identity registers..."}
              {kycStep >= 3 && "Transmitting encrypted compliance dossier to DFQ AML / Risk Desk..."}
            </p>
            {/* Progress Bar */}
            <div className="w-64 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mb-2 border border-slate-200 dark:border-slate-700">
              <div
                className="h-full bg-sky-600 transition-all duration-150 rounded-full"
                style={{ width: `${kycProgress}%` }}
              />
            </div>
            <span className="text-[11px] font-mono font-bold text-sky-600 dark:text-sky-400">{kycProgress}% verified</span>
          </div>
        )}

        {/* Header */}
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <div className={`p-2 rounded-xl text-white shadow-sm ${
              currentStatus === 'approved'
                ? 'bg-emerald-600 shadow-emerald-500/20'
                : currentStatus === 'pending_review'
                ? 'bg-amber-600 shadow-amber-500/20'
                : 'bg-sky-600 shadow-sky-500/20'
            }`}>
              {currentStatus === 'approved' ? (
                <BadgeCheck className="w-4 h-4" />
              ) : currentStatus === 'pending_review' ? (
                <Clock className="w-4 h-4" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
            </div>
            <div>
              <h3 className="font-bold text-sm tracking-tight text-slate-900 dark:text-white">
                {currentStatus === 'approved'
                  ? showUpgradeForm ? 'Upgrade to Tier 3 Pro Storefront' : 'Verified Trader Profile'
                  : currentStatus === 'pending_review'
                  ? 'Identity Verification Under Review'
                  : 'Trader Identity & NIN Verification'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-0">
                {currentStatus === 'approved'
                  ? showUpgradeForm ? 'Submit business details to unlock high-volume merchant tier' : 'Your DFQ trust credentials and trade tier'
                  : currentStatus === 'pending_review'
                  ? 'Your submission is queued with the compliance desk'
                  : 'Required by compliance before posting marketplace listings'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 border-0 bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 1. STATE: SUBMITTED (JUST NOW) OR ALREADY PENDING REVIEW */}
        {(submitted || (currentStatus === 'pending_review' && !showUpgradeForm)) ? (
          <div className="py-4 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto shadow-sm">
              <Clock className="w-7 h-7 animate-pulse" />
            </div>

            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300 mb-2">
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
                <span>Under Review by Compliance Desk</span>
              </div>
              <h4 className="font-bold text-base text-slate-900 dark:text-white mb-1">
                Your Details Have Been Submitted
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-sm mx-auto">
                We have received your verification application. An administrator is currently reviewing your documents and NIN/BVN records.
              </p>
            </div>

            {/* Submission Summary Card */}
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-left text-xs space-y-2">
              <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                <span>Target Tier:</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  Tier {verification?.tier || user?.kyc_tier || 2} ({verification?.tier === 3 ? 'Pro Storefront' : 'Verified Trader'})
                </span>
              </div>
              <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                <span>Legal Name:</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {verification?.full_name || user?.full_name || 'Trader'}
                </span>
              </div>
              <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                <span>ID Document / Slip:</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {verification?.id_type || 'NIN Slip'} ({verification?.id_document_path ? 'Attached' : 'Information only'})
                </span>
              </div>
              <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                <span>Submitted On:</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {new Date(verification?.created_at || Date.now()).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}
                </span>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              You will receive an in-app notification once the review is completed. Marketplace listing will be enabled automatically upon approval.
            </p>

            <button
              onClick={onClose}
              className="w-full py-2.5 rounded-xl text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white border-0 cursor-pointer shadow-sm transition-colors"
            >
              Understood
            </button>
          </div>
        ) : currentStatus === 'approved' && !showUpgradeForm ? (
          /* 2. STATE: APPROVED (TIER 2 OR TIER 3) */
          <div className="py-2 space-y-4">
            {/* Verified Status Banner */}
            <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/40">
              <div className="flex items-center gap-2.5 mb-2">
                <div className="p-1.5 rounded-lg bg-emerald-600 text-white">
                  <BadgeCheck className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-emerald-950 dark:text-emerald-200 m-0">
                    {currentTier >= 3 ? 'Tier 3 Pro Storefront Verified' : 'Tier 2 Verified Trader'}
                  </h4>
                  <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                    {currentTier >= 3 ? 'Gold Seal Merchant Badge Active' : 'Blue Shield Badge Active'}
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-emerald-800 dark:text-emerald-300/90 mb-0 leading-relaxed">
                {currentTier >= 3
                  ? 'Your account is certified as a Tier 3 Pro Storefront with unlimited listing allowance, unlimited valuation caps, and prominent Gold Seal merchant badging.'
                  : 'Your NIN identity has been verified by compliance. You are approved with Blue Shield status to publish up to 10 listings valued up to ₦1,500,000 each.'}
              </p>
            </div>

            {/* Unlocked Privileges Breakdown */}
            <div className="space-y-2 text-xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {currentTier >= 3 ? 'Active Tier 3 Merchant Privileges' : 'Active Tier 2 Trader Privileges'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <CheckCircle2 className={`w-3.5 h-3.5 ${currentTier >= 3 ? 'text-amber-500' : 'text-emerald-500'} shrink-0`} />
                  <span>{currentTier >= 3 ? 'Gold Seal Merchant badge' : 'Blue Shield Verified badge'}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <CheckCircle2 className={`w-3.5 h-3.5 ${currentTier >= 3 ? 'text-amber-500' : 'text-emerald-500'} shrink-0`} />
                  <span>{currentTier >= 3 ? 'Unlimited active marketplace listings' : 'Up to 10 active listings'}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <CheckCircle2 className={`w-3.5 h-3.5 ${currentTier >= 3 ? 'text-amber-500' : 'text-emerald-500'} shrink-0`} />
                  <span>{currentTier >= 3 ? 'Unlimited valuation (Vehicles, Machinery)' : 'Max ₦1,500,000 valuation per item'}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <CheckCircle2 className={`w-3.5 h-3.5 ${currentTier >= 3 ? 'text-amber-500' : 'text-emerald-500'} shrink-0`} />
                  <span>{currentTier >= 3 ? 'Unlimited escrow top-up volume' : 'Up to ₦1,000,000 escrow top-up'}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <CheckCircle2 className={`w-3.5 h-3.5 ${currentTier >= 3 ? 'text-amber-500' : 'text-emerald-500'} shrink-0`} />
                  <span>Official digital pawn ticket generator</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <CheckCircle2 className={`w-3.5 h-3.5 ${currentTier >= 3 ? 'text-amber-500' : 'text-emerald-500'} shrink-0`} />
                  <span>{currentTier >= 3 ? 'Dedicated storefront profile & branding' : 'Free Anti-Theft IMEI/Serial checks'}</span>
                </div>
              </div>
            </div>

            {/* Upgrade Option for Tier 2 */}
            {currentTier < 3 ? (
              <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-800/80 bg-amber-50/50 dark:bg-amber-950/30">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-1.5 font-bold text-xs text-amber-900 dark:text-amber-200">
                    <Award className="w-4 h-4 text-amber-600" />
                    <span>Tier 3: Pro Storefront Upgrade</span>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-200 dark:bg-amber-900 text-amber-800 dark:text-amber-200">
                    Gold Seal
                  </span>
                </div>
                <p className="text-[11px] text-amber-800 dark:text-amber-300/80 mb-2 leading-relaxed">
                  Have a registered business or physical retail store? Upgrade to lift the 10-item cap, unlock unlimited valuation (vehicles, heavy machinery), and get a branded storefront.
                </p>
                <div className="grid grid-cols-2 gap-1 text-[10px] font-medium text-amber-900 dark:text-amber-200 mb-3">
                  <div>✓ Unlimited active listings</div>
                  <div>✓ Unlimited item valuation</div>
                  <div>✓ Store address &amp; banner</div>
                  <div>✓ Expedited escrow payouts</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowUpgradeForm(true);
                    setTier('3');
                  }}
                  className="w-full py-2 px-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-semibold text-xs border-0 cursor-pointer shadow-sm flex items-center justify-center gap-1.5 transition-all"
                >
                  <span>Apply for Tier 3 Pro Storefront</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : null}

            <button
              onClick={onClose}
              className="w-full py-2.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border-0 cursor-pointer transition-colors"
            >
              Close
            </button>
          </div>
        ) : showUpgradeForm ? (
          /* 3. STATE: UPGRADE TO TIER 3 FORM */
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs">
              <div className="font-bold text-amber-900 dark:text-amber-200 mb-1 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                <span>Tier 3 Pro Storefront &amp; Merchant Upgrade</span>
              </div>
              <p className="text-[11px] text-amber-800 dark:text-amber-300 mb-2 leading-relaxed">
                Provide your commercial business registration and store details to unlock high-volume merchant privileges:
              </p>
              <div className="grid grid-cols-2 gap-1.5 text-[10px] font-medium text-amber-900 dark:text-amber-200 pt-1 border-t border-amber-200/60 dark:border-amber-800/60">
                <div>✓ ♾️ Unlimited Active Listings</div>
                <div>✓ 💎 Unlimited Item Valuation</div>
                <div>✓ 🏆 Gold Seal Merchant Badge</div>
                <div>✓ 🏪 Branded Storefront Profile</div>
                <div>✓ ⚡ Priority Search Ranking</div>
                <div>✓ 🚀 Expedited Escrow Settlement</div>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 text-red-700 dark:text-red-400 text-xs">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                Registered Store / Business Name *
              </label>
              <div className="relative">
                <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  required
                  value={businessName}
                  onChange={e => setBusinessName(e.target.value)}
                  placeholder="e.g. Apex Gadgets &amp; Phones Ltd"
                  className="w-full pl-9 pr-3 py-2 text-xs border rounded-xl outline-none border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:border-amber-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                Physical Store Address *
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  required
                  value={businessAddress}
                  onChange={e => setBusinessAddress(e.target.value)}
                  placeholder="e.g. Shop B12, Computer Village, Ikeja, Lagos"
                  className="w-full pl-9 pr-3 py-2 text-xs border rounded-xl outline-none border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:border-amber-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                CAC Business Registration Number *
              </label>
              <input
                type="text"
                required
                value={cacNumber}
                onChange={e => setCacNumber(e.target.value)}
                placeholder="RC / BN Number (e.g. BN-1234567)"
                className="w-full px-3 py-2 text-xs border rounded-xl outline-none font-mono border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                CAC Registration Document *
              </label>
              <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-3 text-center bg-slate-50 dark:bg-slate-800/40 relative">
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={e => compressAndSet(e.target.files?.[0], setCacPreview)}
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                />
                {cacPreview ? (
                  <div className="flex items-center justify-center gap-2 text-xs font-medium text-emerald-600">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>CAC document attached ready for review</span>
                  </div>
                ) : (
                  <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
                    <UploadCloud className="w-4 h-4 text-amber-500" />
                    <span>Upload CAC registration certificate (Image or PDF)</span>
                  </div>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                Proof of Address (Utility Bill / Tenancy / Bank Statement) *
              </label>
              <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-3 text-center bg-slate-50 dark:bg-slate-800/40 relative">
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={e => compressAndSet(e.target.files?.[0], setProofAddressPreview)}
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                />
                {proofAddressPreview ? (
                  <div className="flex items-center justify-center gap-2 text-xs font-medium text-emerald-600">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Proof of Address attached ready for review</span>
                  </div>
                ) : (
                  <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
                    <UploadCloud className="w-4 h-4 text-amber-500" />
                    <span>Upload Proof of Address (Image or PDF)</span>
                  </div>
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowUpgradeForm(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 bg-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-50 cursor-pointer"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2 rounded-xl text-xs font-semibold text-white border-0 cursor-pointer shadow-sm bg-amber-600 hover:bg-amber-500 transition-all flex items-center gap-1.5"
              >
                <Award className="w-3.5 h-3.5" />
                <span>{loading ? 'Submitting Upgrade...' : 'Submit Tier 3 Upgrade'}</span>
              </button>
            </div>
          </form>
        ) : (
          /* 4. STATE: UNVERIFIED OR REJECTED (INITIAL APPLICATION FORM) */
          <>
            {/* Rejection notice if previously rejected */}
            {currentStatus === 'rejected' && (
              <div className="p-3 mb-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs">
                <div className="font-bold text-red-800 dark:text-red-300 flex items-center gap-1.5 mb-0.5">
                  <AlertTriangle className="w-4 h-4 text-red-500" />
                  <span>Previous Application Not Approved</span>
                </div>
                <p className="text-red-700 dark:text-red-400 mb-0">
                  {verification?.rejection_reason || 'Please ensure your NIN / ID matches your legal name and the document photo is clear before re-submitting.'}
                </p>
              </div>
            )}

            {/* Interactive KYC Tier Privileges Guide */}
            <div className="mb-4 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Privileges &amp; Limits by KYC Level
                </span>
                <span className="text-[10px] text-sky-600 dark:text-sky-400 font-semibold">
                  Tap level to compare
                </span>
              </div>

              {/* Tier selector pills */}
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl mb-3 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setViewingTierTab('1')}
                  className={`py-1.5 px-2 rounded-lg border-0 cursor-pointer text-center transition-all ${
                    viewingTierTab === '1'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'bg-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Tier 1: Basic
                </button>
                <button
                  type="button"
                  onClick={() => setViewingTierTab('2')}
                  className={`py-1.5 px-2 rounded-lg border-0 cursor-pointer text-center transition-all ${
                    viewingTierTab === '2'
                      ? 'bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-xs'
                      : 'bg-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Tier 2: Verified ⭐
                </button>
                <button
                  type="button"
                  onClick={() => setViewingTierTab('3')}
                  className={`py-1.5 px-2 rounded-lg border-0 cursor-pointer text-center transition-all ${
                    viewingTierTab === '3'
                      ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-xs'
                      : 'bg-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Tier 3: Merchant
                </button>
              </div>

              {/* Tier 1 Details */}
              {viewingTierTab === '1' && (
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">Tier 1 — Basic Member</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-bold">Current</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-400 pt-1">
                    <div>• <strong>Listing Rights:</strong> Browse only (No public posts)</div>
                    <div>• <strong>Item Valuation:</strong> Capped at ₦50,000</div>
                    <div>• <strong>Escrow Cash Top-Up:</strong> Up to ₦20,000 max</div>
                    <div>• <strong>Pawn Tickets:</strong> Disabled</div>
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mb-0 pt-1 border-t border-slate-100 dark:border-slate-800">
                    To safeguard our peer-to-peer exchange against ghost sellers and fraud, identity verification is required before listing items.
                  </p>
                </div>
              )}

              {/* Tier 2 Details */}
              {viewingTierTab === '2' && (
                <div className="p-3 rounded-xl border border-sky-200 dark:border-sky-800 bg-white dark:bg-slate-900 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 font-bold text-sky-700 dark:text-sky-300">
                      <ShieldCheck className="w-4 h-4 text-sky-600" />
                      <span>Tier 2 — Verified Trader (Applying Now)</span>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 font-bold">Blue Shield</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-700 dark:text-slate-300 pt-1">
                    <div>• <strong>Active Listings:</strong> Up to 10 active items</div>
                    <div>• <strong>Item Valuation:</strong> Up to ₦1,500,000 each</div>
                    <div>• <strong>Escrow Cash Top-Up:</strong> Up to ₦1,000,000 / deal</div>
                    <div>• <strong>Pawn Tickets:</strong> Official printable tickets</div>
                    <div>• <strong>Trust Badge:</strong> Blue Shield on all cards</div>
                    <div>• <strong>Anti-Theft Check:</strong> Free Serial/IMEI verifier</div>
                  </div>
                  <p className="text-[10px] text-sky-600 dark:text-sky-400 mb-0 pt-1 border-t border-slate-100 dark:border-slate-800 font-medium">
                    Verified through National Identification Number (NIN), BVN, and NIMC slip verification.
                  </p>
                </div>
              )}

              {/* Tier 3 Details */}
              {viewingTierTab === '3' && (
                <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 font-bold text-amber-700 dark:text-amber-300">
                      <Award className="w-4 h-4 text-amber-600" />
                      <span>Tier 3 — Pro Storefront Merchant</span>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 font-bold">Gold Seal</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-700 dark:text-slate-300 pt-1">
                    <div>• <strong>Active Listings:</strong> ♾️ Unlimited listings</div>
                    <div>• <strong>Item Valuation:</strong> ♾️ Unlimited (Vehicles/Cars)</div>
                    <div>• <strong>Escrow Volume:</strong> ♾️ Unlimited volume</div>
                    <div>• <strong>Storefront:</strong> Custom profile &amp; address</div>
                    <div>• <strong>Search Boost:</strong> Priority ranking &amp; spotlight</div>
                    <div>• <strong>Fast Settlements:</strong> Direct merchant bank release</div>
                  </div>
                  <p className="text-[10px] text-amber-600 dark:text-amber-400 mb-0 pt-1 border-t border-slate-100 dark:border-slate-800 font-medium">
                    Designed for registered retail merchants and pawnshops. Requires CAC registration and physical store address.
                  </p>
                </div>
              )}
            </div>

            {/* Current Application Target Banner */}
            <div className="p-3 mb-4 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/40">
              <div className="flex items-center gap-2 font-bold text-xs text-sky-800 dark:text-sky-300 mb-1">
                <BadgeCheck className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                <span>Tier 2 Trader Verification Form</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mb-0 leading-relaxed">
                Provide your legal identity details below to unlock your Blue Shield badge and 10 active listings up to ₦1.5M. Both your 11-digit NIN (with card/slip upload) and 11-digit BVN are required.
              </p>
            </div>

            {error && (
              <div className="p-3 mb-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 text-xs">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                    Full Legal Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={e => setFullName(e.target.value)}
                    placeholder="As shown on ID"
                    className="w-full px-3 py-2 text-xs border rounded-xl outline-none border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={e => setPhone(e.target.value)}
                    placeholder="08031234567"
                    className="w-full px-3 py-2 text-xs border rounded-xl outline-none border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:border-sky-500"
                  />
                </div>
              </div>

              {/* National Identification Number (NIN) */}
              <div>
                <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  National Identification Number (NIN) *
                </label>
                <input
                  type="text"
                  required
                  maxLength={11}
                  value={ninBvn}
                  onChange={e => setNinBvn(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 11-digit NIN"
                  className="w-full px-3 py-2 text-xs border rounded-xl outline-none font-mono border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:border-sky-500"
                />
              </div>

              {/* Upload NIN Card / Slip (Compulsory) */}
              <div>
                <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  Upload NIN Card or NIMC Slip * (Compulsory)
                </label>
                <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-3 text-center bg-slate-50 dark:bg-slate-800/40 relative hover:border-sky-400 transition-colors">
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={handleFileChange}
                    className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                  />
                  {idPreview ? (
                    <div className="flex items-center justify-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>NIN Document Attached &amp; Ready for Review</span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
                      <UploadCloud className="w-4 h-4 text-sky-500" />
                      <span>Click to upload clear photo of NIN Card or NIMC Slip</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Bank Verification Number (BVN) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Bank Verification Number (BVN) *
                  </label>
                  <span className="text-[10px] text-slate-400">Strictly for identity match</span>
                </div>
                <input
                  type="text"
                  required
                  maxLength={11}
                  value={bvnNumber}
                  onChange={e => setBvnNumber(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 11-digit BVN"
                  className="w-full px-3 py-2 text-xs border rounded-xl outline-none font-mono border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:border-sky-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 bg-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-2 rounded-xl text-xs font-semibold text-white border-0 cursor-pointer shadow-sm bg-sky-600 hover:bg-sky-500 transition-all flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{loading ? 'Submitting...' : 'Submit for Admin Review'}</span>
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
