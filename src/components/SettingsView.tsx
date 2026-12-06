import React, { useState } from 'react';
import {
  ArrowLeft,
  Bell,
  ChevronRight,
  Crown,
  Download,
  Globe,
  HelpCircle,
  LogOut,
  MessageCircle,
  PlaySquare,
  Shield,
  User,
  X,
} from 'lucide-react';
import type { UserAccount } from '../types/streamwilly';
import { PWAInstallSettingsCard } from './PWAInstallControls';

interface SettingsViewProps {
  currentUser: UserAccount | null;
  unreadChatCount: number;
  downloadsCount: number;
  videoQuality: string;
  language: string;
  notificationsEnabled: boolean;
  onBack: () => void;
  onOpenInbox: () => void;
  onRequireAccount: (reason: string) => void;
  onUpdateChatPrivacy: (patch: {
    allowMutualChats?: boolean;
    showOnlineStatus?: boolean;
    readReceipts?: boolean;
  }) => void;
  onOpenDownloads: () => void;
  onOpenAdmin: () => void;
  onChangeVideoQuality: (q: string) => void;
  onChangeLanguage: (lang: string) => void;
  onToggleNotifications: () => void;
  onLogout: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentUser,
  unreadChatCount,
  downloadsCount,
  videoQuality,
  language,
  notificationsEnabled,
  onBack,
  onOpenInbox,
  onRequireAccount,
  onUpdateChatPrivacy,
  onOpenDownloads,
  onOpenAdmin,
  onChangeVideoQuality,
  onChangeLanguage,
  onToggleNotifications,
  onLogout,
}) => {
  const [activeSheet, setActiveSheet] = useState<
    null | 'account' | 'quality' | 'language' | 'help' | 'logout'
  >(null);

  const qualities = [
    'Auto (Recommended)',
    '1080p Full HD',
    '720p HD',
    '480p Data Saver',
  ];
  const languages = ['English', 'Swahili', 'Hindi', 'French'];

  const allowMutualChats = currentUser ? currentUser.allowMutualChats : true;
  const showOnlineStatus = currentUser ? currentUser.showOnlineStatus : true;
  const readReceipts = currentUser ? currentUser.readReceipts : true;

  const handleToggleChatSetting = (
    key: 'allowMutualChats' | 'showOnlineStatus' | 'readReceipts',
    nextVal: boolean
  ) => {
    if (!currentUser) {
      onRequireAccount('Create Account to interact');
      return;
    }
    onUpdateChatPrivacy({ [key]: nextVal });
  };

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

      {/* TOP SECTION: Messages & Chat (Big Inbox button + 3 privacy toggles) */}
      <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageCircle className="w-4 h-4 text-[#0084FF]" />
            <h2 className="font-display text-sm font-bold uppercase tracking-wider text-neutral-300">
              Messages &amp; Chat
            </h2>
          </div>
          {unreadChatCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-[#0084FF] text-white text-[11px] font-bold tabular-nums">
              {unreadChatCount} unread
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenInbox}
          className="w-full min-h-[52px] rounded-xl bg-[#0084FF] hover:bg-[#0073e6] text-white font-display text-base font-bold flex items-center justify-between px-4 transition-colors shadow-lg shadow-[#0084FF]/20"
        >
          <span>Inbox 💬</span>
          <div className="flex items-center gap-2">
            {unreadChatCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-white text-[#0084FF] text-xs font-extrabold tabular-nums">
                {unreadChatCount}
              </span>
            )}
            <ChevronRight className="w-5 h-5" />
          </div>
        </button>

        <div className="space-y-2 pt-1">
          <label className="flex items-center justify-between gap-3 py-1.5 cursor-pointer">
            <span className="text-xs sm:text-sm text-neutral-200 font-medium">
              Allow chats from mutual followers
            </span>
            <input
              type="checkbox"
              checked={allowMutualChats}
              onChange={(e) =>
                handleToggleChatSetting('allowMutualChats', e.target.checked)
              }
              aria-label="Allow chats from mutual followers"
              className="accent-[#0084FF] w-4 h-4"
            />
          </label>

          <label className="flex items-center justify-between gap-3 py-1.5 cursor-pointer border-t border-white/5">
            <span className="text-xs sm:text-sm text-neutral-200 font-medium">
              Show online status
            </span>
            <input
              type="checkbox"
              checked={showOnlineStatus}
              onChange={(e) =>
                handleToggleChatSetting('showOnlineStatus', e.target.checked)
              }
              aria-label="Show online status"
              className="accent-[#0084FF] w-4 h-4"
            />
          </label>

          <label className="flex items-center justify-between gap-3 py-1.5 cursor-pointer border-t border-white/5">
            <span className="text-xs sm:text-sm text-neutral-200 font-medium">
              Read receipts
            </span>
            <input
              type="checkbox"
              checked={readReceipts}
              onChange={(e) =>
                handleToggleChatSetting('readReceipts', e.target.checked)
              }
              aria-label="Read receipts"
              className="accent-[#0084FF] w-4 h-4"
            />
          </label>
        </div>
      </section>

      {/* Profile Card */}
      <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          {currentUser ? (
            <img
              src={currentUser.avatarUrl}
              alt={currentUser.displayName}
              className="w-14 h-14 rounded-full object-cover border border-white/15 shrink-0"
            />
          ) : (
            <div className="w-14 h-14 rounded-full bg-gradient-to-br from-neutral-700 to-neutral-900 border border-white/15 flex items-center justify-center font-display text-lg font-bold text-white shrink-0">
              SW
            </div>
          )}
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">
              {currentUser ? currentUser.displayName : 'Guest Viewer'}
            </h2>
            <p className="text-xs text-neutral-400 truncate">
              {currentUser
                ? `@${currentUser.username}`
                : 'Create account to interact & chat'}
            </p>
          </div>
        </div>
        {currentUser ? (
          <span className="shrink-0 px-3 py-1.5 rounded-xl bg-[#450A0E] border border-[#E50914]/40 text-[#ff6b72] text-xs font-semibold inline-flex items-center gap-1.5">
            <Crown className="w-3.5 h-3.5" />
            <span>Member</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => onRequireAccount('Create Account to interact')}
            className="shrink-0 px-3 py-2 rounded-xl bg-[#E50914] text-white text-xs font-semibold"
          >
            Sign Up
          </button>
        )}
      </section>

      {/* PWA Install Card (hidden when already running in standalone mode) */}
      <PWAInstallSettingsCard />

      {/* Settings List (NO Download ZIP here — Admin Panel only) */}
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
          onClick={onToggleNotifications}
          className="w-full min-h-[60px] rounded-2xl bg-[#141414] hover:bg-[#1B1B1E] border border-white/10 px-4 flex items-center justify-between gap-3 transition-colors"
        >
          <div className="flex items-center gap-3.5">
            <span className="w-10 h-10 rounded-xl bg-[#591318] text-[#ff6b72] flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </span>
            <span className="text-sm sm:text-base font-semibold text-white">
              Notifications
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-neutral-400">
              {notificationsEnabled ? 'On' : 'Off'}
            </span>
            <ChevronRight className="w-4 h-4 text-neutral-500" />
          </div>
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
          onClick={onOpenDownloads}
          className="w-full min-h-[60px] rounded-2xl bg-[#141414] hover:bg-[#1B1B1E] border border-white/10 px-4 flex items-center justify-between gap-3 transition-colors"
        >
          <div className="flex items-center gap-3.5">
            <span className="w-10 h-10 rounded-xl bg-[#591318] text-[#ff6b72] flex items-center justify-center shrink-0">
              <Download className="w-5 h-5" />
            </span>
            <span className="text-sm sm:text-base font-semibold text-white">
              Downloads
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-neutral-400 tabular-nums">
              {downloadsCount} Downloaded
            </span>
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
            <span className="text-xs text-neutral-400">Protected</span>
            <ChevronRight className="w-4 h-4 text-neutral-500" />
          </div>
        </button>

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

      {/* Version Footer */}
      <footer className="pt-4 text-center text-xs text-neutral-500">
        StreamWilly v2.4.1 · Privacy · Terms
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
              <div className="space-y-2 text-sm text-neutral-300">
                <p>
                  Account:{' '}
                  {currentUser
                    ? `${currentUser.displayName} (@${currentUser.username})`
                    : 'Guest Viewer'}
                </p>
                <p>
                  {currentUser
                    ? currentUser.bio
                    : 'Create an account to post FunZone reels and chat with mutual followers.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setActiveSheet(null);
                    onRequireAccount(
                      currentUser ? 'Edit Profile' : 'Create Account to interact'
                    );
                  }}
                  className="w-full min-h-[42px] rounded-xl bg-[#E50914] text-white text-xs font-semibold mt-2"
                >
                  {currentUser ? 'Edit Username / Avatar / Bio' : 'Create Account'}
                </button>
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
                  StreamWilly curates full-length movies (&gt;40 min) and full series episodes (&gt;20 min) via YouTube Data API v3, alongside FunZone 5-min vertical reels.
                </p>
                <p className="text-xs text-neutral-400">
                  Community rules: No sexual content, no nudity, no hate, no violence. Violators will be banned.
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
