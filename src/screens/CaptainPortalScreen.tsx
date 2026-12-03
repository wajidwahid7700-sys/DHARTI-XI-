import React, { useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Edit3,
  Lock,
  LogOut,
  Receipt,
  Trophy,
  Upload,
  User,
  Users,
  XCircle,
} from 'lucide-react';
import { CameraModal } from '../components/CameraModal';
import { MobileShell, SafeImage } from '../components/MobileShell';
import { api, compressImageToDataUrl, uploadImage } from '../lib/api';
import type { PaymentMethod, Team, TournamentSettings } from '../types';

interface CaptainPortalScreenProps {
  team: Team;
  settings: TournamentSettings;
  token: string;
  onTeamUpdated: (team: Team) => void;
  onEditRejected: () => void;
  onLogout: () => void;
}

function formatDueRule(settings: TournamentSettings): string {
  if (settings.remaining_due_type === 'after_matches') {
    const count = settings.remaining_due_value || '1';
    return `After ${count} match(es)`;
  }
  if (settings.remaining_due_type === 'specific_date') {
    return settings.remaining_due_value
      ? `On ${settings.remaining_due_value}`
      : 'On specified tournament date';
  }
  return 'Before the tournament starts';
}

function formatDueRomanUrdu(settings: TournamentSettings): string {
  if (settings.remaining_due_type === 'after_matches') {
    const count = settings.remaining_due_value || '1';
    return `${count} match ke baad`;
  }
  if (settings.remaining_due_type === 'specific_date') {
    return settings.remaining_due_value
      ? `muqarrar tareekh (${settings.remaining_due_value}) par`
      : 'muqarrar tareekh par';
  }
  return 'tournament shuru hone se pehle';
}

