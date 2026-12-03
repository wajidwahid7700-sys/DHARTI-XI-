import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Trophy } from 'lucide-react';
import { ClubCrest } from '../components/ClubCrest';
import { MobileShell, SafeImage } from '../components/MobileShell';

interface WelcomeScreenProps {
  onContinue: () => void;
}

export function WelcomeScreen({ onContinue }: WelcomeScreenProps) {
  return (
    <MobileShell hideHeader>
      <div className="flex-1 flex flex-col bg-white">
        {/* Top Official Stadium Banner */}
        <div className="relative h-56 w-full overflow-hidden bg-emerald-950">
          <SafeImage
            src="/src/assets/images/welcome_cricket_pitch_1796292481022.jpg"
            alt="Dharti Cricket Club Cricket Pitch"
            className="w-full h-full object-cover"
            fallbackIcon={<Trophy className="w-10 h-10 text-emerald-700" />}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-white via-black/35 to-black/45" />
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="absolute top-4 left-0 right-0 flex justify-center"
          >
            <span className="font-display text-xs font-semibold tracking-[0.28em] text-white/95 uppercase drop-shadow">
              Official Registration Portal
            </span>
          </motion.div>
        </div>

        {/* Crest overlapping pitch and white canvas */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          className="-mt-14 relative z-10 flex justify-center"
        >
          <div className="p-2 rounded-3xl bg-white shadow-md border border-slate-100">
            <ClubCrest className="w-24 h-26" />
          </div>
        </motion.div>

        {/* Main Official Typography Block */}
        <div className="flex-1 px-6 pt-5 pb-6 flex flex-col justify-between">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="text-center space-y-5"
          >
            <p className="font-display text-sm font-bold tracking-[0.32em] text-emerald-700 uppercase">
              WELCOME
            </p>

            <div className="space-y-1.5">
              <h1 className="font-display text-4xl font-bold tracking-tight text-slate-950 uppercase leading-[1.02] text-balance">
                DHARTI CRICKET CLUB
              </h1>
              <p className="font-display text-2xl font-bold tracking-[0.18em] text-amber-700 uppercase">
                JHAMPIR
              </p>
            </div>

            <div className="h-px w-20 bg-emerald-600/40 mx-auto" />

            <div className="space-y-1.5 pt-1">
              <h2 className="font-display text-xl font-bold tracking-wide text-slate-900 uppercase">
                B-LEVEL CRICKET TOURNAMENT
              </h2>
              <p className="text-sm font-semibold tracking-[0.16em] text-emerald-800 uppercase">
                ALL JHAMPIR LEVEL
              </p>
            </div>

            <div className="pt-2 flex items-center justify-center gap-3 text-xs font-medium text-slate-600">
              <span>Max 15 Players</span>
              <span aria-hidden="true">·</span>
              <span>Verified Captains</span>
              <span aria-hidden="true">·</span>
              <span>Official Entry</span>
            </div>
          </motion.div>

          {/* Bottom Thumb-Zone Action */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="pt-8 space-y-3"
          >
            <button
              type="button"
              onClick={onContinue}
              className="w-full min-h-[52px] px-6 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-display text-lg font-bold tracking-wider uppercase flex items-center justify-center gap-2.5 shadow-lg shadow-emerald-900/15 active:scale-[0.98] transition-all cursor-pointer"
            >
              <span>Continue</span>
              <ArrowRight className="w-5 h-5" />
            </button>
            <p className="text-center text-xs text-slate-500">
              Dharti Cricket Club Tournament Committee · Jhampir
            </p>
          </motion.div>
        </div>
      </div>
    </MobileShell>
  );
}
