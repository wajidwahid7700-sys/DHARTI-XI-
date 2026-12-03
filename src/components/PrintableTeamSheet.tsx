import React, { useEffect, useState } from 'react';
import { Download, Loader2, Printer, Share2, Trophy, User, X } from 'lucide-react';
import { generateApprovedTeamImage } from '../lib/teamCardImage';
import { ClubCrest } from './ClubCrest';
import { SafeImage } from './MobileShell';
import type { Team, TournamentSettings } from '../types';

interface PrintableTeamSheetProps {
  team: Team;
  settings: TournamentSettings;
  onClose: () => void;
}

function formatDueText(settings: TournamentSettings): string {
  if (settings.remaining_due_type === 'after_matches') {
    const count = settings.remaining_due_value || '1';
    return `${count} match ke baad`;
  }
  if (settings.remaining_due_type === 'specific_date') {
    return settings.remaining_due_value || 'Specified Date';
  }
  return 'Before Tournament';
}

export function OfficialApprovedStamp() {
  return (
    <div
      className="select-none pointer-events-none inline-flex flex-col items-center justify-center px-4 py-2 rounded-2xl border-[3px] border-emerald-800/85 text-emerald-900 bg-emerald-50/70 -rotate-6 shadow-sm"
      style={{ borderStyle: 'double', borderWidth: '5px' }}
    >
      <span className="font-display text-[10px] font-bold tracking-[0.24em] uppercase text-emerald-800">
        OFFICIAL TOURNAMENT SEAL
      </span>
      <span className="font-display text-xl font-bold tracking-[0.14em] uppercase text-red-700 leading-tight">
        APPROVED
      </span>
      <span className="font-display text-[11px] font-bold tracking-[0.12em] uppercase text-emerald-950">
        DHARTI CRICKET CLUB · JHAMPIR
      </span>
      <span className="text-[9px] font-bold uppercase tracking-widest text-emerald-800">
        B-Level Entry Confirmed
      </span>
    </div>
  );
}

function buildSafeFilename(teamName: string): string {
  const slug = teamName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `dharti-approved-${slug || 'team'}.png`;
}