export function CaptainPortalScreen({
  team,
  settings,
  token,
  onTeamUpdated,
  onEditRejected,
  onLogout,
}: CaptainPortalScreenProps) {
  const [tab, setTab] = useState<'status' | 'squad'>('status');
  const [method, setMethod] = useState<PaymentMethod>(team.payment_method || 'JazzCash');
  const [receiptUrl, setReceiptUrl] = useState(team.payment_receipt_url);
  const [txRef, setTxRef] = useState(team.payment_tx_ref);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [copiedAcc, setCopiedAcc] = useState(false);
  const [error, setError] = useState('');
  const receiptInputRef = useRef<HTMLInputElement | null>(null);

  const handleCopyAccount = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedAcc(true);
      setTimeout(() => setCopiedAcc(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleUploadReceipt = async (file: File) => {
    setError('');
    setUploading(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 1024);
      const url = await uploadImage(dataUrl, token);
      setReceiptUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Receipt upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleCameraReceipt = async (dataUrl: string) => {
    setError('');
    setUploading(true);
    try {
      const url = await uploadImage(dataUrl, token);
      setReceiptUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Receipt upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!method) {
      setError('Please choose JazzCash or Easypaisa.');
      return;
    }
    if (!receiptUrl) {
      setError('Please upload a payment receipt photograph.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.submitMyPayment(token, {
        payment_method: method,
        payment_receipt_url: receiptUrl,
        payment_tx_ref: txRef,
      });
      onTeamUpdated(res.team);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const advancePaid =
    team.payment_status === 'Payment Approved'
      ? team.advance_paid_amount || settings.advance_fee
      : 0;
  const remainingBalance = team.remaining_paid
    ? 0
    : Math.max(0, settings.total_fee - (advancePaid || settings.advance_fee));

  return (
    <MobileShell
      title={team.team_name}
      rightAction={
        <button
          type="button"
          onClick={onLogout}
          className="min-h-[44px] px-3 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 flex items-center gap-1.5 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      }
    >
      <div className="flex-1 p-5 pb-8 space-y-5">
        {/* Team Header Summary */}
        <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 flex items-center gap-3.5">
          <SafeImage
            src={team.logo_url || team.captain_photo_url}
            alt={team.team_name}
            className="w-14 h-14 rounded-2xl object-cover bg-white shrink-0"
            fallbackIcon={<Trophy className="w-6 h-6 text-emerald-700" />}
          />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <span className="font-mono-num font-bold text-emerald-800">{team.team_code}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{team.captain_name}</span>
            </div>
            <h2 className="font-display text-xl font-bold text-slate-950 uppercase truncate">
              {team.team_name}
            </h2>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 mt-0.5">
              <span>{team.players.length} Players</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                {team.roster_locked ? (
                  <>
                    <Lock className="w-3 h-3 text-amber-700" />
                    <span>Squad Locked</span>
                  </>
                ) : (
                  <span>Editable</span>
                )}
              </span>
            </div>
          </div>
        </div>

        {/* Navigation Switcher */}
        <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-slate-100 border border-slate-200">
          <button
            type="button"
            onClick={() => setTab('status')}
            className={`min-h-[44px] rounded-xl text-xs font-bold uppercase tracking-wide flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'status' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>Status & Payment</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('squad')}
            className={`min-h-[44px] rounded-xl text-xs font-bold uppercase tracking-wide flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'squad' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Squad ({team.players.length})</span>
          </button>
        </div>

        {tab === 'squad' ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600 px-1">
              <span>Registered Players</span>
              <span className="inline-flex items-center gap-1 text-amber-800">
                <Lock className="w-3.5 h-3.5" />
                {team.roster_locked ? 'Locked by Rule' : 'Unlocked'}
              </span>
            </div>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white">
              {team.players.map((p, idx) => (
                <div key={p.id || idx} className="p-3.5 flex items-center gap-3">
                  <span className="font-mono-num text-xs font-bold text-slate-400 w-5">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <SafeImage
                    src={p.photo_url}
                    alt={p.full_name}
                    className="w-11 h-11 rounded-xl object-cover bg-slate-50 shrink-0"
                    fallbackIcon={<User className="w-4 h-4 text-slate-400" />}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-slate-950 truncate">{p.full_name}</p>
                    <p className="text-xs text-slate-600">
                      {p.role}
                      {p.is_captain ? ' · Captain' : p.is_vice_captain ? ' · Vice Captain' : ''}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-5"
          >
            {/* 1. PENDING APPROVAL */}
            {team.registration_status === 'Pending Approval' ? (
              <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200 space-y-3">
                <div className="flex items-center gap-2.5 text-amber-900">
                  <Clock className="w-6 h-6 shrink-0" />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-amber-700">
                      Registration Status
                    </p>
                    <h3 className="font-display text-2xl font-bold uppercase">
                      Pending Approval
                    </h3>
                  </div>
                </div>
                <p className="text-sm text-amber-950 leading-relaxed">
                  Your team profile and locked roster ({team.players.length} players) have been submitted to the Dharti Cricket Club Admin Dashboard.
                </p>
                <p className="text-xs font-medium text-amber-900">
                  The Payment Dashboard will unlock automatically as soon as an administrator approves your team.
                </p>
              </div>
            ) : null}

            {/* 2. REJECTED */}
            {team.registration_status === 'Rejected' ? (
              <div className="p-5 rounded-2xl bg-red-50 border border-red-200 space-y-4">
                <div className="flex items-center gap-2.5 text-red-900">
                  <XCircle className="w-6 h-6 shrink-0" />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-red-700">
                      Registration Status
                    </p>
                    <h3 className="font-display text-2xl font-bold uppercase">Rejected</h3>
                  </div>
                </div>
                {team.admin_note ? (
                  <p className="text-sm font-medium text-red-950 bg-white/80 border border-red-200 rounded-xl p-3">
                    Admin Note: {team.admin_note}
                  </p>
                ) : null}
                <button
                  type="button"
                  onClick={onEditRejected}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-red-700 hover:bg-red-800 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Edit3 className="w-4 h-4" />
                  <span>Edit Team & Resubmit</span>
                </button>
              </div>
            ) : null}

            {/* 3. FINALIZED -> CONGRATULATIONS SCREEN + REMAINING FEE REMINDER */}
            {team.registration_status === 'Finalized' ? (
              <div className="space-y-4">
                <div className="rounded-3xl overflow-hidden border border-emerald-200 bg-white shadow-sm">
                  <div className="relative h-44 bg-emerald-950">
                    <SafeImage
                      src="/src/assets/images/tournament_trophy_crest_1796292481497.jpg"
                      alt="Tournament Trophy"
                      className="w-full h-full object-cover"
                      fallbackIcon={<Trophy className="w-10 h-10 text-amber-400" />}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-emerald-950 via-emerald-950/35 to-transparent" />
                    <div className="absolute bottom-3 left-4 right-4 text-white">
                      <p className="font-display text-xs font-bold tracking-[0.22em] text-amber-300 uppercase">
                        Official Entry Confirmed
                      </p>
                      <h3 className="font-display text-3xl font-bold uppercase tracking-wide">
                        CONGRATULATIONS!
                      </h3>
                    </div>
                  </div>
                  <div className="p-5 space-y-4">
                    <div className="space-y-1">
                      <p className="text-base font-bold text-slate-950">
                        Your Team Has Been Successfully Registered!
                      </p>
                      <p className="text-sm font-semibold text-emerald-800">
                        Welcome to DHARTI CRICKET CLUB B-LEVEL TOURNAMENT.
                      </p>
                    </div>

                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl bg-slate-50">
                      <div className="px-4 py-3 flex justify-between text-sm">
                        <span className="text-slate-600">Team Name</span>
                        <span className="font-bold text-slate-950">{team.team_name}</span>
                      </div>
                      <div className="px-4 py-3 flex justify-between text-sm">
                        <span className="text-slate-600">Captain Name</span>
                        <span className="font-bold text-slate-950">{team.captain_name}</span>
                      </div>
                      {team.captain_mobile ? (
                        <div className="px-4 py-3 flex justify-between text-sm">
                          <span className="text-slate-600">Captain Mobile</span>
                          <span className="font-mono-num font-bold text-slate-950">
                            {team.captain_mobile}
                          </span>
                        </div>
                      ) : null}
                      <div className="px-4 py-3 flex justify-between text-sm">
                        <span className="text-slate-600">Total Registered Players</span>
                        <span className="font-mono-num font-bold text-slate-950">
                          {team.players.length}
                        </span>
                      </div>
                      <div className="px-4 py-3 flex justify-between text-sm">
                        <span className="text-slate-600">Payment Status</span>
                        <span className="font-bold text-emerald-700">{team.payment_status}</span>
                      </div>
                      <div className="px-4 py-3 flex justify-between text-sm">
                        <span className="text-slate-600">Registration Status</span>
                        <span className="font-bold text-emerald-700">
                          {team.registration_status}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Remaining Fee Reminder (Section 12) */}
                <div
                  className={`p-4 rounded-2xl border space-y-2.5 ${
                    team.remaining_paid
                      ? 'bg-emerald-50 border-emerald-200'
                      : 'bg-amber-50 border-amber-200'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-800">
                      Remaining Fee Balance
                    </span>
                    <span className="font-mono-num text-base font-bold text-slate-950">
                      Rs. {remainingBalance.toLocaleString()}
                    </span>
                  </div>

                  {team.remaining_paid ? (
                    <p className="text-sm font-semibold text-emerald-900">
                      Full tournament registration fee (Rs. {settings.total_fee.toLocaleString()}) has been verified and paid in full.
                    </p>
                  ) : (
                    <>
                      <p className="text-sm font-semibold text-amber-950 leading-relaxed">
                        Aapki team ki baqi registration fee Rs. {remainingBalance.toLocaleString()} hai ({formatDueRomanUrdu(settings)}). Meherbani karke baqi payment tournament ke muqarrar kiye gaye waqt par jama karwayein.
                      </p>
                      <div className="text-xs font-medium text-amber-900 pt-1 border-t border-amber-200/80 flex items-center justify-between">
                        <span>Due Schedule:</span>
                        <span className="font-bold">{formatDueRule(settings)}</span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            ) : null}

            {/* 4. APPROVED -> PAYMENT SCREEN & RECEIPT UPLOAD */}
            {team.registration_status === 'Approved' ? (
              <div className="space-y-4">
                {/* Approval Banner */}
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center gap-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0" />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                      Registration Status: Approved
                    </p>
                    <p className="text-sm font-medium text-emerald-950">
                      Payment Dashboard is now unlocked.
                    </p>
                  </div>
                </div>

                {/* Payment Fee Summary in Roman Urdu */}
                <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3">
                  <h3 className="font-display text-lg font-bold uppercase text-slate-950">
                    Tournament Fee Details
                  </h3>
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-sm font-semibold text-amber-950 leading-relaxed">
                    Tournament ki full fees Rs. {settings.total_fee.toLocaleString()} hai. Aap ko advance mein Rs. {settings.advance_fee.toLocaleString()} jama karwana hongy, aur baqaya fees Rs. {settings.remaining_fee.toLocaleString()} {formatDueRomanUrdu(settings)} jama karwani hogi.
                  </div>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between items-center py-1 border-b border-slate-100">
                      <span className="text-slate-700 font-medium">
                        Total Team Registration Fee:
                      </span>
                      <span className="font-mono-num font-bold text-slate-950">
                        Rs. {settings.total_fee.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-slate-100">
                      <span className="text-emerald-800 font-semibold">Advance Payment:</span>
                      <span className="font-mono-num font-bold text-emerald-800">
                        Rs. {settings.advance_fee.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-slate-100">
                      <span className="text-slate-700 font-medium">Remaining Payment:</span>
                      <span className="font-mono-num font-bold text-slate-950">
                        Rs. {settings.remaining_fee.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-1">
                      <span className="text-slate-700 font-medium">Baqaya Fees Schedule:</span>
                      <span className="font-bold text-amber-800 capitalize">
                        {formatDueRomanUrdu(settings)}
                      </span>
                    </div>
                  </div>
                  <p className="text-sm font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                    Meherbani karke advance fee jama karwa kar neechy Easypaisa ya JazzCash se payment receipt upload karein.
                  </p>
                </div>

                {/* Editable Payment Account Details */}
                <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-2.5">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Official Payment Account
                  </p>
                  <div className="space-y-1.5 text-sm">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Account Title</span>
                      <span className="font-bold text-slate-950">{settings.account_title}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Bank / Wallet</span>
                      <span className="font-bold text-slate-950">{settings.bank_wallet}</span>
                    </div>
                    {settings.account_number ? (
                      <div className="flex justify-between items-center">
                        <span className="text-slate-600">Account Number</span>
                        <button
                          type="button"
                          onClick={() => handleCopyAccount(settings.account_number)}
                          className="font-mono-num font-bold text-emerald-800 flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>{settings.account_number}</span>
                          {copiedAcc ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    ) : null}
                    {settings.jazzcash_number ? (
                      <div className="flex justify-between items-center">
                        <span className="text-slate-600">JazzCash</span>
                        <span className="font-mono-num font-bold text-slate-950">
                          {settings.jazzcash_number}
                        </span>
                      </div>
                    ) : null}
                    {settings.easypaisa_number ? (
                      <div className="flex justify-between items-center">
                        <span className="text-slate-600">Easypaisa</span>
                        <span className="font-mono-num font-bold text-slate-950">
                          {settings.easypaisa_number}
                        </span>
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* Current Payment Status */}
                <div
                  className={`p-4 rounded-2xl border space-y-1.5 ${
                    team.payment_status === 'Payment Approved'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      : team.payment_status === 'Payment Rejected'
                        ? 'bg-red-50 border-red-200 text-red-950'
                        : team.payment_status === 'Under Verification'
                          ? 'bg-blue-50 border-blue-200 text-blue-950'
                          : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                >
                  <p className="text-xs font-bold uppercase tracking-wide">
                    Payment Verification Status
                  </p>
                  <p className="font-display text-lg font-bold uppercase">{team.payment_status}</p>
                  {team.payment_note ? (
                    <p className="text-xs font-medium pt-1">Note: {team.payment_note}</p>
                  ) : null}
                  {team.payment_status === 'Under Verification' ? (
                    <p className="text-xs font-medium pt-1">
                      Aapki payment receipt Admin ko bhej di gayi hai. Admin check karne ke baad aapki tournament entry confirm kareinge.
                    </p>
                  ) : null}
                  {team.payment_status === 'Payment Approved' ? (
                    <p className="text-xs font-medium pt-1">
                      Your advance payment has been verified! Waiting for the Admin to finalize your tournament entry.
                    </p>
                  ) : null}
                </div>

                {/* Receipt Upload Form (available if Pending or Rejected or Under Verification re-upload) */}
                {team.payment_status !== 'Payment Approved' ? (
                  <form onSubmit={handleSubmitPayment} className="space-y-4 p-4 rounded-2xl border border-slate-200 bg-white">
                    <h4 className="font-display text-base font-bold uppercase text-slate-950">
                      Submit Advance Payment Receipt
                    </h4>

                    {error ? (
                      <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800 flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{error}</span>
                      </div>
                    ) : null}

                    {/* Payment Method */}
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold uppercase tracking-wide text-slate-700">
                        Select Payment Method
                      </label>
                      <div className="grid grid-cols-2 gap-2.5">
                        {(['JazzCash', 'Easypaisa'] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setMethod(m)}
                            className={`min-h-[46px] rounded-xl border font-bold text-sm transition-all cursor-pointer ${
                              method === m
                                ? 'border-emerald-700 bg-emerald-700 text-white'
                                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Receipt Photo */}
                    <div className="space-y-2">
                      <label className="block text-xs font-bold uppercase tracking-wide text-slate-700">
                        Payment Receipt Photograph
                      </label>
                      {receiptUrl ? (
                        <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-50">
                          <SafeImage
                            src={receiptUrl}
                            alt="Uploaded payment receipt"
                            className="w-full max-h-64 object-contain bg-slate-900/5"
                          />
                        </div>
                      ) : (
                        <div className="p-6 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 text-center space-y-1">
                          <Receipt className="w-7 h-7 text-slate-400 mx-auto" />
                          <p className="text-xs font-semibold text-slate-600">
                            No receipt uploaded yet
                          </p>
                        </div>
                      )}
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          disabled={uploading}
                          onClick={() => receiptInputRef.current?.click()}
                          className="min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Upload className="w-4 h-4" />
                          <span>{uploading ? 'Uploading...' : 'Upload Receipt'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={uploading}
                          onClick={() => setCameraOpen(true)}
                          className="min-h-[44px] px-3 rounded-xl bg-slate-950 text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Camera className="w-4 h-4" />
                          <span>Take Photo</span>
                        </button>
                      </div>
                      <input
                        ref={receiptInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleUploadReceipt(file);
                        }}
                      />
                    </div>

                    {/* Optional TX Ref */}
                    <div className="space-y-1.5">
                      <label htmlFor="tx-ref" className="block text-xs font-bold uppercase tracking-wide text-slate-700">
                        Transaction ID / Reference (Optional)
                      </label>
                      <input
                        id="tx-ref"
                        type="text"
                        value={txRef}
                        onChange={(e) => setTxRef(e.target.value)}
                        placeholder="e.g. TID 1234567890"
                        className="w-full min-h-[46px] px-4 rounded-xl border border-slate-300 bg-white text-sm text-slate-950 focus:outline-none focus:border-emerald-700"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submitting || uploading || !receiptUrl}
                      className="w-full min-h-[48px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-sm disabled:opacity-50 active:scale-[0.98] transition-all cursor-pointer"
                    >
                      {submitting
                        ? 'Submitting Receipt...'
                        : team.payment_status === 'Under Verification'
                          ? 'Update Payment Receipt'
                          : 'Submit Payment'}
                    </button>
                  </form>
                ) : null}
              </div>
            ) : null}
          </motion.div>
        )}
      </div>

      <CameraModal
        open={cameraOpen}
        title="Payment Receipt Photo"
        onClose={() => setCameraOpen(false)}
        onCapture={handleCameraReceipt}
      />
    </MobileShell>
  );
}
