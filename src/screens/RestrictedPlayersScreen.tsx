import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { AlertTriangle, ArrowRight, Ban, Search } from 'lucide-react';
import { MobileShell } from '../components/MobileShell';
import type { RestrictedPlayer } from '../types';

interface RestrictedPlayersScreenProps {
  players: RestrictedPlayer[];
  loading: boolean;
  onBack: () => void;
  onContinue: () => void;
}

export function RestrictedPlayersScreen({
  players,
  loading,
  onBack,
  onContinue,
}: RestrictedPlayersScreenProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return players;
    return players.filter(
      (p) => p.full_name.toLowerCase().includes(q) || p.reason.toLowerCase().includes(q)
    );
  }, [players, query]);

  return (
    <MobileShell title="Tournament Rules" onBack={onBack}>
      <div className="flex-1 flex flex-col justify-between p-5 pb-6 space-y-5">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="space-y-4"
        >
          {/* Official Rule Banner */}
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 space-y-2">
            <div className="flex items-center gap-2.5 text-red-800">
              <Ban className="w-5 h-5 shrink-0" />
              <h2 className="font-display text-xl font-bold tracking-wide uppercase">
                A-LEVEL PLAYERS – NOT ALLOWED
              </h2>
            </div>
            <p className="text-sm font-medium text-red-900 leading-relaxed">
              This is a B-Level Tournament. A-Level players are strictly not allowed.
            </p>
          </div>

          {/* Search Filter */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search restricted player name..."
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-950 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-emerald-600 transition-colors"
            />
          </div>

          {/* List Header */}
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 px-1">
            <span>Restricted Player List</span>
            <span className="font-mono-num">{filtered.length} Listed</span>
          </div>

          {/* Organized List */}
          {loading ? (
            <div className="py-10 text-center text-sm text-slate-500">Loading restricted list...</div>
          ) : filtered.length === 0 ? (
            <div className="p-6 rounded-2xl border border-slate-200 bg-slate-50 text-center space-y-2">
              <AlertTriangle className="w-7 h-7 text-amber-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-900">
                {players.length === 0
                  ? 'No A-Level player names added yet'
                  : 'No matching restricted player found'}
              </p>
              <p className="text-xs text-slate-600 leading-relaxed">
                {players.length === 0
                  ? 'The Tournament Committee manages this list and updates restricted A-Level player names directly.'
                  : 'Try clearing your search query to view the complete list.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white">
              {filtered.map((player, index) => (
                <div
                  key={player.id}
                  className="px-4 py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono-num text-xs font-bold text-slate-400 w-6 shrink-0">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-950 truncate">
                        {player.full_name}
                      </p>
                      <p className="text-xs text-slate-500 truncate">{player.reason}</p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-red-700 shrink-0">
                    Not Allowed
                  </span>
                </div>
              ))}
            </div>
          )}
        </motion.div>

        {/* Bottom Navigation */}
        <div className="pt-2 grid grid-cols-3 gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold text-sm hover:bg-slate-50 active:scale-[0.98] transition-all cursor-pointer"
          >
            Back
          </button>
          <button
            type="button"
            onClick={onContinue}
            className="col-span-2 min-h-[48px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition-all cursor-pointer"
          >
            <span>Continue to Login</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </MobileShell>
  );
}
