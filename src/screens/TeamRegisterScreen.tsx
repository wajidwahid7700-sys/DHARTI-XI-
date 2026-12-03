import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, UserPlus } from 'lucide-react';
import { MobileShell } from '../components/MobileShell';
import { api } from '../lib/api';
import type { AuthSession } from '../types';

interface TeamRegisterScreenProps {
  onBack: () => void;
  onRegistered: (session: AuthSession) => void;
}

export function TeamRegisterScreen({ onBack, onRegistered }: TeamRegisterScreenProps) {
  const [teamName, setTeamName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.registerTeam({
        team_name: teamName,
        password,
        confirm_password: confirmPassword,
      });
      onRegistered(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create team account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <MobileShell title="New Team Registration" onBack={onBack}>
      <div className="flex-1 p-5 flex flex-col justify-between space-y-6">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="space-y-5"
        >
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-bold text-slate-950 uppercase">
              Create Team Account
            </h2>
            <p className="text-sm text-slate-600">
              Each team captain must register an individual account. You will receive an official Team ID after creating your account.
            </p>
          </div>

          {error ? (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm font-medium text-red-800">
              {error}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="reg-team-name" className="block text-xs font-bold uppercase tracking-wide text-slate-700">
                1. Team Name
              </label>
              <input
                id="reg-team-name"
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="Enter official team name"
                className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white text-sm text-slate-950 placeholder:text-slate-400 focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reg-password" className="block text-xs font-bold uppercase tracking-wide text-slate-700">
                2. Create Team Password
              </label>
              <input
                id="reg-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white text-sm text-slate-950 placeholder:text-slate-400 focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reg-confirm-password" className="block text-xs font-bold uppercase tracking-wide text-slate-700">
                3. Confirm Team Password
              </label>
              <input
                id="reg-confirm-password"
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white text-sm text-slate-950 placeholder:text-slate-400 focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div className="pt-2 grid grid-cols-3 gap-3">
              <button
                type="button"
                onClick={onBack}
                className="min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold text-sm hover:bg-slate-50 active:scale-[0.98] transition-all cursor-pointer"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={loading}
                className="col-span-2 min-h-[48px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.98] transition-all cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>{loading ? 'Creating...' : 'Create & Continue'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </MobileShell>
  );
}
