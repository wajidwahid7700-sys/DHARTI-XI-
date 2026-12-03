import React, { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, Lock, Shield, UserPlus } from 'lucide-react';
import { MobileShell } from '../components/MobileShell';
import { api } from '../lib/api';
import type { AuthSession } from '../types';

interface LoginScreenProps {
  onBack: () => void;
  onCreateTeam: () => void;
  onAuthenticated: (session: AuthSession) => void;
}

export function LoginScreen({ onBack, onCreateTeam, onAuthenticated }: LoginScreenProps) {
  const [mode, setMode] = useState<'team' | 'admin'>('team');

  // Team login state
  const [teamId, setTeamId] = useState('');
  const [teamPassword, setTeamPassword] = useState('');

  // Admin login state
  const [adminId, setAdminId] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Secret multi-tap timestamps for hidden admin access below Create New Team Registration
  const secretTapTimesRef = useRef<number[]>([]);

  const handleSecretTap = () => {
    const now = Date.now();
    const recent = secretTapTimesRef.current.filter((t) => now - t < 2500);
    recent.push(now);
    secretTapTimesRef.current = recent;
    if (recent.length >= 5) {
      secretTapTimesRef.current = [];
      setError('');
      setMode('admin');
    }
  };

  const handleTeamLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.loginTeam({ team_id: teamId, password: teamPassword });
      onAuthenticated(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Team login failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.loginAdmin({ admin_id: adminId, password: adminPassword });
      onAuthenticated(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <MobileShell
      title={mode === 'admin' ? 'Restricted Access' : 'Tournament Login'}
      onBack={
        mode === 'admin'
          ? () => {
              setError('');
              setMode('team');
            }
          : onBack
      }
    >
      <div className="flex-1 p-5 flex flex-col justify-between space-y-6">
        <motion.div
          key={mode}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="space-y-5"
        >
          {error ? (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm font-medium text-red-800">
              {error}
            </div>
          ) : null}

          {mode === 'team' ? (
            <div className="space-y-5">
              <div className="space-y-1">
                <h2 className="font-display text-2xl font-bold text-slate-950 uppercase">
                  Team Registration Login
                </h2>
                <p className="text-sm text-slate-600">
                  Sign in with your Team ID and Password, or create a new team registration.
                </p>
              </div>

              <form onSubmit={handleTeamLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="team-id" className="block text-xs font-bold uppercase tracking-wide text-slate-700">
                    Team ID
                  </label>
                  <input
                    id="team-id"
                    type="text"
                    required
                    value={teamId}
                    onChange={(e) => setTeamId(e.target.value)}
                    placeholder="e.g. DCC-101 or Team Name"
                    className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white text-sm text-slate-950 placeholder:text-slate-400 focus:outline-none focus:border-emerald-700"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="team-password" className="block text-xs font-bold uppercase tracking-wide text-slate-700">
                    Team Password
                  </label>
                  <input
                    id="team-password"
                    type="password"
                    required
                    value={teamPassword}
                    onChange={(e) => setTeamPassword(e.target.value)}
                    placeholder="Enter team password"
                    className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white text-sm text-slate-950 placeholder:text-slate-400 focus:outline-none focus:border-emerald-700"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[48px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  <span>{loading ? 'Signing in...' : 'Login'}</span>
                </button>
              </form>

              <div className="pt-3 border-t border-slate-200 space-y-3">
                <p className="text-xs font-medium text-slate-500 text-center">
                  New captain registering a team for the first time?
                </p>
                <button
                  type="button"
                  onClick={onCreateTeam}
                  className="w-full min-h-[48px] px-5 rounded-xl border-2 border-emerald-700 bg-emerald-50/50 hover:bg-emerald-50 text-emerald-900 font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Create New Team Registration</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="space-y-1">
                <h2 className="font-display text-2xl font-bold text-slate-950 uppercase">
                  Admin Login
                </h2>
                <p className="text-sm text-slate-600">
                  Authorized tournament administrators only. Sign in to manage teams, payments, and squads.
                </p>
              </div>

              <form onSubmit={handleAdminLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="admin-id" className="block text-xs font-bold uppercase tracking-wide text-slate-700">
                    Admin ID
                  </label>
                  <input
                    id="admin-id"
                    type="text"
                    required
                    autoCapitalize="characters"
                    value={adminId}
                    onChange={(e) => setAdminId(e.target.value)}
                    placeholder="Enter Admin ID"
                    className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white text-sm text-slate-950 placeholder:text-slate-400 focus:outline-none focus:border-slate-950"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="admin-password" className="block text-xs font-bold uppercase tracking-wide text-slate-700">
                    Admin Password
                  </label>
                  <input
                    id="admin-password"
                    type="password"
                    required
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Enter Admin Password"
                    className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white text-sm text-slate-950 placeholder:text-slate-400 focus:outline-none focus:border-slate-950"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[48px] px-5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <Shield className="w-4 h-4" />
                  <span>{loading ? 'Verifying...' : 'Admin Login'}</span>
                </button>
              </form>

              <button
                type="button"
                onClick={() => {
                  setError('');
                  setMode('team');
                }}
                className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-slate-50 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Team Login</span>
              </button>
            </div>
          )}
        </motion.div>

        {/* Hidden Admin Trigger below Create New Team Registration */}
        <div
          onClick={mode === 'team' ? handleSecretTap : undefined}
          className="pt-4 pb-2 text-center text-xs text-slate-500 select-none"
        >
          DHARTI CRICKET CLUB · B-Level Tournament Jhampir
        </div>
      </div>
    </MobileShell>
  );
}
