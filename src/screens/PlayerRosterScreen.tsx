import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Lock,
  Plus,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { CameraModal } from '../components/CameraModal';
import { MobileShell, SafeImage } from '../components/MobileShell';
import { api, compressImageToDataUrl, uploadImage } from '../lib/api';
import type { Player, PlayerRole, RestrictedPlayer, Team } from '../types';

const PLAYER_ROLES: PlayerRole[] = ['Batsman', 'Bowler', 'All-Rounder', 'Wicketkeeper'];

interface PlayerRosterScreenProps {
  team: Team;
  token: string;
  restrictedPlayers: RestrictedPlayer[];
  onBack: () => void;
  onTeamUpdated: (team: Team) => void;
  onSubmitted: (team: Team) => void;
}

function buildInitialPlayers(team: Team): Player[] {
  if (team.players && team.players.length > 0) {
    return team.players.map((p, i) => ({
      ...p,
      sort_order: i + 1,
      is_captain: i === 0,
      is_vice_captain: i === 1,
    }));
  }
  return [
    {
      sort_order: 1,
      is_captain: true,
      is_vice_captain: false,
      full_name: team.captain_name || '',
      role: 'All-Rounder',
      photo_url: team.captain_photo_url || '',
    },
    {
      sort_order: 2,
      is_captain: false,
      is_vice_captain: true,
      full_name: team.vice_captain_name || '',
      role: 'Batsman',
      photo_url: '',
    },
  ];
}

