import React, { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Camera, Check, Copy, Image as ImageIcon, LogOut, Upload, User } from 'lucide-react';
import { CameraModal } from '../components/CameraModal';
import { MobileShell, SafeImage } from '../components/MobileShell';
import { api, compressImageToDataUrl, uploadImage } from '../lib/api';
import type { Team } from '../types';

interface TeamProfileScreenProps {
  team: Team;
  token: string;
  onTeamUpdated: (team: Team) => void;
  onNext: () => void;
  onLogout: () => void;
}

export function TeamProfileScreen({
  team,
  token,
  onTeamUpdated,
  onNext,
  onLogout,
}: TeamProfileScreenProps) {
  const [teamName, setTeamName] = useState(team.team_name);
  const [logoUrl, setLogoUrl] = useState(team.logo_url);
  const [captainName, setCaptainName] = useState(team.captain_name);
  const [captainMobile, setCaptainMobile] = useState(team.captain_mobile || '');
  const [captainPhotoUrl, setCaptainPhotoUrl] = useState(team.captain_photo_url);
  const [viceCaptainName, setViceCaptainName] = useState(team.vice_captain_name);

  const [copied, setCopied] = useState(false);
  const [uploadingTarget, setUploadingTarget] = useState<'logo' | 'captain' | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const captainInputRef = useRef<HTMLInputElement | null>(null);

  const handleCopyTeamId = async () => {
    try {
      await navigator.clipboard.writeText(team.team_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleFileUpload = async (file: File, target: 'logo' | 'captain') => {
    setError('');
    setUploadingTarget(target);
    try {
      const dataUrl = await compressImageToDataUrl(file, 960);
      const url = await uploadImage(dataUrl, token);
      if (target === 'logo') setLogoUrl(url);
      else setCaptainPhotoUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploadingTarget(null);
    }
  };

  const handleCameraCapture = async (dataUrl: string) => {
    setError('');
    setUploadingTarget('captain');
    try {
      const url = await uploadImage(dataUrl, token);
      setCaptainPhotoUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Camera photo upload failed.');
    } finally {
      setUploadingTarget(null);
    }
  };

  const handleSaveNext = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const digits = captainMobile.trim().replace(/[\s-]/g, '');
    if (!/^0\d{9,12}$/.test(digits)) {
      setError('Captain Mobile Number must start with 0 (e.g. 0300-1234567).');
      return;
    }
    if (!captainPhotoUrl) {
      setError('Please upload or take a live photograph of the Captain.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.updateMyProfile(token, {
        team_name: teamName,
        logo_url: logoUrl,
        captain_name: captainName,
        captain_mobile: captainMobile.trim(),
        captain_photo_url: captainPhotoUrl,
        vice_captain_name: viceCaptainName,
      });
      onTeamUpdated(res.team);
      onNext();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save team profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <MobileShell
      title="Team Profile"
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
        {/* Step Progress & Official Team ID Card */}
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-emerald-800 uppercase tracking-wide">
              Step 1 of 2 · Team ID
            </p>
            <p className="font-mono-num text-xl font-bold text-slate-950 mt-0.5">
              {team.team_code}
            </p>
            <p className="text-xs text-slate-600 mt-0.5">Save this Team ID for future logins</p>
          </div>
          <button
            type="button"
            onClick={handleCopyTeamId}
            className="min-h-[44px] px-3.5 rounded-xl bg-white border border-emerald-300 text-emerald-800 text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer shrink-0"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Copied' : 'Copy ID'}</span>
          </button>
        </div>

        {error ? (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm font-medium text-red-800">
            {error}
          </div>
        ) : null}

        <motion.form
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          onSubmit={handleSaveNext}
          className="space-y-5"
        >
          {/* Team Name */}
          <div className="space-y-1.5">
            <label htmlFor="profile-team-name" className="block text-xs font-bold uppercase tracking-wide text-slate-700">
              Team Name
            </label>
            <input
              id="profile-team-name"
              type="text"
              required
              minLength={2}
              maxLength={60}
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white text-sm text-slate-950 focus:outline-none focus:border-emerald-700"
            />
          </div>

          {/* Optional Team Logo */}
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wide text-slate-700">
              Team Logo (Optional)
            </label>
            <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50 flex items-center gap-4">
              <SafeImage
                src={logoUrl}
                alt="Team logo"
                className="w-16 h-16 rounded-xl object-cover shrink-0 bg-white"
                fallbackIcon={<ImageIcon className="w-6 h-6 text-slate-400" />}
              />
              <div className="flex-1 space-y-2">
                <button
                  type="button"
                  disabled={uploadingTarget === 'logo'}
                  onClick={() => logoInputRef.current?.click()}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold text-xs flex items-center gap-2 hover:bg-slate-100 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>{uploadingTarget === 'logo' ? 'Uploading...' : logoUrl ? 'Change Logo' : 'Upload Logo'}</span>
                </button>
                {logoUrl ? (
                  <button
                    type="button"
                    onClick={() => setLogoUrl('')}
                    className="block text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                  >
                    Remove Logo
                  </button>
                ) : null}
              </div>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileUpload(file, 'logo');
                }}
              />
            </div>
          </div>

          {/* Captain Name */}
          <div className="space-y-1.5">
            <label htmlFor="profile-captain-name" className="block text-xs font-bold uppercase tracking-wide text-slate-700">
              Captain Name
            </label>
            <input
              id="profile-captain-name"
              type="text"
              required
              minLength={2}
              maxLength={60}
              value={captainName}
              onChange={(e) => setCaptainName(e.target.value)}
              placeholder="Full name of team captain"
              className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white text-sm text-slate-950 focus:outline-none focus:border-emerald-700"
            />
          </div>

          {/* Only Captain Mobile Number (starts with 0) */}
          <div className="space-y-1.5">
            <label htmlFor="profile-captain-mobile" className="block text-xs font-bold uppercase tracking-wide text-slate-700">
              Captain Mobile Number (Starts with 0)
            </label>
            <input
              id="profile-captain-mobile"
              type="tel"
              inputMode="numeric"
              required
              value={captainMobile}
              onChange={(e) => {
                const cleaned = e.target.value.replace(/[^0-9-]/g, '');
                setCaptainMobile(cleaned);
              }}
              placeholder="0300-1234567"
              className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white font-mono-num text-sm text-slate-950 focus:outline-none focus:border-emerald-700"
            />
            <p className="text-[11px] text-slate-500">
              Sirf Captain ka mobile number likhein (0 se shuru hona lazmi hai).
            </p>
          </div>

          {/* Captain Photograph: Upload OR Live Camera */}
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wide text-slate-700">
              Captain Photograph (Required)
            </label>
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3">
              <div className="flex items-center gap-4">
                <SafeImage
                  src={captainPhotoUrl}
                  alt="Captain photograph"
                  className="w-20 h-20 rounded-2xl object-cover shrink-0 bg-white"
                  fallbackIcon={<User className="w-7 h-7 text-slate-400" />}
                  fallbackText="No Photo"
                />
                <div className="flex-1 text-xs text-slate-600 leading-relaxed">
                  Upload a clear portrait photograph of the Captain or take a live camera photo now.
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={uploadingTarget === 'captain'}
                  onClick={() => captainInputRef.current?.click()}
                  className="min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold text-xs flex items-center justify-center gap-1.5 hover:bg-slate-100 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>{uploadingTarget === 'captain' ? 'Uploading...' : 'Upload Photo'}</span>
                </button>
                <button
                  type="button"
                  disabled={uploadingTarget === 'captain'}
                  onClick={() => setCameraOpen(true)}
                  className="min-h-[44px] px-3 rounded-xl bg-slate-950 text-white font-semibold text-xs flex items-center justify-center gap-1.5 hover:bg-slate-800 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Live Camera</span>
                </button>
              </div>
              <input
                ref={captainInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileUpload(file, 'captain');
                }}
              />
            </div>
          </div>

          {/* Vice Captain Name */}
          <div className="space-y-1.5">
            <label htmlFor="profile-vc-name" className="block text-xs font-bold uppercase tracking-wide text-slate-700">
              Vice Captain Name
            </label>
            <input
              id="profile-vc-name"
              type="text"
              required
              minLength={2}
              maxLength={60}
              value={viceCaptainName}
              onChange={(e) => setViceCaptainName(e.target.value)}
              placeholder="Full name of vice captain"
              className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white text-sm text-slate-950 focus:outline-none focus:border-emerald-700"
            />
          </div>

          {/* Actions */}
          <div className="pt-2 grid grid-cols-3 gap-3">
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold text-sm hover:bg-slate-50 cursor-pointer"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={saving || uploadingTarget !== null}
              className="col-span-2 min-h-[48px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.98] transition-all cursor-pointer"
            >
              <span>{saving ? 'Saving...' : 'Next: Player Roster'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </motion.form>
      </div>

      <CameraModal
        open={cameraOpen}
        title="Captain Live Photograph"
        onClose={() => setCameraOpen(false)}
        onCapture={handleCameraCapture}
      />
    </MobileShell>
  );
}