export function PrintableTeamSheet({ team, settings, onClose }: PrintableTeamSheetProps) {
  const [imageUrl, setImageUrl] = useState<string>('');
  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [generating, setGenerating] = useState(true);
  const [statusMessage, setStatusMessage] = useState('');

  useEffect(() => {
    let active = true;
    setGenerating(true);
    setStatusMessage('');

    generateApprovedTeamImage(team, settings)
      .then(({ dataUrl, blob }) => {
        if (!active) return;
        setImageUrl(dataUrl);
        setImageBlob(blob);
      })
      .catch(() => {
        if (!active) return;
        setStatusMessage('Could not render image preview; print view is ready.');
      })
      .finally(() => {
        if (active) setGenerating(false);
      });

    return () => {
      active = false;
    };
  }, [team, settings]);

  const triggerDownload = () => {
    if (!imageUrl) return;
    const link = document.createElement('a');
    link.href = imageUrl;
    link.download = buildSafeFilename(team.team_name);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setStatusMessage('Picture download ho gayi hai! Ab aap ise WhatsApp par send kar sakte hain.');
  };

  const handleShareWhatsApp = async () => {
    if (!imageBlob) {
      triggerDownload();
      return;
    }

    const file = new File([imageBlob], buildSafeFilename(team.team_name), {
      type: 'image/png',
    });

    const nav = navigator as Navigator & {
      canShare?: (data?: ShareData) => boolean;
    };

    if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
      try {
        await nav.share({
          files: [file],
          title: `${team.team_name} — Official Approved Card`,
          text: `APPROVED · DHARTI CRICKET CLUB JHAMPIR (${team.team_name})`,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }

    triggerDownload();
  };

  const advancePaid =
    team.payment_status === 'Payment Approved'
      ? team.advance_paid_amount || settings.advance_fee
      : 0;
  const remainingDue = team.remaining_paid
    ? 0
    : Math.max(0, settings.total_fee - advancePaid);

  const finalizedDate = (team.finalized_at || team.approved_at)
    ? new Date(team.finalized_at || team.approved_at!).toLocaleDateString('en-PK', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : new Date().toLocaleDateString('en-PK', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/90 backdrop-blur-sm overflow-y-auto print:static print:bg-white print:overflow-visible">
      {/* Top Action Bar (Hidden when printing) */}
      <div className="no-print sticky top-0 z-10 bg-slate-950 text-white px-4 py-3 border-b border-slate-800">
        <div className="max-w-[820px] mx-auto space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-display text-sm font-bold uppercase tracking-wide truncate">
                Official Approved Team Picture (Admin Only)
              </p>
              <p className="text-[11px] text-slate-300 truncate">
                Download karke WhatsApp group ya personal chat par send karein · Team ID &amp; Password hidden
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
              aria-label="Close approved picture"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={generating || !imageUrl}
              onClick={triggerDownload}
              className="min-h-[42px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Download Picture</span>
            </button>
            <button
              type="button"
              disabled={generating || !imageUrl}
              onClick={handleShareWhatsApp}
              className="min-h-[42px] px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span>Send WhatsApp</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[42px] px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>Print / PDF</span>
            </button>
          </div>

          {statusMessage ? (
            <p className="text-xs font-semibold text-emerald-300 bg-emerald-950/70 border border-emerald-800 rounded-xl px-3 py-2">
              {statusMessage}
            </p>
          ) : null}
        </div>
      </div>

      {/* Rendered Downloadable Picture Preview (and Print Output) */}
      <div className="print-only-sheet max-w-[800px] mx-auto my-4 px-3 sm:px-0 print:my-0 print:px-0 print:max-w-none">
        {generating ? (
          <div className="no-print bg-white rounded-2xl p-10 text-center space-y-3">
            <Loader2 className="w-8 h-8 text-emerald-700 animate-spin mx-auto" />
            <p className="text-sm font-bold text-slate-900">
              Official Approved Team Picture tayyar ki ja rahi hai...
            </p>
          </div>
        ) : null}

        {imageUrl ? (
          <div className="bg-white rounded-2xl overflow-hidden shadow-2xl print:shadow-none print:rounded-none border border-slate-300 print:border-0">
            <img
              src={imageUrl}
              alt={`${team.team_name} Official Approved Card`}
              className="w-full h-auto block select-none"
            />
          </div>
        ) : !generating ? (
          /* Fallback HTML sheet if canvas image fails for any reason */
          <div className="bg-white text-slate-950 border border-slate-300 print:border-0 shadow-xl print:shadow-none p-5 sm:p-6 space-y-4">
            <div className="border-b-2 border-emerald-800 pb-3 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <ClubCrest className="w-14 h-16 shrink-0" />
                <div>
                  <p className="font-display text-[11px] font-bold tracking-[0.22em] text-emerald-800 uppercase">
                    Official Tournament Record
                  </p>
                  <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950 uppercase leading-none">
                    DHARTI CRICKET CLUB · JHAMPIR
                  </h1>
                  <p className="text-xs font-bold text-amber-800 uppercase tracking-wider mt-1">
                    B-LEVEL CRICKET TOURNAMENT · ALL JHAMPIR LEVEL
                  </p>
                </div>
              </div>
              <div className="shrink-0">
                <OfficialApprovedStamp />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-2xl border border-slate-300 bg-slate-50/70">
              <div className="sm:col-span-2 flex items-center gap-3.5">
                <SafeImage
                  src={team.logo_url || team.captain_photo_url}
                  alt={team.team_name}
                  className="w-16 h-16 rounded-xl object-cover bg-white border border-slate-200 shrink-0"
                  fallbackIcon={<Trophy className="w-6 h-6 text-emerald-700" />}
                />
                <div className="space-y-1 min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                    Registered Team Name
                  </p>
                  <h2 className="font-display text-2xl font-bold text-slate-950 uppercase leading-tight truncate">
                    {team.team_name}
                  </h2>
                  <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-slate-700">
                    <span>
                      <strong>Captain:</strong> {team.captain_name || '—'}
                    </span>
                    <span>
                      <strong>Captain Mobile:</strong>{' '}
                      <span className="font-mono-num font-bold text-slate-950">
                        {team.captain_mobile || '—'}
                      </span>
                    </span>
                    <span>
                      <strong>Vice Captain:</strong> {team.vice_captain_name || '—'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="border-t sm:border-t-0 sm:border-l border-slate-200 pt-2 sm:pt-0 sm:pl-3 flex flex-col justify-center text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-600">Status:</span>
                  <span className="font-bold text-emerald-800">{team.registration_status}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Players:</span>
                  <span className="font-mono-num font-bold">{team.players.length}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Approved Date:</span>
                  <span className="font-mono-num font-semibold">{finalizedDate}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 rounded-xl border border-slate-300 bg-white text-xs">
              <div>
                <span className="text-slate-500 block">Total Fee</span>
                <span className="font-mono-num text-sm font-bold text-slate-950">
                  Rs. {settings.total_fee.toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Advance Paid</span>
                <span className="font-mono-num text-sm font-bold text-emerald-800">
                  Rs. {advancePaid.toLocaleString()} ({team.payment_method || 'Verified'})
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Baqaya (Remaining) Fee</span>
                <span className="font-mono-num text-sm font-bold text-red-700">
                  {team.remaining_paid ? 'Rs. 0 (Paid)' : `Rs. ${remainingDue.toLocaleString()}`}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Baqaya Due Schedule</span>
                <span className="font-bold text-slate-950">{formatDueText(settings)}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {team.players.map((p, idx) => (
                <div
                  key={p.id || idx}
                  className="p-2 rounded-lg border border-slate-200 bg-white flex items-center gap-2.5"
                >
                  <SafeImage
                    src={p.photo_url}
                    alt={p.full_name}
                    className="w-10 h-10 rounded-lg object-cover bg-slate-100 shrink-0"
                    fallbackIcon={<User className="w-4 h-4 text-slate-400" />}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-950 truncate">
                      <span className="font-mono-num text-slate-500 mr-1">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      {p.full_name}
                    </p>
                    <p className="text-[10px] font-semibold text-slate-600 truncate">
                      {p.role}
                      {p.is_captain ? ' · Captain' : p.is_vice_captain ? ' · Vice Captain' : ''}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
