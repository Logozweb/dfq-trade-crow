import React, { useState, useEffect } from 'react';
import {
  X, Check, AlertTriangle, ShieldCheck, User, Mail, Phone, MapPin,
  Calendar, Coins, Tag, FileText, CheckCircle2, Copy, ExternalLink,
  Edit3, ArrowLeftRight, Clock, Eye, Download, ShieldAlert, Sparkles
} from 'lucide-react';
import { inspectHardwareSerialClient } from '../utils/hardwareValidator';

export default function AdminListingReviewModal({
  item,
  onClose,
  onApprove,
  onReject,
  onEdit
}) {
  if (!item) return null;

  const initialGallery = Array.isArray(item.gallery) && item.gallery.length > 0
    ? item.gallery
    : (() => {
        try {
          const parsed = JSON.parse(item.gallery_json || '[]');
          return Array.isArray(parsed) && parsed.length > 0 ? parsed : [item.image_path];
        } catch {
          return [item.image_path].filter(Boolean);
        }
      })();

  const [selectedImage, setSelectedImage] = useState(initialGallery[0] || item.image_path || 'assets/img/phone.svg');
  const [rejectReason, setRejectReason] = useState(
    item.admin_review_notes && item.status === 'rejected'
      ? item.admin_review_notes
      : 'Item photo unclear or price estimate requires adjustment to reflect current market value.'
  );
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [copiedField, setCopiedField] = useState(null);
  const [serialAudit, setSerialAudit] = useState(null);

  useEffect(() => {
    if (!item?.serial_imei) return;
    const clientCheck = inspectHardwareSerialClient(item.serial_imei);
    setSerialAudit({
      valid: clientCheck.valid,
      type: clientCheck.type,
      summary: clientCheck.valid ? `Authentic ${clientCheck.type} Checksum Passed` : clientCheck.error,
      details: clientCheck
    });
    fetch(`/api/items/check_serial?serial=${encodeURIComponent(item.serial_imei)}`)
      .catch(() => fetch(`/api/items.php?action=check_serial&serial=${encodeURIComponent(item.serial_imei)}`))
      .then(r => r.json())
      .then(data => {
        if (data && (data.success || data.type)) {
          setSerialAudit(data);
        }
      })
      .catch(() => {});
  }, [item?.serial_imei]);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');

  const formatNaira = (val) => '₦' + Number(val || 0).toLocaleString('en-NG');

  const handleCopy = (text, fieldName) => {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2500);
  };

  const handleApproveClick = async () => {
    setActionLoading(true);
    setError('');
    try {
      await onApprove(item.id, item.title);
      setActionLoading(false);
      onClose();
    } catch (err) {
      setActionLoading(false);
      setError('Failed to approve listing. Please try again.');
    }
  };

  const handleRejectClick = async () => {
    if (!rejectReason.trim()) {
      setError('Please provide a reason for disapproval so the seller knows what to adjust.');
      return;
    }
    setActionLoading(true);
    setError('');
    try {
      await onReject(item.id, item.title, rejectReason.trim());
      setActionLoading(false);
      onClose();
    } catch (err) {
      setActionLoading(false);
      setError('Failed to disapprove listing.');
    }
  };

  const isReceiptPdf = item.receipt_path && item.receipt_path.toLowerCase().endsWith('.pdf');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/75 backdrop-blur-xs animate-in fade-in">
      <div className="relative w-full max-w-4xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col text-slate-900 dark:text-slate-100">
        
        {/* Header Bar */}
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-800/40">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-xl text-white shadow-sm ${
              item.status === 'Active'
                ? 'bg-emerald-600 shadow-emerald-500/20'
                : item.status === 'rejected'
                ? 'bg-rose-600 shadow-rose-500/20'
                : 'bg-amber-500 shadow-amber-500/20'
            }`}>
              <Tag className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-extrabold text-base tracking-tight text-slate-900 dark:text-white mb-0">
                  Listing Compliance Review
                </h3>
                <span className="px-2 py-0.5 rounded-md font-mono text-[11px] font-bold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  #{item.id}
                </span>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                  item.status === 'Active'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'
                    : item.status === 'rejected'
                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-300 dark:border-rose-700'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-700'
                }`}>
                  {item.status === 'pending_review'
                    ? 'Pending Admin Review'
                    : item.status === 'Active'
                    ? 'Live / Approved'
                    : item.status === 'rejected'
                    ? 'Disapproved'
                    : item.status}
                </span>
                {item.is_featured === 1 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 flex items-center gap-1 border border-amber-300">
                    <Sparkles className="w-2.5 h-2.5" />
                    Spotlight
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-0 mt-0.5">
                Submitted on {new Date(item.created_at || Date.now()).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(item);
                }}
                className="p-2 rounded-xl text-slate-500 hover:text-sky-600 hover:bg-sky-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 bg-transparent cursor-pointer transition-colors"
                title="Edit Details Before Deciding"
              >
                <Edit3 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border-0 bg-transparent cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1 text-xs">
          
          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 text-red-800 dark:text-red-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Top Two-Column Grid: Images + Core Attributes */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* Left: Photos & Gallery */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-sky-500" />
                  Listing Photo Gallery ({initialGallery.length})
                </span>
                <span className="text-[10px] text-slate-400">Click preview to enlarge</span>
              </div>

              {/* Main Photo Viewport */}
              <div className="relative aspect-4/3 w-full rounded-2xl bg-slate-100 dark:bg-slate-800 overflow-hidden border border-slate-200 dark:border-slate-700 shadow-inner group">
                <img
                  src={selectedImage}
                  alt={item.title}
                  className="w-full h-full object-contain bg-slate-900/5 dark:bg-black/20"
                  onError={(e) => { e.currentTarget.src = 'assets/img/phone.svg'; }}
                />
                <a
                  href={selectedImage}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-black/60 hover:bg-black/80 text-white text-[11px] font-semibold backdrop-blur-xs flex items-center gap-1 transition-all opacity-0 group-hover:opacity-100"
                >
                  <ExternalLink className="w-3 h-3" />
                  Full Size
                </a>
              </div>

              {/* Thumbnails row */}
              {initialGallery.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-1">
                  {initialGallery.map((imgUrl, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedImage(imgUrl)}
                      className={`relative w-16 h-16 rounded-xl overflow-hidden shrink-0 border-2 cursor-pointer transition-all ${
                        selectedImage === imgUrl
                          ? 'border-sky-500 ring-2 ring-sky-500/30'
                          : 'border-slate-200 dark:border-slate-700 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={imgUrl}
                        alt=""
                        className="w-full h-full object-cover"
                        onError={(e) => { e.currentTarget.src = 'assets/img/phone.svg'; }}
                      />
                    </button>
                  ))}
                </div>
              )}

              {/* Proof of Purchase / Receipt Section */}
              <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 dark:text-slate-200 text-xs flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-emerald-500" />
                    Proof of Ownership / Purchase Receipt
                  </span>
                  {item.receipt_path ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300">
                      Document Attached
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300">
                      No Receipt Uploaded
                    </span>
                  )}
                </div>

                {item.receipt_path ? (
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <div className="flex items-center gap-2 overflow-hidden">
                      <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="truncate">
                        <div className="font-semibold text-slate-900 dark:text-white truncate">
                          {item.receipt_path.split('/').pop()}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {isReceiptPdf ? 'PDF Invoice / Receipt Document' : 'Image Receipt'}
                        </div>
                      </div>
                    </div>
                    <a
                      href={item.receipt_path}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950 text-sky-600 dark:text-sky-400 font-semibold text-xs border border-sky-200 dark:border-sky-800 hover:bg-sky-100 transition-colors flex items-center gap-1"
                    >
                      <Download className="w-3 h-3" />
                      <span>Inspect</span>
                    </a>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-0">
                    Trader did not attach a purchase invoice. For high-value electronics, check IMEI or anti-theft database before approving.
                  </p>
                )}
              </div>
            </div>

            {/* Right: Technical & Trade Details */}
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-1">
                  {item.title}
                </h2>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-slate-400" />
                    {item.location}
                  </span>
                  <span>&bull;</span>
                  <span className="font-medium text-slate-700 dark:text-slate-300">{item.category}</span>
                </div>
              </div>

              {/* Valuation & Mode Grid */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-sky-50/50 dark:bg-sky-950/20">
                  <span className="text-[10px] font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider block">
                    Estimated Valuation
                  </span>
                  <span className="text-base font-extrabold text-sky-700 dark:text-sky-300 mt-0.5 block">
                    {formatNaira(item.est_value)}
                  </span>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                    Trade Mode
                  </span>
                  <span className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 block capitalize">
                    {item.mode}
                  </span>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                    Item Condition
                  </span>
                  <span className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 block">
                    {item.item_condition || 'Neatly Used'}
                  </span>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                    Listing Type
                  </span>
                  <span className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 block">
                    {item.mode === 'Pawn / Quick Sale' ? 'Digital Pawn' : 'Peer-to-Peer Barter'}
                  </span>
                </div>
              </div>

              {/* Serial / IMEI / VIN Number & Authenticity Audit */}
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                      Hardware Serial / IMEI / VIN
                    </span>
                    <span className="font-mono font-bold text-sm text-slate-900 dark:text-white mt-0.5 block">
                      {item.serial_imei || 'Not Provided by Trader'}
                    </span>
                  </div>
                  {item.serial_imei && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopy(item.serial_imei, 'imei')}
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 cursor-pointer flex items-center gap-1 hover:bg-slate-100"
                      >
                        {copiedField === 'imei' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedField === 'imei' ? 'Copied' : 'Copy'}</span>
                      </button>
                      {serialAudit?.type === 'VIN' && (
                        <a
                          href={`https://vpic.nhtsa.dot.gov/decoder/Decoder?vin=${encodeURIComponent(item.serial_imei)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-xs text-sky-700 dark:text-sky-300 flex items-center gap-1 hover:bg-sky-100"
                          title="Open official NHTSA Vehicle Decoder"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>NHTSA Specs</span>
                        </a>
                      )}
                    </div>
                  )}
                </div>

                {/* Audit Result Pill */}
                {serialAudit && item.serial_imei && (
                  <div className={`p-2.5 rounded-lg text-xs border ${
                    serialAudit.flagged 
                      ? 'bg-red-50 dark:bg-red-950/40 border-red-300 text-red-800 dark:text-red-300'
                      : serialAudit.duplicate
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 text-amber-800 dark:text-amber-300'
                      : serialAudit.valid
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 text-emerald-800 dark:text-emerald-300'
                      : 'bg-slate-100 dark:bg-slate-800 border-slate-300 text-slate-700 dark:text-slate-300'
                  }`}>
                    <div className="flex items-center gap-1.5 font-bold">
                      {serialAudit.valid ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertTriangle className="w-4 h-4 text-amber-600" />}
                      <span>{serialAudit.type}: {serialAudit.valid ? 'Authentic Checksum Passed' : 'Checksum Unverified'}</span>
                    </div>
                    <div className="text-[11px] mt-0.5">
                      {serialAudit.type === 'VIN' && serialAudit.details?.make && (
                        <span>Manufacturer: <strong>{serialAudit.details.make}</strong> {serialAudit.details.model ? `(${serialAudit.details.year} ${serialAudit.details.model})` : ''} &bull; </span>
                      )}
                      {serialAudit.type === 'IMEI' && (
                        <span>{serialAudit.details?.bodyDesc || 'Cellular Device'} &bull; </span>
                      )}
                      {serialAudit.summary}
                    </div>
                  </div>
                )}
              </div>

              {/* Wanted Exchange Target */}
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-amber-50/30 dark:bg-amber-950/20">
                <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider block mb-1">
                  Desired Swap Target (Wanted):
                </span>
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-0">
                  {item.wanted || 'Open to all realistic offers'}
                </p>
              </div>

              {/* Digital Pawn Terms (If Applicable) */}
              {(item.mode === 'Pawn / Quick Sale' || item.pawn_advance) && (
                <div className="p-3.5 rounded-xl border border-purple-200 dark:border-purple-900/60 bg-purple-50/40 dark:bg-purple-950/20 space-y-2">
                  <div className="flex items-center gap-1.5 text-purple-700 dark:text-purple-300 font-bold text-xs">
                    <Coins className="w-3.5 h-3.5" />
                    <span>Collateral Pawn Specifications</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 block">Advance Cash</span>
                      <strong className="text-slate-900 dark:text-white">{formatNaira(item.pawn_advance)}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">Buyback Total</span>
                      <strong className="text-purple-700 dark:text-purple-300">{formatNaira(item.pawn_buyback)}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">Repayment Due</span>
                      <strong className="text-slate-900 dark:text-white">
                        {item.pawn_due_date ? new Date(item.pawn_due_date).toLocaleDateString() : '30 Days'}
                      </strong>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Full Item Description */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
            <span className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px] block">
              Full Submitted Description
            </span>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-slate-700 dark:text-slate-300 text-xs leading-relaxed whitespace-pre-wrap font-sans">
              {item.description || 'No detailed description provided.'}
            </div>
          </div>

          {/* Submitting Seller Dossier */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-sky-500" />
                Submitting Trader Profile &amp; KYC
              </span>
              <span className="text-[11px] text-slate-400">Trader ID #{item.user_id}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 block">Trader Name</span>
                <span className="font-bold text-slate-900 dark:text-white text-xs mt-0.5 block truncate">
                  {item.owner_name || 'Anonymous Trader'}
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 block">Email Address</span>
                <span className="font-medium text-slate-800 dark:text-slate-200 text-xs mt-0.5 block truncate">
                  {item.owner_email || 'Not available'}
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 block">Phone / WhatsApp</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200 text-xs mt-0.5 block truncate">
                  {item.owner_phone || 'Not available'}
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 block">KYC Verification</span>
                <span className={`inline-flex items-center gap-1 font-bold text-xs mt-0.5 ${
                  (item.owner_kyc_tier || 1) >= 3
                    ? 'text-amber-600'
                    : (item.owner_kyc_tier || 1) === 2
                    ? 'text-sky-600'
                    : 'text-slate-500'
                }`}>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Tier {item.owner_kyc_tier || 1} ({(item.owner_kyc_tier || 1) === 3 ? 'Gold Seal' : (item.owner_kyc_tier || 1) === 2 ? 'Blue Shield' : 'Unverified'})
                </span>
              </div>
            </div>
          </div>

          {/* Admin Decision Note / Disapproval Form */}
          {showRejectForm && (
            <div className="p-4 rounded-2xl border border-rose-300 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 space-y-3 animate-in fade-in">
              <div className="flex items-center justify-between">
                <span className="font-bold text-rose-800 dark:text-rose-300 text-xs flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-rose-600" />
                  Specify Disapproval / Rejection Reason
                </span>
                <button
                  type="button"
                  onClick={() => setShowRejectForm(false)}
                  className="text-xs text-slate-400 hover:text-slate-600 border-0 bg-transparent cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mb-0">
                This note will be transmitted directly to <strong>{item.owner_name}</strong> via in-app alert so they know exactly what details need correction.
              </p>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Explain what is missing or incorrect (e.g. Serial number mismatch, unclear receipt, unrealistic valuation)..."
                className="w-full p-2.5 rounded-xl text-xs border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-rose-500/20"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowRejectForm(false)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-xs cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleRejectClick}
                  disabled={actionLoading}
                  className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs border-0 cursor-pointer shadow-xs flex items-center gap-1.5"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Confirm Disapproval &amp; Notify Seller</span>
                </button>
              </div>
            </div>
          )}

        </div>

        {/* Modal Action Footer */}
        <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            {item.status === 'Active' ? (
              <span className="text-emerald-600 font-medium flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                This listing is currently LIVE on the public marketplace.
              </span>
            ) : item.status === 'rejected' ? (
              <span className="text-rose-600 font-medium flex items-center gap-1">
                <X className="w-3.5 h-3.5" />
                Listing is currently disapproved: {item.admin_review_notes || 'Rejection notice on file.'}
              </span>
            ) : (
              <span className="text-amber-600 font-medium flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                Awaiting compliance desk decision.
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 font-semibold text-xs cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Close
            </button>

            {!showRejectForm && (
              <button
                type="button"
                onClick={() => setShowRejectForm(true)}
                disabled={actionLoading}
                className="flex-1 sm:flex-none px-4 py-2 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-600 dark:bg-slate-800 dark:hover:bg-rose-950/40 text-slate-700 dark:text-slate-300 font-semibold text-xs border border-slate-200 dark:border-slate-700 cursor-pointer transition-colors flex items-center justify-center gap-1.5"
              >
                <X className="w-3.5 h-3.5 text-rose-500" />
                <span>Disapprove / Reject</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleApproveClick}
              disabled={actionLoading}
              className="flex-1 sm:flex-none px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs border-0 cursor-pointer shadow-sm hover:shadow transition-all flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>{item.status === 'Active' ? 'Re-Approve Listing' : 'Approve & Publish'}</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
