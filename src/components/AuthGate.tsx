import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ArrowRight, CalendarClock, CheckSquare, FolderLock } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';

export const AuthGate: React.FC = () => {
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setErrorMsg(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      setErrorMsg(msg);
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col justify-between p-6 md:p-12">
      <div className="max-w-5xl w-full mx-auto flex items-center justify-between border-b border-slate-200 pb-5">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900">
          ZaZen Launchpad Tracker
        </span>
        <span className="text-xs font-mono text-slate-500">
          ZaZen Systems Pvt Ltd · Chennai
        </span>
      </div>

      <main className="max-w-5xl w-full mx-auto my-auto py-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-7 space-y-6">
          <p className="text-xs font-medium text-[#0F4C5C] tracking-wide">
            Accelerator, Grant &amp; Pitch Pipeline
          </p>
          <h1
            className="text-3xl md:text-4xl font-bold tracking-tight text-slate-900 leading-tight"
            style={{ textWrap: 'balance' }}
          >
            Execute every accelerator deadline with stage-honest proof.
          </h1>
          <p className="text-base text-slate-600 leading-relaxed max-w-xl">
            Manage ZaZen’s global robotics fellowships, India CPS grants, and pitch competitions in one synchronized workspace—built around your Medic kit and Scout inspection lead strategy.
          </p>

          <div className="pt-2">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={signingIn}
              className="inline-flex items-center gap-2.5 px-5 py-3 text-sm font-semibold text-white bg-[#0F4C5C] rounded-md hover:bg-[#0B3B48] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <span>{signingIn ? 'Connecting workspace...' : 'Sign in with Google'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            {errorMsg && (
              <p className="mt-3 text-sm text-[#B91C1C]">{errorMsg}</p>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          <div className="p-5 flex items-start gap-3.5">
            <CalendarClock className="w-5 h-5 text-[#0F4C5C] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Deadline Countdown &amp; Reminders
              </h2>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Track AppWorks AW#34 (27 Dec), Luminate (11 Jan), MassRobotics (29 Jan), Grishin (15 Feb), and rolling India calls.
              </p>
            </div>
          </div>

          <div className="p-5 flex items-start gap-3.5">
            <CheckSquare className="w-5 h-5 text-[#0F4C5C] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Per-Submission Action Checklists
              </h2>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Break each program into concrete deliverables—interlock bench proof, pilot footage, DPIIT docs, and safety briefs.
              </p>
            </div>
          </div>

          <div className="p-5 flex items-start gap-3.5">
            <FolderLock className="w-5 h-5 text-[#0F4C5C] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Integrated Document Vault
              </h2>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Pre-loaded with the 21-slide ZaZen Robot Fleet Concept Deck v9, editable Q&amp;A drafts, and local/link file storage.
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto border-t border-slate-200 pt-4 flex items-center justify-between text-xs text-slate-500">
        <span>IIT Madras Research Park · Chennai</span>
        <span>Protected by Firebase Authentication &amp; Firestore Rules</span>
      </footer>
    </div>
  );
};
