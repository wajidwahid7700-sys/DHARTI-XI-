import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  Download,
  Edit3,
  History,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  Receipt,
  Save,
  Search,
  Settings,
  Shield,
  Trash2,
  Trophy,
  Unlock,
  User,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { MobileShell, SafeImage } from '../components/MobileShell';
import { PrintableTeamSheet } from '../components/PrintableTeamSheet';
import { api } from '../lib/api';
import type { AdminOverviewResponse } from '../lib/api';
import type {
  AdminAccount,
  Player,
  PlayerRole,
  RemainingDueType,
  RestrictedPlayer,
  Team,
  TournamentSettings,
} from '../types';

interface AdminDashboardScreenProps {
  admin: AdminAccount;
  token: string;
  overview: AdminOverviewResponse;
  onRefresh: () => Promise<void>;
  onLogout: () => void;
}

type AdminTab = 'teams' | 'payments' | 'restricted' | 'admins';

const PLAYER_ROLES: PlayerRole[] = ['Batsman', 'Bowler', 'All-Rounder', 'Wicketkeeper'];

export function AdminDashboardScreen({
  admin,
  token,
  overview,
  onRefresh,
  onLogout,
}: AdminDashboardScreenProps) {
  const [tab, setTab] = useState<AdminTab>('teams');
  const [teamFilter, setTeamFilter] = useState<'all' | 'pending' | 'approved' | 'finalized' | 'rejected'>('all');
  const [search, setSearch] = useState('');
  const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Team action notes / modals
  const [actionNote, setActionNote] = useState('');
  const [editingRosterTeam, setEditingRosterTeam] = useState<Team | null>(null);
  const [rosterDraft, setRosterDraft] = useState<Player[]>([]);
  const [rosterEditReason, setRosterEditReason] = useState('');
  const [receiptZoomUrl, setReceiptZoomUrl] = useState('');

  // Settings form state
  const [settingsForm, setSettingsForm] = useState<TournamentSettings>(overview.settings);
  useEffect(() => {
    setSettingsForm(overview.settings);
  }, [overview.settings]);

  // Restricted player state
  const [newRestrictedName, setNewRestrictedName] = useState('');
  const [newRestrictedReason, setNewRestrictedReason] = useState('A-Level Player');
  const [editingRestricted, setEditingRestricted] = useState<RestrictedPlayer | null>(null);

  // Admin account creation state
  const [newAdminCode, setNewAdminCode] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<'Admin' | 'Super Admin'>('Admin');
  const [resetAdminId, setResetAdminId] = useState<number | null>(null);
  const [resetAdminPass, setResetAdminPass] = useState('');

  // Full admin team control modals
  const [printTeam, setPrintTeam] = useState<Team | null>(null);
  const [createTeamOpen, setCreateTeamOpen] = useState(false);
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamCap, setNewTeamCap] = useState('');
  const [newTeamCapMobile, setNewTeamCapMobile] = useState('');
  const [newTeamVC, setNewTeamVC] = useState('');
  const [newTeamPass, setNewTeamPass] = useState('');

  const [editProfileTeam, setEditProfileTeam] = useState<Team | null>(null);
  const [profileDraft, setProfileDraft] = useState({
    team_name: '',
    captain_name: '',
    captain_mobile: '',
    vice_captain_name: '',
  });
  const [resetTeamPwdOpen, setResetTeamPwdOpen] = useState(false);
  const [resetTeamPwdValue, setResetTeamPwdValue] = useState('');

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const selectedTeam = useMemo(
    () => overview.teams.find((t) => t.id === selectedTeamId) || null,
    [overview.teams, selectedTeamId]
  );

  const filteredTeams = useMemo(() => {
    const q = search.trim().toLowerCase();
    return overview.teams.filter((t) => {
      if (teamFilter === 'pending' && t.registration_status !== 'Pending Approval') return false;
      if (teamFilter === 'approved' && t.registration_status !== 'Approved') return false;
      if (teamFilter === 'finalized' && t.registration_status !== 'Finalized') return false;
      if (teamFilter === 'rejected' && t.registration_status !== 'Rejected') return false;
      if (!q) return true;
      return (
        t.team_name.toLowerCase().includes(q) ||
        t.team_code.toLowerCase().includes(q) ||
        t.captain_name.toLowerCase().includes(q) ||
        (t.captain_mobile || '').toLowerCase().includes(q)
      );
    });
  }, [overview.teams, teamFilter, search]);

  const runAction = async (fn: () => Promise<unknown>, successMessage: string) => {
    setBusy(true);
    try {
      await fn();
      await onRefresh();
      showToast('ok', successMessage);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const openRosterEditor = (team: Team) => {
    setEditingRosterTeam(team);
    setRosterDraft(team.players.map((p) => ({ ...p })));
    setRosterEditReason('');
  };

  const handleSaveRosterEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRosterTeam) return;
    await runAction(async () => {
      await api.adminUpdatePlayers(
        token,
        editingRosterTeam.id,
        rosterDraft,
        rosterEditReason || 'Admin verification update'
      );
      setEditingRosterTeam(null);
    }, 'Squad details updated and logged to audit history.');
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAction(async () => {
      await api.adminUpdateSettings(token, settingsForm);
    }, 'Tournament fee & payment settings updated.');
  };

  const handleAddRestricted = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRestrictedName.trim()) return;
    await runAction(async () => {
      await api.adminAddRestrictedPlayer(token, {
        full_name: newRestrictedName.trim(),
        reason: newRestrictedReason.trim() || 'A-Level Player',
      });
      setNewRestrictedName('');
    }, 'Added player to A-Level restricted list.');
  };

  const handleUpdateRestricted = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRestricted) return;
    await runAction(async () => {
      await api.adminUpdateRestrictedPlayer(token, editingRestricted.id, {
        full_name: editingRestricted.full_name,
        reason: editingRestricted.reason,
      });
      setEditingRestricted(null);
    }, 'Updated restricted player entry.');
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAction(async () => {
      await api.adminCreateAdmin(token, {
        admin_code: newAdminCode,
        full_name: newAdminName,
        password: newAdminPass,
        role: newAdminRole,
      });
      setNewAdminCode('');
      setNewAdminName('');
      setNewAdminPass('');
    }, 'New authorized administrator created.');
  };

  const handleResetAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetAdminId) return;
    await runAction(async () => {
      await api.adminResetAdminPassword(token, resetAdminId, resetAdminPass);
      setResetAdminId(null);
      setResetAdminPass('');
    }, 'Administrator password updated.');
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAction(async () => {
      await api.adminCreateTeam(token, {
        team_name: newTeamName,
        captain_name: newTeamCap,
        captain_mobile: newTeamCapMobile,
        vice_captain_name: newTeamVC,
        password: newTeamPass,
      });
      setCreateTeamOpen(false);
      setNewTeamName('');
      setNewTeamCap('');
      setNewTeamCapMobile('');
      setNewTeamVC('');
      setNewTeamPass('');
    }, 'New team created by Admin.');
  };

  const handleSaveTeamProfileEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editProfileTeam) return;
    await runAction(async () => {
      await api.adminEditTeamProfile(token, editProfileTeam.id, profileDraft);
      setEditProfileTeam(null);
    }, 'Team profile updated.');
  };

  const handleResetTeamPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTeam) return;
    await runAction(async () => {
      await api.adminResetTeamPassword(token, selectedTeam.id, resetTeamPwdValue);
      setResetTeamPwdOpen(false);
      setResetTeamPwdValue('');
    }, 'Team captain login password updated.');
  };

  const receiptsWaiting = useMemo(
    () => overview.teams.filter((t) => t.payment_status === 'Under Verification'),
    [overview.teams]
  );

  // --- OFFICIAL PRINTABLE TEAM SHEET (ADMIN ONLY, FINALIZED TEAMS) ---
  if (printTeam) {
    return (
      <PrintableTeamSheet
        team={printTeam}
        settings={overview.settings}
        onClose={() => setPrintTeam(null)}
      />
    );
  }

  // --- TEAM DETAIL VIEW ---
  if (selectedTeam) {
    const advanceAmount =
      selectedTeam.payment_status === 'Payment Approved'
        ? selectedTeam.advance_paid_amount || overview.settings.advance_fee
        : 0;
    const remainingDue = selectedTeam.remaining_paid
      ? 0
      : Math.max(0, overview.settings.total_fee - advanceAmount);

    return (
      <MobileShell
        title={selectedTeam.team_code}
        onBack={() => {
          setSelectedTeamId(null);
          setActionNote('');
        }}
      >
        <div className="flex-1 p-4 pb-10 space-y-4">
          {toast ? (
            <div
              className={`p-3 rounded-xl text-xs font-bold border ${
                toast.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              {toast.text}
            </div>
          ) : null}

          {/* Team Profile Card */}
          <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3">
            <div className="flex items-center gap-3.5">
              <SafeImage
                src={selectedTeam.logo_url || selectedTeam.captain_photo_url}
                alt={selectedTeam.team_name}
                className="w-16 h-16 rounded-2xl object-cover bg-slate-50 shrink-0"
                fallbackIcon={<Trophy className="w-6 h-6 text-emerald-700" />}
              />
              <div className="flex-1 min-w-0">
                <p className="font-mono-num text-xs font-bold text-emerald-800">
                  {selectedTeam.team_code}
                </p>
                <h2 className="font-display text-xl font-bold text-slate-950 uppercase truncate">
                  {selectedTeam.team_name}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Reg: <strong>{selectedTeam.registration_status}</strong> · Pay:{' '}
                  <strong>{selectedTeam.payment_status}</strong>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs">
              <div>
                <span className="text-slate-500">Captain</span>
                <p className="font-bold text-slate-950 truncate">{selectedTeam.captain_name || '—'}</p>
              </div>
              <div>
                <span className="text-slate-500">Vice Captain</span>
                <p className="font-bold text-slate-950 truncate">
                  {selectedTeam.vice_captain_name || '—'}
                </p>
              </div>
              <div className="col-span-2">
                <span className="text-slate-500">Captain Mobile</span>
                <p className="font-mono-num font-bold text-slate-950">
                  {selectedTeam.captain_mobile || '—'}
                </p>
              </div>
            </div>

            {selectedTeam.captain_photo_url ? (
              <div className="pt-2 border-t border-slate-100 flex items-center gap-3">
                <SafeImage
                  src={selectedTeam.captain_photo_url}
                  alt={selectedTeam.captain_name}
                  className="w-14 h-14 rounded-xl object-cover shrink-0"
                />
                <div className="text-xs text-slate-600">
                  <p className="font-bold text-slate-900">Captain Verification Photo</p>
                  <p>Submitted with team registration profile</p>
                </div>
              </div>
            ) : null}

            <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditProfileTeam(selectedTeam);
                  setProfileDraft({
                    team_name: selectedTeam.team_name,
                    captain_name: selectedTeam.captain_name,
                    captain_mobile: selectedTeam.captain_mobile || '',
                    vice_captain_name: selectedTeam.vice_captain_name,
                  });
                }}
                className="min-h-[42px] px-3 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-slate-900 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit Team Info</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setResetTeamPwdOpen(true);
                  setResetTeamPwdValue('');
                }}
                className="min-h-[42px] px-3 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-slate-900 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Reset Password</span>
              </button>
            </div>

            {selectedTeam.registration_status === 'Finalized' ||
            selectedTeam.registration_status === 'Approved' ? (
              <button
                type="button"
                onClick={() => setPrintTeam(selectedTeam)}
                className="w-full min-h-[46px] px-4 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold uppercase tracking-wide flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4 text-amber-300" />
                <span>Approved Team Picture (Download / WhatsApp)</span>
              </button>
            ) : null}
          </div>

          {/* A-Level Warning if Matched */}
          {selectedTeam.restricted_matches && selectedTeam.restricted_matches.length > 0 ? (
            <div className="p-4 rounded-2xl bg-red-50 border border-red-200 flex items-start gap-2.5 text-red-900">
              <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
              <div className="text-xs">
                <p className="font-bold uppercase">A-Level Player Match Detected</p>
                <p className="mt-0.5">
                  Matched restricted names: {selectedTeam.restricted_matches.join(', ')}
                </p>
              </div>
            </div>
          ) : null}

          {/* Registration Approval Controls */}
          <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3">
            <h3 className="font-display text-sm font-bold uppercase tracking-wide text-slate-900">
              Team Approval Actions
            </h3>
            <input
              type="text"
              value={actionNote}
              onChange={(e) => setActionNote(e.target.value)}
              placeholder="Optional admin note or rejection reason..."
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white text-xs text-slate-950"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(
                    () => api.adminTeamDecision(token, selectedTeam.id, 'approve', actionNote),
                    'Team approved. Payment dashboard is now unlocked for captain.'
                  )
                }
                className="min-h-[44px] px-3 rounded-xl bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Approve Team</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(
                    () => api.adminTeamDecision(token, selectedTeam.id, 'reject', actionNote),
                    'Team rejected.'
                  )
                }
                className="min-h-[44px] px-3 rounded-xl bg-red-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <XCircle className="w-4 h-4" />
                <span>Reject Team</span>
              </button>
            </div>

            <button
              type="button"
              disabled={busy || selectedTeam.payment_status !== 'Payment Approved'}
              onClick={() =>
                runAction(
                  () => api.adminTeamDecision(token, selectedTeam.id, 'finalize', actionNote),
                  'Team tournament entry finalized!'
                )
              }
              className="w-full min-h-[46px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold uppercase tracking-wide flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
            >
              <Trophy className="w-4 h-4" />
              <span>Finalize Tournament Entry</span>
            </button>
            {selectedTeam.payment_status !== 'Payment Approved' ? (
              <p className="text-[11px] text-slate-500 text-center">
                Approve advance payment below before finalizing tournament entry.
              </p>
            ) : null}
          </div>

          {/* Payment Verification Section */}
          <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold uppercase tracking-wide text-slate-900">
                Payment & Receipt Verification
              </h3>
              <span className="font-mono-num text-xs font-bold text-slate-700">
                {selectedTeam.payment_method || 'No Method'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div>
                <span className="text-slate-500 block">Advance</span>
                <span className="font-mono-num font-bold text-emerald-800">
                  Rs. {advanceAmount.toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Remaining</span>
                <span className="font-mono-num font-bold text-slate-950">
                  Rs. {remainingDue.toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Status</span>
                <span className="font-bold text-slate-900">{selectedTeam.payment_status}</span>
              </div>
            </div>

            {selectedTeam.payment_tx_ref ? (
              <p className="text-xs text-slate-700">
                Transaction Ref:{' '}
                <span className="font-mono-num font-bold">{selectedTeam.payment_tx_ref}</span>
              </p>
            ) : null}

            {selectedTeam.payment_receipt_url ? (
              <button
                type="button"
                onClick={() => setReceiptZoomUrl(selectedTeam.payment_receipt_url)}
                className="w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-50 cursor-pointer"
              >
                <SafeImage
                  src={selectedTeam.payment_receipt_url}
                  alt="Payment receipt"
                  className="w-full max-h-56 object-contain"
                />
                <span className="block py-1.5 text-[11px] font-semibold text-slate-600 bg-slate-100">
                  Tap receipt to enlarge
                </span>
              </button>
            ) : (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
                No payment receipt uploaded yet.
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAction(
                  () =>
                    api.adminPaymentDecision(token, selectedTeam.id, {
                      action: 'approve_and_finalize',
                      note: actionNote,
                      advance_paid_amount: overview.settings.advance_fee,
                    }),
                  'Payment verified and tournament entry granted!'
                )
              }
              className="w-full min-h-[48px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold uppercase tracking-wide flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Trophy className="w-4 h-4" />
              <span>Verify Payment &amp; Give Tournament Entry</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(
                    () =>
                      api.adminPaymentDecision(token, selectedTeam.id, {
                        action: 'approve',
                        note: actionNote,
                        advance_paid_amount: overview.settings.advance_fee,
                      }),
                    'Advance payment verified and approved.'
                  )
                }
                className="min-h-[44px] px-3 rounded-xl border border-emerald-700 bg-emerald-50 text-emerald-900 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Approve Payment Only
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(
                    () =>
                      api.adminPaymentDecision(token, selectedTeam.id, {
                        action: 'reject',
                        note: actionNote,
                      }),
                    'Payment receipt rejected.'
                  )
                }
                className="min-h-[44px] px-3 rounded-xl bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Reject Payment
              </button>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAction(
                  () =>
                    api.adminPaymentDecision(token, selectedTeam.id, {
                      action: selectedTeam.remaining_paid
                        ? 'unmark_remaining_paid'
                        : 'mark_remaining_paid',
                    }),
                  selectedTeam.remaining_paid
                    ? 'Remaining fee marked unpaid.'
                    : 'Remaining fee marked as fully paid!'
                )
              }
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs font-bold cursor-pointer"
            >
              {selectedTeam.remaining_paid
                ? 'Revert Remaining Fee to Unpaid'
                : `Mark Remaining Fee (Rs. ${overview.settings.remaining_fee.toLocaleString()}) as Paid`}
            </button>
          </div>

          {/* Squad List + Lock Controls */}
          <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold uppercase tracking-wide text-slate-900">
                  Registered Squad ({selectedTeam.players.length}/15)
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedTeam.roster_locked ? 'Locked for captain' : 'Unlocked for captain'}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAction(
                      () =>
                        api.adminToggleLock(
                          token,
                          selectedTeam.id,
                          !selectedTeam.roster_locked,
                          'Admin manual lock toggle'
                        ),
                      selectedTeam.roster_locked ? 'Squad unlocked for captain.' : 'Squad locked.'
                    )
                  }
                  className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-slate-900 flex items-center gap-1 cursor-pointer"
                >
                  {selectedTeam.roster_locked ? (
                    <>
                      <Unlock className="w-3.5 h-3.5" />
                      <span>Unlock</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>Lock</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => openRosterEditor(selectedTeam)}
                  className="min-h-[40px] px-3 rounded-xl bg-slate-950 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {selectedTeam.players.map((p, idx) => (
                <div key={p.id || idx} className="p-3 flex items-center gap-3">
                  <span className="font-mono-num text-xs font-bold text-slate-400 w-5">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <SafeImage
                    src={p.photo_url}
                    alt={p.full_name}
                    className="w-10 h-10 rounded-xl object-cover bg-slate-50 shrink-0"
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

          {/* Delete Invalid Team */}
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              runAction(async () => {
                await api.adminDeleteTeam(token, selectedTeam.id);
                setSelectedTeamId(null);
              }, 'Invalid team removed.');
            }}
            className="w-full min-h-[46px] px-4 rounded-xl border border-red-300 bg-red-50 text-red-800 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>Remove Invalid Team Registration</span>
          </button>
        </div>

        {/* Receipt Lightbox Modal */}
        {receiptZoomUrl ? (
          <div
            className="fixed inset-0 z-50 bg-black/85 flex flex-col items-center justify-center p-4"
            onClick={() => setReceiptZoomUrl('')}
          >
            <button
              type="button"
              onClick={() => setReceiptZoomUrl('')}
              className="self-end mb-3 min-h-[44px] min-w-[44px] rounded-xl bg-white/15 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <SafeImage
              src={receiptZoomUrl}
              alt="Enlarged receipt"
              className="max-w-full max-h-[80dvh] rounded-2xl object-contain"
            />
          </div>
        ) : null}

        {/* Admin Roster Editor Modal */}
        {editingRosterTeam ? (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center">
            <form
              onSubmit={handleSaveRosterEdit}
              className="w-full max-w-[430px] max-h-[90dvh] bg-white rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl"
            >
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                <h3 className="font-display text-base font-bold uppercase text-slate-950">
                  Admin Edit Squad ({rosterDraft.length}/15)
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingRosterTeam(null)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                <input
                  type="text"
                  required
                  value={rosterEditReason}
                  onChange={(e) => setRosterEditReason(e.target.value)}
                  placeholder="Reason for edit (recorded in Audit History)"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-amber-300 bg-amber-50 text-xs text-slate-950"
                />
                {rosterDraft.map((p, idx) => (
                  <div key={idx} className="p-3 rounded-xl border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                      <span>
                        #{idx + 1} {idx === 0 ? 'Captain' : idx === 1 ? 'Vice Captain' : 'Player'}
                      </span>
                      {idx >= 2 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setRosterDraft((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-red-700 cursor-pointer"
                        >
                          Remove
                        </button>
                      ) : null}
                    </div>
                    <input
                      type="text"
                      required
                      value={p.full_name}
                      onChange={(e) =>
                        setRosterDraft((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, full_name: e.target.value } : item
                          )
                        )
                      }
                      className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm"
                    />
                    <select
                      value={p.role}
                      onChange={(e) =>
                        setRosterDraft((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, role: e.target.value as PlayerRole } : item
                          )
                        )
                      }
                      className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm"
                    >
                      {PLAYER_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
                {rosterDraft.length < 15 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setRosterDraft((prev) => [
                        ...prev,
                        {
                          sort_order: prev.length + 1,
                          is_captain: false,
                          is_vice_captain: false,
                          full_name: '',
                          role: 'Batsman',
                          photo_url: '',
                        },
                      ])
                    }
                    className="w-full min-h-[42px] rounded-xl border border-dashed border-emerald-600 text-emerald-800 text-xs font-bold cursor-pointer"
                  >
                    + Add Player
                  </button>
                ) : null}
              </div>
              <div className="p-4 border-t border-slate-200 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setEditingRosterTeam(null)}
                  className="min-h-[46px] rounded-xl border border-slate-300 text-sm font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[46px] rounded-xl bg-emerald-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        ) : null}

        {/* Edit Team Profile Modal */}
        {editProfileTeam ? (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center">
            <form
              onSubmit={handleSaveTeamProfileEdit}
              className="w-full max-w-[430px] bg-white rounded-t-3xl sm:rounded-3xl p-5 space-y-3.5 shadow-2xl"
            >
              <h3 className="font-display text-lg font-bold uppercase text-slate-950">
                Edit Team Profile
              </h3>
              <input
                type="text"
                required
                value={profileDraft.team_name}
                onChange={(e) => setProfileDraft((p) => ({ ...p, team_name: e.target.value }))}
                placeholder="Team Name"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="text"
                value={profileDraft.captain_name}
                onChange={(e) => setProfileDraft((p) => ({ ...p, captain_name: e.target.value }))}
                placeholder="Captain Name"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="tel"
                inputMode="numeric"
                value={profileDraft.captain_mobile}
                onChange={(e) =>
                  setProfileDraft((p) => ({
                    ...p,
                    captain_mobile: e.target.value.replace(/[^0-9-]/g, ''),
                  }))
                }
                placeholder="Captain Mobile (Starts with 0, e.g. 0300-1234567)"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 font-mono-num text-sm"
              />
              <input
                type="text"
                value={profileDraft.vice_captain_name}
                onChange={(e) =>
                  setProfileDraft((p) => ({ ...p, vice_captain_name: e.target.value }))
                }
                placeholder="Vice Captain Name"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
              />
              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setEditProfileTeam(null)}
                  className="min-h-[46px] rounded-xl border border-slate-300 text-sm font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[46px] rounded-xl bg-emerald-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Save Profile
                </button>
              </div>
            </form>
          </div>
        ) : null}

        {/* Reset Team Captain Password Modal */}
        {resetTeamPwdOpen ? (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center">
            <form
              onSubmit={handleResetTeamPassword}
              className="w-full max-w-[430px] bg-white rounded-t-3xl sm:rounded-3xl p-5 space-y-3.5 shadow-2xl"
            >
              <h3 className="font-display text-lg font-bold uppercase text-slate-950">
                Reset Team Login Password
              </h3>
              <p className="text-xs text-slate-600">
                Set a new login password for {selectedTeam.team_name} ({selectedTeam.team_code}).
              </p>
              <input
                type="password"
                required
                minLength={6}
                value={resetTeamPwdValue}
                onChange={(e) => setResetTeamPwdValue(e.target.value)}
                placeholder="New password (min 6 characters)"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
              />
              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setResetTeamPwdOpen(false)}
                  className="min-h-[46px] rounded-xl border border-slate-300 text-sm font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[46px] rounded-xl bg-slate-950 text-white text-sm font-semibold cursor-pointer"
                >
                  Update Password
                </button>
              </div>
            </form>
          </div>
        ) : null}
      </MobileShell>
    );
  }

  // --- MAIN ADMIN DASHBOARD ---
  return (
    <MobileShell
      title="Admin Dashboard"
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
      <div className="flex-1 flex flex-col pb-20">
        <div className="p-4 space-y-4">
          {/* Admin Identity Bar */}
          <div className="flex items-center justify-between text-xs text-slate-600 px-1">
            <span>
              Signed in as <strong className="text-slate-950">{admin.full_name}</strong>
            </span>
            <span className="font-mono-num font-bold text-emerald-800">{admin.admin_code}</span>
          </div>

          {toast ? (
            <div
              className={`p-3 rounded-xl text-xs font-bold border ${
                toast.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              {toast.text}
            </div>
          ) : null}

          {/* TAB 1: TEAMS & OVERVIEW */}
          {tab === 'teams' ? (
            <div className="space-y-4">
              {/* 2-Column Mobile KPI Grid */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50">
                  <p className="text-xs font-semibold text-slate-600">Total Teams</p>
                  <p className="font-mono-num text-2xl font-bold text-slate-950 mt-0.5">
                    {overview.stats.total_teams}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {overview.stats.total_players} Total Players
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl border border-amber-200 bg-amber-50">
                  <p className="text-xs font-semibold text-amber-800">Pending Approval</p>
                  <p className="font-mono-num text-2xl font-bold text-amber-950 mt-0.5">
                    {overview.stats.pending_teams}
                  </p>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    {overview.stats.rejected_teams} Rejected
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl border border-emerald-200 bg-emerald-50">
                  <p className="text-xs font-semibold text-emerald-800">Approved Teams</p>
                  <p className="font-mono-num text-2xl font-bold text-emerald-950 mt-0.5">
                    {overview.stats.approved_teams}
                  </p>
                  <p className="text-[11px] text-emerald-800 mt-0.5">
                    {overview.stats.finalized_teams} Finalized
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl border border-slate-200 bg-white">
                  <p className="text-xs font-semibold text-slate-600">Advance Collected</p>
                  <p className="font-mono-num text-lg font-bold text-emerald-800 mt-1">
                    Rs. {overview.stats.total_advance_collected.toLocaleString()}
                  </p>
                  <p className="font-mono-num text-[11px] text-slate-500 mt-0.5">
                    Due: Rs. {overview.stats.total_remaining_due.toLocaleString()}
                  </p>
                </div>
              </div>

              {/* Pending Actions Alert Banner */}
              {overview.stats.pending_teams > 0 || receiptsWaiting.length > 0 ? (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-amber-900">
                    Action Required
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {overview.stats.pending_teams > 0 ? (
                      <button
                        type="button"
                        onClick={() => setTeamFilter('pending')}
                        className="min-h-[38px] px-3 rounded-xl bg-amber-600 text-white text-xs font-bold cursor-pointer"
                      >
                        {overview.stats.pending_teams} Team(s) Pending Approval
                      </button>
                    ) : null}
                    {receiptsWaiting.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setTab('payments')}
                        className="min-h-[38px] px-3 rounded-xl bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                      >
                        {receiptsWaiting.length} Receipt(s) Waiting Verification
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {/* Search, Add Team & Filter */}
              <div className="space-y-2.5">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search team name, ID, or captain..."
                      className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:outline-none focus:bg-white focus:border-emerald-700"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setCreateTeamOpen(true)}
                    className="min-h-[44px] px-3.5 rounded-xl bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Team</span>
                  </button>
                </div>
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {(['all', 'pending', 'approved', 'finalized', 'rejected'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setTeamFilter(f)}
                      className={`min-h-[38px] px-3 rounded-xl text-xs font-bold capitalize whitespace-nowrap shrink-0 cursor-pointer ${
                        teamFilter === f
                          ? 'bg-slate-950 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              {/* Teams List */}
              {filteredTeams.length === 0 ? (
                <div className="p-8 rounded-2xl border border-slate-200 bg-slate-50 text-center text-sm text-slate-500">
                  No teams match the selected filter.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white">
                  {filteredTeams.map((team) => (
                    <button
                      key={team.id}
                      type="button"
                      onClick={() => setSelectedTeamId(team.id)}
                      className="w-full p-3.5 flex items-center gap-3 text-left hover:bg-slate-50 active:bg-slate-100 transition-colors cursor-pointer"
                    >
                      <SafeImage
                        src={team.logo_url || team.captain_photo_url}
                        alt={team.team_name}
                        className="w-12 h-12 rounded-xl object-cover bg-slate-100 shrink-0"
                        fallbackIcon={<Users className="w-5 h-5 text-slate-400" />}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono-num font-bold text-emerald-800">
                            {team.team_code}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-500 truncate">
                            {team.players.length} Players
                          </span>
                        </div>
                        <p className="text-sm font-bold text-slate-950 truncate">
                          {team.team_name}
                        </p>
                        <p className="text-xs text-slate-600 truncate">
                          {team.registration_status} · {team.payment_status}
                        </p>
                      </div>
                      {team.restricted_matches && team.restricted_matches.length > 0 ? (
                        <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                      ) : null}
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {/* TAB 2: PAYMENTS & SETTINGS */}
          {tab === 'payments' ? (
            <div className="space-y-5">
              {/* Receipts Waiting Verification */}
              {receiptsWaiting.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-amber-900">
                    <Receipt className="w-5 h-5" />
                    <h2 className="font-display text-lg font-bold uppercase">
                      Receipts Waiting Verification ({receiptsWaiting.length})
                    </h2>
                  </div>
                  <div className="space-y-3">
                    {receiptsWaiting.map((t) => (
                      <div
                        key={t.id}
                        className="p-4 rounded-2xl border border-amber-200 bg-amber-50/60 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-slate-950">
                              {t.team_name}{' '}
                              <span className="font-mono-num text-xs text-emerald-800">
                                ({t.team_code})
                              </span>
                            </p>
                            <p className="text-xs text-slate-700">
                              {t.payment_method}
                              {t.payment_tx_ref ? ` · TID: ${t.payment_tx_ref}` : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setSelectedTeamId(t.id)}
                            className="text-xs font-bold text-emerald-800 underline cursor-pointer"
                          >
                            Open Team
                          </button>
                        </div>

                        {t.payment_receipt_url ? (
                          <button
                            type="button"
                            onClick={() => setReceiptZoomUrl(t.payment_receipt_url)}
                            className="w-full rounded-xl overflow-hidden border border-slate-200 bg-white cursor-pointer"
                          >
                            <SafeImage
                              src={t.payment_receipt_url}
                              alt={`Receipt for ${t.team_name}`}
                              className="w-full max-h-48 object-contain"
                            />
                            <span className="block py-1 text-[11px] font-semibold text-slate-600 bg-slate-100">
                              Tap receipt to inspect full size
                            </span>
                          </button>
                        ) : null}

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runAction(
                                () =>
                                  api.adminPaymentDecision(token, t.id, {
                                    action: 'approve_and_finalize',
                                    advance_paid_amount: overview.settings.advance_fee,
                                  }),
                                `${t.team_name} payment verified & entry granted!`
                              )
                            }
                            className="min-h-[44px] px-3 rounded-xl bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            Verify &amp; Give Entry
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runAction(
                                () =>
                                  api.adminPaymentDecision(token, t.id, {
                                    action: 'reject',
                                    note: 'Payment receipt invalid or not received.',
                                  }),
                                `${t.team_name} receipt rejected.`
                              )
                            }
                            className="min-h-[44px] px-3 rounded-xl bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            Reject Receipt
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Payment Records Queue */}
              <div className="space-y-2.5">
                <h2 className="font-display text-lg font-bold uppercase text-slate-950">
                  Team Payment Records
                </h2>
                {overview.teams.length === 0 ? (
                  <p className="text-xs text-slate-500">No team payment records yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white">
                    {overview.teams.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTeamId(t.id)}
                        className="w-full p-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-950 truncate">
                            {t.team_name}{' '}
                            <span className="font-mono-num text-xs font-semibold text-slate-500">
                              ({t.team_code})
                            </span>
                          </p>
                          <p className="text-xs text-slate-600 mt-0.5">
                            {t.payment_method || 'Method pending'} · {t.payment_status}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-mono-num text-xs font-bold text-emerald-800 block">
                            Adv: Rs.{' '}
                            {(t.payment_status === 'Payment Approved'
                              ? t.advance_paid_amount || overview.settings.advance_fee
                              : 0
                            ).toLocaleString()}
                          </span>
                          <span className="font-mono-num text-[11px] text-slate-500">
                            {t.remaining_paid ? 'Full Paid' : 'Rem. Due'}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Editable Payment & Fee Settings */}
              <form
                onSubmit={handleSaveSettings}
                className="p-4 rounded-2xl border border-slate-200 bg-white space-y-4"
              >
                <div className="flex items-center gap-2 text-slate-950">
                  <Settings className="w-5 h-5 text-emerald-700" />
                  <h2 className="font-display text-lg font-bold uppercase">
                    Editable Fee & Account Settings
                  </h2>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-700">
                      Total Fee (Rs.)
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={settingsForm.total_fee}
                      onChange={(e) =>
                        setSettingsForm((s) => ({
                          ...s,
                          total_fee: Number.parseInt(e.target.value || '0', 10) || 0,
                        }))
                      }
                      className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono-num text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-700">
                      Advance Fee (Rs.)
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={settingsForm.advance_fee}
                      onChange={(e) =>
                        setSettingsForm((s) => ({
                          ...s,
                          advance_fee: Number.parseInt(e.target.value || '0', 10) || 0,
                        }))
                      }
                      className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono-num text-sm"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">Account Title</label>
                  <input
                    type="text"
                    required
                    value={settingsForm.account_title}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, account_title: e.target.value }))
                    }
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">Bank / Wallet</label>
                  <input
                    type="text"
                    required
                    value={settingsForm.bank_wallet}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, bank_wallet: e.target.value }))
                    }
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Primary Account Number
                  </label>
                  <input
                    type="text"
                    value={settingsForm.account_number}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, account_number: e.target.value }))
                    }
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 font-mono-num text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-700">
                      JazzCash Number
                    </label>
                    <input
                      type="text"
                      value={settingsForm.jazzcash_number}
                      onChange={(e) =>
                        setSettingsForm((s) => ({ ...s, jazzcash_number: e.target.value }))
                      }
                      className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono-num text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-700">
                      Easypaisa Number
                    </label>
                    <input
                      type="text"
                      value={settingsForm.easypaisa_number}
                      onChange={(e) =>
                        setSettingsForm((s) => ({ ...s, easypaisa_number: e.target.value }))
                      }
                      className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono-num text-xs"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200 space-y-2">
                  <label className="block text-xs font-bold text-slate-700">
                    Remaining Fee Due Schedule
                  </label>
                  <select
                    value={settingsForm.remaining_due_type}
                    onChange={(e) =>
                      setSettingsForm((s) => ({
                        ...s,
                        remaining_due_type: e.target.value as RemainingDueType,
                      }))
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="before_tournament">Before the tournament</option>
                    <option value="after_matches">After a specified number of matches</option>
                    <option value="specific_date">On a specified date</option>
                  </select>

                  {settingsForm.remaining_due_type === 'after_matches' ? (
                    <input
                      type="number"
                      min={1}
                      placeholder="Number of matches (e.g. 2)"
                      value={settingsForm.remaining_due_value}
                      onChange={(e) =>
                        setSettingsForm((s) => ({ ...s, remaining_due_value: e.target.value }))
                      }
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
                    />
                  ) : null}

                  {settingsForm.remaining_due_type === 'specific_date' ? (
                    <input
                      type="date"
                      value={settingsForm.remaining_due_value}
                      onChange={(e) =>
                        setSettingsForm((s) => ({ ...s, remaining_due_value: e.target.value }))
                      }
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
                    />
                  ) : null}
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[48px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Save Payment & Due Settings</span>
                </button>
              </form>
            </div>
          ) : null}

          {/* TAB 3: A-LEVEL RESTRICTED PLAYERS */}
          {tab === 'restricted' ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-red-50 border border-red-200 space-y-1">
                <h2 className="font-display text-lg font-bold uppercase text-red-900">
                  A-Level Restricted Players
                </h2>
                <p className="text-xs text-red-800">
                  Add, edit, or remove A-Level players strictly disallowed from this B-Level tournament.
                </p>
              </div>

              <form
                onSubmit={handleAddRestricted}
                className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3"
              >
                <input
                  type="text"
                  required
                  value={newRestrictedName}
                  onChange={(e) => setNewRestrictedName(e.target.value)}
                  placeholder="Player full name"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
                />
                <input
                  type="text"
                  value={newRestrictedReason}
                  onChange={(e) => setNewRestrictedReason(e.target.value)}
                  placeholder="Category / Reason (e.g. A-Level Player)"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[46px] rounded-xl bg-red-700 hover:bg-red-800 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add to Restricted List</span>
                </button>
              </form>

              {editingRestricted ? (
                <form
                  onSubmit={handleUpdateRestricted}
                  className="p-4 rounded-2xl border border-amber-300 bg-amber-50 space-y-3"
                >
                  <p className="text-xs font-bold uppercase text-amber-900">Edit Restricted Entry</p>
                  <input
                    type="text"
                    required
                    value={editingRestricted.full_name}
                    onChange={(e) =>
                      setEditingRestricted((prev) =>
                        prev ? { ...prev, full_name: e.target.value } : null
                      )
                    }
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm"
                  />
                  <input
                    type="text"
                    value={editingRestricted.reason}
                    onChange={(e) =>
                      setEditingRestricted((prev) =>
                        prev ? { ...prev, reason: e.target.value } : null
                      )
                    }
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingRestricted(null)}
                      className="min-h-[42px] rounded-xl border border-slate-300 bg-white text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="min-h-[42px] rounded-xl bg-slate-950 text-white text-xs font-bold cursor-pointer"
                    >
                      Update
                    </button>
                  </div>
                </form>
              ) : null}

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white">
                {overview.restricted_players.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">
                    No restricted players added yet.
                  </p>
                ) : (
                  overview.restricted_players.map((rp) => (
                    <div key={rp.id} className="p-3.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-950 truncate">{rp.full_name}</p>
                        <p className="text-xs text-slate-500 truncate">{rp.reason}</p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setEditingRestricted(rp)}
                          className="min-h-[40px] min-w-[40px] rounded-lg text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                          aria-label={`Edit ${rp.full_name}`}
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              () => api.adminDeleteRestrictedPlayer(token, rp.id),
                              'Removed player from restricted list.'
                            )
                          }
                          className="min-h-[40px] min-w-[40px] rounded-lg text-red-700 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                          aria-label={`Delete ${rp.full_name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : null}

          {/* TAB 4: ADMINS & AUDIT HISTORY */}
          {tab === 'admins' ? (
            <div className="space-y-5">
              {/* Multiple Admin Accounts */}
              <div className="space-y-3">
                <h2 className="font-display text-lg font-bold uppercase text-slate-950">
                  Authorized Admin Accounts ({overview.admins.length})
                </h2>

                <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white">
                  {overview.admins.map((a) => (
                    <div key={a.id} className="p-3.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-950 truncate">
                          {a.full_name}{' '}
                          <span className="font-mono-num text-xs text-emerald-800">
                            ({a.admin_code})
                          </span>
                        </p>
                        <p className="text-xs text-slate-500">{a.role}</p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setResetAdminId(a.id);
                            setResetAdminPass('');
                          }}
                          className="min-h-[40px] min-w-[40px] rounded-lg text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                          title="Reset password"
                        >
                          <KeyRound className="w-4 h-4" />
                        </button>
                        {a.id !== admin.id ? (
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                () => api.adminDeleteAdmin(token, a.id),
                                'Admin account removed.'
                              )
                            }
                            className="min-h-[40px] min-w-[40px] rounded-lg text-red-700 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                            title="Delete admin"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>

                {resetAdminId ? (
                  <form
                    onSubmit={handleResetAdminPassword}
                    className="p-4 rounded-2xl border border-amber-300 bg-amber-50 space-y-2.5"
                  >
                    <p className="text-xs font-bold uppercase text-amber-900">
                      Set New Password for Admin
                    </p>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={resetAdminPass}
                      onChange={(e) => setResetAdminPass(e.target.value)}
                      placeholder="New password (min 6 chars)"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setResetAdminId(null)}
                        className="min-h-[42px] rounded-xl border border-slate-300 bg-white text-xs font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={busy}
                        className="min-h-[42px] rounded-xl bg-slate-950 text-white text-xs font-bold cursor-pointer"
                      >
                        Update Password
                      </button>
                    </div>
                  </form>
                ) : null}

                {/* Add New Admin Form */}
                <form
                  onSubmit={handleCreateAdmin}
                  className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3"
                >
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-700">
                    Add Authorized Admin Account
                  </p>
                  <input
                    type="text"
                    required
                    value={newAdminCode}
                    onChange={(e) => setNewAdminCode(e.target.value.toUpperCase())}
                    placeholder="Admin ID (e.g. COMMITTEE2)"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
                  />
                  <input
                    type="text"
                    required
                    value={newAdminName}
                    onChange={(e) => setNewAdminName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newAdminPass}
                      onChange={(e) => setNewAdminPass(e.target.value)}
                      placeholder="Password"
                      className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm"
                    />
                    <select
                      value={newAdminRole}
                      onChange={(e) =>
                        setNewAdminRole(e.target.value as 'Admin' | 'Super Admin')
                      }
                      className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
                    >
                      <option value="Admin">Admin</option>
                      <option value="Super Admin">Super Admin</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full min-h-[46px] rounded-xl bg-slate-950 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Admin Account</span>
                  </button>
                </form>
              </div>

              {/* Audit History */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-slate-700" />
                  <h2 className="font-display text-lg font-bold uppercase text-slate-950">
                    Admin Audit History
                  </h2>
                </div>
                {overview.audit_logs.length === 0 ? (
                  <p className="text-xs text-slate-500 p-4 rounded-2xl border border-slate-200 bg-slate-50">
                    No admin changes recorded yet.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white">
                    {overview.audit_logs.map((log) => (
                      <div key={log.id} className="p-3.5 space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-950">
                            {log.admin_code} · {log.action}
                          </span>
                          <span className="font-mono-num text-[11px] text-slate-500">
                            {log.team_code || 'SYSTEM'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700">{log.details}</p>
                        <p className="text-[11px] text-slate-400 font-mono-num">
                          {new Date(log.created_at).toLocaleString()}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>

        {/* Fixed Mobile Bottom Navigation Bar (compact <= 64px) */}
        <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 h-16">
          <button
            type="button"
            onClick={() => setTab('teams')}
            className={`flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              tab === 'teams' ? 'text-emerald-700' : 'text-slate-500'
            }`}
          >
            <Users className="w-5 h-5" />
            <span className="text-[10px] font-bold">Teams</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('payments')}
            className={`flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              tab === 'payments' ? 'text-emerald-700' : 'text-slate-500'
            }`}
          >
            <CreditCard className="w-5 h-5" />
            <span className="text-[10px] font-bold">Payments</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('restricted')}
            className={`flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              tab === 'restricted' ? 'text-red-700' : 'text-slate-500'
            }`}
          >
            <Ban className="w-5 h-5" />
            <span className="text-[10px] font-bold">A-Level</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('admins')}
            className={`flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              tab === 'admins' ? 'text-slate-950' : 'text-slate-500'
            }`}
          >
            <Shield className="w-5 h-5" />
            <span className="text-[10px] font-bold">Admins</span>
          </button>
        </nav>
        {/* Admin Create Team Modal */}
        {createTeamOpen ? (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center">
            <form
              onSubmit={handleCreateTeam}
              className="w-full max-w-[430px] bg-white rounded-t-3xl sm:rounded-3xl p-5 space-y-3.5 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold uppercase text-slate-950">
                  Add Team Directly
                </h3>
                <button
                  type="button"
                  onClick={() => setCreateTeamOpen(false)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <input
                type="text"
                required
                minLength={2}
                value={newTeamName}
                onChange={(e) => setNewTeamName(e.target.value)}
                placeholder="Team Name"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="text"
                value={newTeamCap}
                onChange={(e) => setNewTeamCap(e.target.value)}
                placeholder="Captain Name (Optional)"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="tel"
                inputMode="numeric"
                value={newTeamCapMobile}
                onChange={(e) => setNewTeamCapMobile(e.target.value.replace(/[^0-9-]/g, ''))}
                placeholder="Captain Mobile (Starts with 0, Optional)"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 font-mono-num text-sm"
              />
              <input
                type="text"
                value={newTeamVC}
                onChange={(e) => setNewTeamVC(e.target.value)}
                placeholder="Vice Captain Name (Optional)"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="password"
                required
                minLength={6}
                value={newTeamPass}
                onChange={(e) => setNewTeamPass(e.target.value)}
                placeholder="Team Login Password (min 6 chars)"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
              />
              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setCreateTeamOpen(false)}
                  className="min-h-[46px] rounded-xl border border-slate-300 text-sm font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[46px] rounded-xl bg-emerald-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Create Team
                </button>
              </div>
            </form>
          </div>
        ) : null}

        {/* Receipt Lightbox Modal */}
        {receiptZoomUrl ? (
          <div
            className="fixed inset-0 z-50 bg-black/85 flex flex-col items-center justify-center p-4"
            onClick={() => setReceiptZoomUrl('')}
          >
            <button
              type="button"
              onClick={() => setReceiptZoomUrl('')}
              className="self-end mb-3 min-h-[44px] min-w-[44px] rounded-xl bg-white/15 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <SafeImage
              src={receiptZoomUrl}
              alt="Enlarged receipt"
              className="max-w-full max-h-[80dvh] rounded-2xl object-contain"
            />
          </div>
        ) : null}
      </div>
    </MobileShell>
  );
}
