import React, { useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  ArrowLeft,
  ChevronRight,
  Crown,
  Globe,
  HelpCircle,
  LogOut,
  MessageSquarePlus,
  PlaySquare,
  Shield,
  User,
  X,
} from 'lucide-react';
import {
  isOwnerAdminEmail,
  isRunningInIframe,
  signInWithGooglePopup,
  signOutFirebase,
} from '../firebase';
import { PWAInstallSettingsCard } from './PWAInstallControls';

interface SettingsViewProps {
  firebaseUser: FirebaseUser | null;
  videoQuality: string;
  language: string;
  onBack: () => void;
  onOpenFeedback: () => void;
  onOpenAdmin: () => void;
  onShowToast: (msg: string) => void;
  onChangeVideoQuality: (q: string) => void;
  onChangeLanguage: (lang: string) => void;
  onLogout: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  firebaseUser,
  videoQuality,
  language,
  onBack,
  onOpenFeedback,
  onOpenAdmin,
  onShowToast,
  onChangeVideoQuality,
  onChangeLanguage,
  onLogout,
}) => {
  const [activeSheet, setActiveSheet] = useState<
    null | 'account' | 'quality' | 'language' | 'help' | 'logout'
  >(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const versionTapCountRef = React.useRef(0);
  const versionTapTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (versionTapTimerRef.current) {
        window.clearTimeout(versionTapTimerRef.current);
      }
    };
  }, []);

  const handleSecretOwnerTap = () => {
    if (versionTapTimerRef.current) {
      window.clearTimeout(versionTapTimerRef.current);
      versionTapTimerRef.current = null;
    }
    versionTapCountRef.current += 1;
    if (versionTapCountRef.current >= 5) {
      versionTapCountRef.current = 0;
      onOpenAdmin();
      return;
    }
    versionTapTimerRef.current = window.setTimeout(() => {
      versionTapCountRef.current = 0;
      versionTapTimerRef.current = null;
    }, 2500);
  };

  const qualities = [
    'Auto (Recommended)',
    '1080p Full HD',
    '720p HD',
    '480p Data Saver',
  ];
  const languages = ['English', 'Swahili', 'Hindi', 'French'];

  return (
    <div className="w-full max-w-2xl mx-auto px-4 pt-3 pb-24 space-y-4">
      {/* Header */}
      <header className="flex items-center justify-between h-12">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="min-h-[44px] min-w-[44px] -ml-2 rounded-full hover:bg-white/10 flex items-center justify-center text-white transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="font-display text-xl font-bold text-white">Settings</h1>
        <div className="w-10" />
      </header>

      {/* Mini StreamWilly brand mark */}
      <div className="flex items-center justify-center gap-2 py-0.5">
        <span className="w-6 h-6 rounded-full border-2 border-[#E50914] flex items-center justify-center text-[#E50914] font-display font-bold text-xs">
          ▶
        </span>
        <span className="font-display text-base font-bold text-[#E50914]">
          StreamWilly
        </span>
      </div>

      {/* Profile Card */}
      <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          {firebaseUser?.photoURL ? (
            <img
              src={firebaseUser.photoURL}
              alt={firebaseUser.displayName || 'Viewer'}
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-full object-cover border border-white/15 shrink-0"
            />
          ) : (
            <div className="w-14 h-14 rounded-full bg-gradient-to-br from-neutral-700 to-neutral-900 border border-white/15 flex items-center justify-center font-display text-lg font-bold text-white shrink-0">
              SW
            </div>
          )}
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">
              {firebaseUser?.displayName || 'StreamWilly Viewer'}
            </h2>
            <p className="text-xs text-neutral-400 truncate">
              {firebaseUser?.email || 'Free Unlimited Streaming'}
            </p>
          </div>
        </div>
        {firebaseUser ? (
          <span className="shrink-0 px-3 py-1.5 rounded-xl bg-[#450A0E] border border-[#E50914]/40 text-[#ff6b72] text-xs font-semibold inline-flex items-center gap-1.5">
            <Crown className="w-3.5 h-3.5" />
            <span>Signed In</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => {
              setAuthError(null);
              void signInWithGooglePopup()
                .then((u) => onShowToast(`Signed in as ${u.displayName || u.email}`))
                .catch((err: unknown) => {
                  const msg =
                    err instanceof Error && err.message
                      ? err.message
                      : 'Google Sign-In could not open here.';
                  setAuthError(msg);
                });
            }}
            className="shrink-0 px-3 py-2 rounded-xl bg-white text-black text-xs font-bold"
          >
            Sign In
          </button>
        )}
      </section>

      {authError && (
        <div
          role="alert"
          className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3.5 py-2.5 text-xs text-amber-200 leading-relaxed space-y-2"
        >
          <p>{authError}</p>
          {isRunningInIframe() && typeof window !== 'undefined' && (
            <a
              href={window.location.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-white text-black text-[11px] font-bold"
            >
              Open in Browser Tab
            </a>
          )}
        </div>
      )}

      {/* PWA Install Card */}
      <PWAInstallSettingsCard />

      {/* Clean Settings List (NO Chats/Inbox, NO Downloads) */}
      <div className="space-y-2.5 pt-1">
        <button
          type="button"
          onClick={() => setActiveSheet('account')}
          className="w-full min-h-[60px] rounded-2xl bg-[#141414] hover:bg-[#1B1B1E] border border-white/10 px-4 flex items-center justify-between gap-3 transition-colors"
        >
          <div className="flex items-center gap-3.5">
            <span className="w-10 h-10 rounded-xl bg-[#591318] text-[#ff6b72] flex items-center justify-center shrink-0">
              <User className="w-5 h-5" />
            </span>
            <span className="text-sm sm:text-base font-semibold text-white">
              Account
            </span>
          </div>
          <ChevronRight className="w-4 h-4 text-neutral-500" />
        </button>

        <button
          type="button"
          onClick={() => setActiveSheet('quality')}
          className="w-full min-h-[60px] rounded-2xl bg-[#141414] hover:bg-[#1B1B1E] border border-white/10 px-4 flex items-center justify-between gap-3 transition-colors"
        >
          <div className="flex items-center gap-3.5">
            <span className="w-10 h-10 rounded-xl bg-[#591318] text-[#ff6b72] flex items-center justify-center shrink-0">
              <PlaySquare className="w-5 h-5" />
            </span>
            <span className="text-sm sm:text-base font-semibold text-white">
              Video Quality
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-neutral-400">{videoQuality}</span>
            <ChevronRight className="w-4 h-4 text-neutral-500" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveSheet('language')}
          className="w-full min-h-[60px] rounded-2xl bg-[#141414] hover:bg-[#1B1B1E] border border-white/10 px-4 flex items-center justify-between gap-3 transition-colors"
        >
          <div className="flex items-center gap-3.5">
            <span className="w-10 h-10 rounded-xl bg-[#591318] text-[#ff6b72] flex items-center justify-center shrink-0">
              <Globe className="w-5 h-5" />
            </span>
            <span className="text-sm sm:text-base font-semibold text-white">
              Language
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-neutral-400">{language}</span>
            <ChevronRight className="w-4 h-4 text-neutral-500" />
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenFeedback}
          className="w-full min-h-[60px] rounded-2xl bg-[#141414] hover:bg-[#1B1B1E] border border-white/10 px-4 flex items-center justify-between gap-3 transition-colors"
        >
          <div className="flex items-center gap-3.5">
            <span className="w-10 h-10 rounded-xl bg-[#591318] text-[#ff6b72] flex items-center justify-center shrink-0">
              <MessageSquarePlus className="w-5 h-5" />
            </span>
            <span className="text-sm sm:text-base font-semibold text-white">
              Send Feedback
            </span>
          </div>
          <ChevronRight className="w-4 h-4 text-neutral-500" />
        </button>

        <button
          type="button"
          onClick={() => setActiveSheet('help')}
          className="w-full min-h-[60px] rounded-2xl bg-[#141414] hover:bg-[#1B1B1E] border border-white/10 px-4 flex items-center justify-between gap-3 transition-colors"
        >
          <div className="flex items-center gap-3.5">
            <span className="w-10 h-10 rounded-xl bg-[#591318] text-[#ff6b72] flex items-center justify-center shrink-0">
              <HelpCircle className="w-5 h-5" />
            </span>
            <span className="text-sm sm:text-base font-semibold text-white">
              Help
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-neutral-400">Help</span>
            <ChevronRight className="w-4 h-4 text-neutral-500" />
          </div>
        </button>

        {isOwnerAdminEmail(firebaseUser?.email) && (
          <button
            type="button"
            onClick={onOpenAdmin}
            className="w-full min-h-[60px] rounded-2xl bg-[#141414] hover:bg-[#1B1B1E] border border-white/10 px-4 flex items-center justify-between gap-3 transition-colors"
          >
            <div className="flex items-center gap-3.5">
              <span className="w-10 h-10 rounded-xl bg-[#591318] text-[#ff6b72] flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5" />
              </span>
              <span className="text-sm sm:text-base font-semibold text-white">
                Admin Panel
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-neutral-400">Owner Only</span>
              <ChevronRight className="w-4 h-4 text-neutral-500" />
            </div>
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveSheet('logout')}
          className="w-full min-h-[60px] rounded-2xl bg-[#141414] hover:bg-[#1B1B1E] border border-white/10 px-4 flex items-center justify-between gap-3 transition-colors"
        >
          <div className="flex items-center gap-3.5">
            <span className="w-10 h-10 rounded-xl bg-[#591318] text-[#ff6b72] flex items-center justify-center shrink-0">
              <LogOut className="w-5 h-5" />
            </span>
            <span className="text-sm sm:text-base font-semibold text-[#E50914]">
              Log Out
            </span>
          </div>
          <LogOut className="w-4 h-4 text-[#E50914]" />
        </button>
      </div>

      {/* Version Footer (5 quick taps opens private owner Admin gate) */}
      <footer className="pt-4 text-center text-xs text-neutral-500">
        <button
          type="button"
          onClick={handleSecretOwnerTap}
          className="text-xs text-neutral-500 hover:text-neutral-400 focus:outline-none"
        >
          StreamWilly v2.4.1
        </button>
        {' · Privacy · Terms'}
      </footer>

      {/* Contextual Bottom Sheet Modal */}
      {activeSheet && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#161618] border border-white/15 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white capitalize">
                {activeSheet === 'quality'
                  ? 'Video Quality'
                  : activeSheet === 'logout'
                  ? 'Log Out of StreamWilly?'
                  : activeSheet}
              </h3>
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                aria-label="Close dialog"
                className="min-h-[36px] min-w-[36px] rounded-full hover:bg-white/10 flex items-center justify-center text-neutral-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeSheet === 'account' && (
              <div className="space-y-3 text-sm text-neutral-300">
                <p>
                  Account:{' '}
                  {firebaseUser
                    ? `${firebaseUser.displayName || 'Viewer'} (${firebaseUser.email})`
                    : 'Guest Viewer'}
                </p>
                {firebaseUser ? (
                  <button
                    type="button"
                    onClick={() => {
                      void signOutFirebase();
                      setActiveSheet(null);
                    }}
                    className="w-full min-h-[42px] rounded-xl bg-white/10 text-white text-xs font-semibold"
                  >
                    Sign Out Google Account
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSheet(null);
                      setAuthError(null);
                      void signInWithGooglePopup()
                        .then((u) => onShowToast(`Signed in as ${u.displayName || u.email}`))
                        .catch((err: unknown) => {
                          const msg =
                            err instanceof Error && err.message
                              ? err.message
                              : 'Google Sign-In could not open here.';
                          setAuthError(msg);
                        });
                    }}
                    className="w-full min-h-[42px] rounded-xl bg-[#E50914] text-white text-xs font-semibold"
                  >
                    Sign In with Google
                  </button>
                )}
              </div>
            )}

            {activeSheet === 'quality' && (
              <div className="space-y-2">
                {qualities.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => {
                      onChangeVideoQuality(q);
                      setActiveSheet(null);
                    }}
                    className={`w-full min-h-[44px] px-4 rounded-xl text-left text-sm font-medium transition-colors ${
                      videoQuality === q
                        ? 'bg-[#E50914] text-white'
                        : 'bg-[#222] text-neutral-200 hover:bg-[#2a2a2e]'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {activeSheet === 'language' && (
              <div className="space-y-2">
                {languages.map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => {
                      onChangeLanguage(lang);
                      setActiveSheet(null);
                    }}
                    className={`w-full min-h-[44px] px-4 rounded-xl text-left text-sm font-medium transition-colors ${
                      language === lang
                        ? 'bg-[#E50914] text-white'
                        : 'bg-[#222] text-neutral-200 hover:bg-[#2a2a2e]'
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            )}

            {activeSheet === 'help' && (
              <div className="space-y-2 text-sm text-neutral-300">
                <p>
                  StreamWilly curates full-length movies (&gt;40 min), full series episodes (&gt;20 min), and official FunZone trailers where you can request titles directly for the Admin team.
                </p>
                <p className="text-xs text-neutral-400">
                  Landscape player gestures: Swipe Left for Brightness, Swipe Right for Volume, Double-tap Left/Right to skip 10 seconds.
                </p>
              </div>
            )}

            {activeSheet === 'logout' && (
              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveSheet(null)}
                  className="flex-1 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onLogout();
                    setActiveSheet(null);
                  }}
                  className="flex-1 min-h-[44px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-sm font-semibold"
                >
                  Confirm Log Out
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