export function PlayerRosterScreen({
  team,
  token,
  restrictedPlayers,
  onBack,
  onTeamUpdated,
  onSubmitted,
}: PlayerRosterScreenProps) {
  const [players, setPlayers] = useState<Player[]>(() => buildInitialPlayers(team));
  const [uploadingIndex, setUploadingIndex] = useState<number | null>(null);
  const [cameraIndex, setCameraIndex] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeUploadIdxRef = useRef<number>(0);

  const restrictedSet = useMemo(() => {
    return new Set(
      restrictedPlayers.map((rp) => rp.full_name.trim().toLowerCase().replace(/\s+/g, ' '))
    );
  }, [restrictedPlayers]);

  const restrictedConflicts = useMemo(() => {
    return players
      .map((p) => p.full_name.trim())
      .filter((name) => name && restrictedSet.has(name.toLowerCase().replace(/\s+/g, ' ')));
  }, [players, restrictedSet]);

  const updatePlayer = (index: number, patch: Partial<Player>) => {
    setPlayers((prev) =>
      prev.map((p, idx) => (idx === index ? { ...p, ...patch } : p))
    );
  };

  const handleAddPlayer = () => {
    if (players.length >= 15) return;
    setPlayers((prev) => [
      ...prev,
      {
        sort_order: prev.length + 1,
        is_captain: false,
        is_vice_captain: false,
        full_name: '',
        role: 'Batsman',
        photo_url: '',
      },
    ]);
  };

  const handleRemovePlayer = (index: number) => {
    if (index < 2) return; // Captain & Vice Captain stay at 1 and 2
    setPlayers((prev) =>
      prev
        .filter((_, idx) => idx !== index)
        .map((p, idx) => ({
          ...p,
          sort_order: idx + 1,
          is_captain: idx === 0,
          is_vice_captain: idx === 1,
        }))
    );
  };

  const handlePhotoUpload = async (file: File, index: number) => {
    setError('');
    setUploadingIndex(index);
    try {
      const dataUrl = await compressImageToDataUrl(file, 720);
      const url = await uploadImage(dataUrl, token);
      updatePlayer(index, { photo_url: url });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload player photo.');
    } finally {
      setUploadingIndex(null);
    }
  };

  const handleCameraCapture = async (dataUrl: string) => {
    if (cameraIndex === null) return;
    const idx = cameraIndex;
    setUploadingIndex(idx);
    try {
      const url = await uploadImage(dataUrl, token);
      updatePlayer(idx, { photo_url: url });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload photo.');
    } finally {
      setUploadingIndex(null);
    }
  };

  const missingPhotoIndexes = useMemo(() => {
    const missing: number[] = [];
    players.forEach((p, idx) => {
      if (!p.photo_url) missing.push(idx + 1);
    });
    return missing;
  }, [players]);

  const handleSaveDraft = async () => {
    setError('');
    if (missingPhotoIndexes.length > 0) {
      setError(
        `Har player ki tasveer lazmi hai (sirf Team Logo optional hai). Player #${missingPhotoIndexes.join(', #')} ki photo upload ya capture karein.`
      );
      return;
    }
    setSaving(true);
    try {
      const res = await api.updateMyPlayers(token, players);
      onTeamUpdated(res.team);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save player list.');
    } finally {
      setSaving(false);
    }
  };

  const handleRequestSubmit = async () => {
    setError('');
    if (restrictedConflicts.length > 0) {
      setError(
        `A-Level restricted player(s) found: ${restrictedConflicts.join(', ')}. Remove them before submitting.`
      );
      return;
    }
    if (missingPhotoIndexes.length > 0) {
      setError(
        `Har player ki tasveer lazmi hai! Player #${missingPhotoIndexes.join(', #')} ki photo ke baghair aap aage nahi barh sakte.`
      );
      return;
    }
    setSaving(true);
    try {
      const saved = await api.updateMyPlayers(token, players);
      onTeamUpdated(saved.team);
      setConfirmOpen(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Please fix squad errors before submitting.');
    } finally {
      setSaving(false);
    }
  };

  const handleFinalSubmit = async () => {
    setError('');
    setSaving(true);
    try {
      const res = await api.submitMyTeam(token);
      setConfirmOpen(false);
      onSubmitted(res.team);
    } catch (err) {
      setConfirmOpen(false);
      setError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <MobileShell
      title="Player Registration"
      onBack={onBack}
      rightAction={
        <span className="font-mono-num text-xs font-bold text-emerald-800 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200">
          {players.length}/15
        </span>
      }
    >
      <div className="flex-1 p-5 pb-8 space-y-4">
        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-slate-700">
              Step 2 of 2 · Squad List
            </p>
            <p className="text-xs text-slate-600 mt-0.5">
              Max 15 players. Har player ki photograph lazmi hai (sirf Team Logo optional hai).
            </p>
          </div>
          {team.roster_locked ? (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-800">
              <Lock className="w-3.5 h-3.5" />
              Locked
            </span>
          ) : null}
        </div>

        {restrictedConflicts.length > 0 ? (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2.5 text-sm text-red-900">
            <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">A-Level Restricted Player Detected</p>
              <p className="text-xs mt-0.5">
                {restrictedConflicts.join(', ')} — A-Level players are strictly not allowed.
              </p>
            </div>
          </div>
        ) : null}

        {error ? (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm font-medium text-red-800">
            {error}
          </div>
        ) : null}

        <div className="space-y-3">
          {players.map((player, index) => {
            const isRestricted =
              player.full_name.trim() &&
              restrictedSet.has(player.full_name.trim().toLowerCase().replace(/\s+/g, ' '));

            return (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className={`p-4 rounded-2xl border space-y-3 ${
                  isRestricted
                    ? 'border-red-300 bg-red-50/40'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num text-xs font-bold text-slate-500">
                      #{String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                      {index === 0
                        ? 'Captain'
                        : index === 1
                          ? 'Vice Captain'
                          : 'Squad Player'}
                    </span>
                  </div>
                  {index >= 2 && !team.roster_locked ? (
                    <button
                      type="button"
                      onClick={() => handleRemovePlayer(index)}
                      aria-label={`Remove player ${index + 1}`}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  ) : null}
                </div>

                <div className="flex items-start gap-3">
                  {/* Mandatory Player Photo */}
                  <div className="space-y-1.5 shrink-0">
                    <SafeImage
                      src={player.photo_url}
                      alt={`Player ${index + 1}`}
                      className={`w-16 h-16 rounded-xl object-cover bg-slate-50 ${
                        !player.photo_url ? 'ring-2 ring-amber-400' : ''
                      }`}
                      fallbackIcon={<User className="w-5 h-5 text-slate-400" />}
                      fallbackText="Required"
                    />
                    {!team.roster_locked ? (
                      <div className="flex gap-1">
                        <button
                          type="button"
                          disabled={uploadingIndex === index}
                          onClick={() => {
                            activeUploadIdxRef.current = index;
                            fileInputRef.current?.click();
                          }}
                          className="flex-1 min-h-[32px] px-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 flex items-center justify-center cursor-pointer"
                          title="Upload photo"
                        >
                          <Upload className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={uploadingIndex === index}
                          onClick={() => setCameraIndex(index)}
                          className="flex-1 min-h-[32px] px-1.5 rounded-lg bg-slate-900 text-white flex items-center justify-center cursor-pointer"
                          title="Take camera photo"
                        >
                          <Camera className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : null}
                  </div>

                  {/* Full Name & Role */}
                  <div className="flex-1 space-y-2.5 min-w-0">
                    <input
                      type="text"
                      required
                      disabled={team.roster_locked}
                      value={player.full_name}
                      onChange={(e) => updatePlayer(index, { full_name: e.target.value })}
                      placeholder="Player Full Name"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-950 disabled:bg-slate-100 focus:outline-none focus:border-emerald-700"
                    />
                    <select
                      disabled={team.roster_locked}
                      value={player.role}
                      onChange={(e) => updatePlayer(index, { role: e.target.value as PlayerRole })}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-900 disabled:bg-slate-100 focus:outline-none focus:border-emerald-700"
                    >
                      {PLAYER_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handlePhotoUpload(file, activeUploadIdxRef.current);
            e.target.value = '';
          }}
        />

        {!team.roster_locked && players.length < 15 ? (
          <button
            type="button"
            onClick={handleAddPlayer}
            className="w-full min-h-[48px] px-4 rounded-xl border-2 border-dashed border-emerald-600/50 bg-emerald-50/40 hover:bg-emerald-50 text-emerald-900 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Player ({players.length}/15)</span>
          </button>
        ) : players.length >= 15 ? (
          <p className="text-center text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl py-2.5 px-3">
            Maximum 15 players limit reached.
          </p>
        ) : null}

        {/* Bottom Navigation */}
        <div className="pt-2 space-y-2.5">
          {!team.roster_locked ? (
            <>
              <div className="grid grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={onBack}
                  className="min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold text-sm hover:bg-slate-50 cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={saving || uploadingIndex !== null}
                  onClick={handleRequestSubmit}
                  className="col-span-2 min-h-[48px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{saving ? 'Saving...' : 'Next: Submit Registration'}</span>
                </button>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveDraft}
                className="w-full min-h-[44px] rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Save Draft Progress
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onBack}
              className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold text-sm hover:bg-slate-50 cursor-pointer"
            >
              Back
            </button>
          )}
        </div>
      </div>

      {/* Confirmation Sheet before Roster Lock */}
      {confirmOpen ? (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-[430px] bg-white rounded-t-3xl sm:rounded-3xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3 text-amber-800">
              <Lock className="w-6 h-6 shrink-0" />
              <h3 className="font-display text-xl font-bold uppercase text-slate-950">
                Confirm Final Submission
              </h3>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">
              Once submitted, your player list ({players.length} players) will be{' '}
              <strong className="text-slate-950">locked</strong> and sent to the Admin Dashboard for approval. You will not be able to edit player details unless unlocked by an authorized administrator.
            </p>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="min-h-[48px] rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold text-sm cursor-pointer"
              >
                Review Squad
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleFinalSubmit}
                className="min-h-[48px] rounded-xl bg-emerald-700 text-white font-semibold text-sm cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Submitting...' : 'Lock & Submit'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <CameraModal
        open={cameraIndex !== null}
        title={cameraIndex !== null ? `Player #${cameraIndex + 1} Photograph` : 'Player Photograph'}
        onClose={() => setCameraIndex(null)}
        onCapture={handleCameraCapture}
      />
    </MobileShell>
  );
}
