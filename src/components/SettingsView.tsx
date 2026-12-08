import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Download,
  FileText,
  HardDrive,
  HelpCircle,
  Info,
  Lock,
  LogOut,
  Play,
  RotateCcw,
  Shield,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type {
  DownloadMethodMode,
  DownloadQualityMode,
  DownloadSpeedMode,
  PlaybackSpeedRate,
  SkipJumpSeconds,
  StreamWillySettings,
  UserAccountPublic,
} from '../types/streamwilly';
import { formatBytes, getTotalOfflineStorageBytes } from '../utils/download';
import { APP_VERSION, resetLocalSettings } from '../utils/settings';
import { PWAInstallSettingsCard } from './PWAInstallControls';

interface SettingsViewProps {
  settings: StreamWillySettings;
  user: UserAccountPublic | null;
  onUpdateSettings: (next: StreamWillySettings) => void;
  onBack: () => void;
  onOpenMyDownloads: () => void;
  onOpenHelp: () => void;
  onOpenTerms: () => void;
  onOpenPrivacy: () => void;
  onOpenAboutWelcome: () => void;
  onOpenLogin: () => void;
  onOpenSignup: () => void;
  onLogoutUser: () => void;
  onDeleteAccount: () => Promise<boolean>;
  onToast: (msg: string) => void;
}

const ToggleSwitch: React.FC<{
  checked: boolean;
  onChange: (val: boolean) => void;
  label: string;
  testId?: string;
}> = ({ checked, onChange, label, testId }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    data-testid={testId}
    onClick={() => onChange(!checked)}
    className={`relative w-12 h-7 rounded-full transition-colors duration-200 shrink-0 ${
      checked ? 'bg-[#E50914]' : 'bg-white/20'
    }`}
  >
    <span
      className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow transition-transform duration-200 ${
        checked ? 'translate-x-5' : 'translate-x-0'
      }`}
    />
  </button>
);

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  user,
  onUpdateSettings,
  onBack,
  onOpenMyDownloads,
  onOpenHelp,
  onOpenTerms,
  onOpenPrivacy,
  onOpenAboutWelcome,
  onOpenLogin,
  onOpenSignup,
  onLogoutUser,
  onDeleteAccount,
  onToast,
}) => {
  const [storageBytes, setStorageBytes] = useState(0);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [hideSoonOpen, setHideSoonOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    void getTotalOfflineStorageBytes().then(setStorageBytes);
  }, []);

  const updateField = <K extends keyof StreamWillySettings>(
    key: K,
    value: StreamWillySettings[K]
  ) => {
    onUpdateSettings({ ...settings, [key]: value });
  };

  const handleReset = () => {
    const defaults = resetLocalSettings();
    onUpdateSettings(defaults);
    onToast('Settings reset to default.');
  };

  const handleConfirmDeleteAccount = async () => {
    if (deleteConfirmText !== 'DELETE') return;
    setDeleting(true);
    const ok = await onDeleteAccount();
    setDeleting(false);
    if (ok) {
      setDeleteModalOpen(false);
      setDeleteConfirmText('');
    }
  };

  return (
    <div
      data-testid="settings-page"
      className="w-full max-w-3xl mx-auto px-4 pt-3 pb-28 space-y-6"
    >
      <header className="flex items-center justify-between h-12">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="min-h-[44px] min-w-[44px] -ml-2 rounded-full hover:bg-white/10 flex items-center justify-center text-white"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="font-display text-xl font-extrabold text-white">Settings</h1>
        <div className="w-10" />
      </header>

      <PWAInstallSettingsCard />

      {/* SECTION 1: DOWNLOADS */}
      <section className="rounded-2xl bg-[#141414] border border-white/10 divide-y divide-white/10 overflow-hidden">
        <div className="px-4 py-3 bg-white/[0.03] flex items-center gap-2">
          <Download className="w-4 h-4 text-[#E50914]" />
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-neutral-300">
            Downloads
          </h2>
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-white">Wi-Fi only</p>
            <p className="text-xs text-neutral-400">
              Warn before downloading over mobile data
            </p>
          </div>
          <ToggleSwitch
            checked={settings.wifiOnly}
            onChange={(v) => updateField('wifiOnly', v)}
            label="Wi-Fi only"
            testId="setting-wifi-only"
          />
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-white">Downloads at once</p>
            <p className="text-xs text-neutral-400">Concurrent downloads limit</p>
          </div>
          <select
            aria-label="Downloads at once"
            value={settings.downloadsAtOnce}
            onChange={(e) =>
              updateField('downloadsAtOnce', Number(e.target.value) as 1 | 2 | 3 | 4)
            }
            className="min-h-[40px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-xs font-bold text-white"
          >
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-white">Delete after watching</p>
            <p className="text-xs text-neutral-400">
              Free offline space once playback finishes
            </p>
          </div>
          <ToggleSwitch
            checked={settings.deleteAfterWatching}
            onChange={(v) => updateField('deleteAfterWatching', v)}
            label="Delete after watching"
          />
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-white">Download speed</p>
          </div>
          <select
            aria-label="Download speed"
            value={settings.downloadSpeed}
            onChange={(e) => updateField('downloadSpeed', e.target.value as DownloadSpeedMode)}
            className="min-h-[40px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-xs font-bold text-white"
          >
            <option value="normal">Normal</option>
            <option value="fast">Fast</option>
            <option value="max">Max</option>
          </select>
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-white">Tell me when finishes</p>
            <p className="text-xs text-neutral-400">Show completion notification toast</p>
          </div>
          <ToggleSwitch
            checked={settings.tellMeWhenFinishes}
            onChange={(v) => updateField('tellMeWhenFinishes', v)}
            label="Tell me when finishes"
          />
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-white">Automatic download pages</p>
          </div>
          <ToggleSwitch
            checked={settings.automaticDownloadPages}
            onChange={(v) => updateField('automaticDownloadPages', v)}
            label="Automatic download pages"
          />
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-white">Download method</p>
          </div>
          <select
            aria-label="Download method"
            value={settings.downloadMethod}
            onChange={(e) =>
              updateField('downloadMethod', e.target.value as DownloadMethodMode)
            }
            className="min-h-[40px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-xs font-bold text-white"
          >
            <option value="standard">Standard</option>
            <option value="keep_searching">Keep searching</option>
          </select>
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-white">Best quality</p>
          </div>
          <select
            aria-label="Best quality"
            value={settings.bestQuality}
            onChange={(e) =>
              updateField('bestQuality', e.target.value as DownloadQualityMode)
            }
            className="min-h-[40px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-xs font-bold text-white"
          >
            <option value="360p">360p</option>
            <option value="480p">480p</option>
            <option value="720p">720p</option>
            <option value="1080p">1080p</option>
          </select>
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-white">Offer copied video links</p>
          </div>
          <ToggleSwitch
            checked={settings.offerCopiedYouTubeLinks}
            onChange={(v) => updateField('offerCopiedYouTubeLinks', v)}
            label="Offer copied video links"
          />
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-white">Save to Device Files (old way)</p>
            <p className="text-xs text-neutral-400">
              Off = Save inside StreamWilly offline storage (recommended)
            </p>
          </div>
          <ToggleSwitch
            checked={settings.saveToDeviceFiles}
            onChange={(v) => updateField('saveToDeviceFiles', v)}
            label="Save to Device Files (old way)"
            testId="setting-save-device-files"
          />
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <HardDrive className="w-4 h-4 text-neutral-400 shrink-0" />
            <div>
              <p className="text-sm font-bold text-white">Storage Used</p>
              <p className="text-xs text-neutral-400 tabular-nums">
                {formatBytes(storageBytes)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenMyDownloads}
            data-testid="settings-manage-downloads-btn"
            className="min-h-[40px] px-3.5 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-xs font-bold whitespace-nowrap"
          >
            Manage Downloads
          </button>
        </div>
      </section>

      {/* SECTION 2: PLAYBACK */}
      <section className="rounded-2xl bg-[#141414] border border-white/10 divide-y divide-white/10 overflow-hidden">
        <div className="px-4 py-3 bg-white/[0.03] flex items-center gap-2">
          <Play className="w-4 h-4 text-[#E50914]" />
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-neutral-300">
            Playback
          </h2>
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-white">Play next episode automatically</p>
          </div>
          <ToggleSwitch
            checked={settings.playNextEpisodeAuto}
            onChange={(v) => updateField('playNextEpisodeAuto', v)}
            label="Play next episode automatically"
          />
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-white">Subtitles on automatically</p>
          </div>
          <ToggleSwitch
            checked={settings.subtitlesOnAuto}
            onChange={(v) => updateField('subtitlesOnAuto', v)}
            label="Subtitles on automatically"
          />
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-white">Skip jumps</p>
            <p className="text-xs text-neutral-400">Double-tap left/right seconds</p>
          </div>
          <select
            aria-label="Skip jumps"
            data-testid="setting-skip-jumps"
            value={settings.skipJumpsSeconds}
            onChange={(e) =>
              updateField('skipJumpsSeconds', Number(e.target.value) as SkipJumpSeconds)
            }
            className="min-h-[40px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-xs font-bold text-white"
          >
            <option value={5}>5s</option>
            <option value={10}>10s</option>
            <option value={15}>15s</option>
            <option value={30}>30s</option>
          </select>
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-white">Starting speed</p>
          </div>
          <select
            aria-label="Starting speed"
            data-testid="setting-starting-speed"
            value={settings.startingSpeed}
            onChange={(e) =>
              updateField('startingSpeed', Number(e.target.value) as PlaybackSpeedRate)
            }
            className="min-h-[40px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-xs font-bold text-white"
          >
            <option value={0.5}>0.5x</option>
            <option value={0.75}>0.75x</option>
            <option value={1}>1x</option>
            <option value={1.25}>1.25x</option>
            <option value={1.5}>1.5x</option>
            <option value={2}>2x</option>
          </select>
        </div>
      </section>

      {/* SECTION 3: PRIVACY */}
      <section className="rounded-2xl bg-[#141414] border border-white/10 divide-y divide-white/10 overflow-hidden">
        <div className="px-4 py-3 bg-white/[0.03] flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#E50914]" />
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-neutral-300">
            Privacy
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setHideSoonOpen(true)}
          className="w-full p-4 flex items-center justify-between gap-3 hover:bg-white/[0.03] text-left"
        >
          <span className="text-sm font-bold text-white">Hide earlier videos</span>
          <ChevronRight className="w-4 h-4 text-neutral-500" />
        </button>

        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-white">Block ads</p>
          </div>
          <ToggleSwitch
            checked={settings.blockAds}
            onChange={(v) => updateField('blockAds', v)}
            label="Block ads"
          />
        </div>
      </section>

      {/* SECTION 4: ACCOUNT */}
      <section className="rounded-2xl bg-[#141414] border border-white/10 overflow-hidden">
        <div className="px-4 py-3 bg-white/[0.03] flex items-center gap-2 border-b border-white/10">
          <User className="w-4 h-4 text-[#E50914]" />
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-neutral-300">
            Account
          </h2>
        </div>

        {user ? (
          <div className="p-4 space-y-3">
            <div>
              <p className="text-sm font-bold text-white">{user.name}</p>
              <p className="text-xs text-neutral-400">{user.email}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onLogoutUser}
                className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold inline-flex items-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                <span>Logout</span>
              </button>
              <button
                type="button"
                onClick={() => setDeleteModalOpen(true)}
                data-testid="open-delete-account-btn"
                className="min-h-[44px] px-4 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-xs font-bold inline-flex items-center gap-2"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete My Account</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="p-4 flex items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenLogin}
              className="flex-1 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold"
            >
              Login
            </button>
            <button
              type="button"
              onClick={onOpenSignup}
              className="flex-1 min-h-[44px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-xs font-bold"
            >
              Sign Up
            </button>
          </div>
        )}
      </section>

      {/* SECTION 5: ABOUT & HELP */}
      <section className="rounded-2xl bg-[#141414] border border-white/10 divide-y divide-white/10 overflow-hidden">
        <div className="px-4 py-3 bg-white/[0.03] flex items-center gap-2">
          <Info className="w-4 h-4 text-[#E50914]" />
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-neutral-300">
            About &amp; Help
          </h2>
        </div>

        <button
          type="button"
          onClick={() => onToast('You are on latest')}
          className="w-full p-4 flex items-center justify-between gap-3 hover:bg-white/[0.03] text-left"
        >
          <div>
            <p className="text-sm font-bold text-white">Check for updates</p>
            <p className="text-xs text-neutral-400">Installed version {APP_VERSION}</p>
          </div>
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
        </button>

        <button
          type="button"
          onClick={() => setWhatsNewOpen(true)}
          className="w-full p-4 flex items-center justify-between gap-3 hover:bg-white/[0.03] text-left"
        >
          <span className="text-sm font-bold text-white">What&apos;s new</span>
          <ChevronRight className="w-4 h-4 text-neutral-500" />
        </button>

        <button
          type="button"
          onClick={onOpenAboutWelcome}
          className="w-full p-4 flex items-center justify-between gap-3 hover:bg-white/[0.03] text-left"
        >
          <span className="text-sm font-bold text-white">About StreamWilly</span>
          <ChevronRight className="w-4 h-4 text-neutral-500" />
        </button>

        <button
          type="button"
          onClick={onOpenTerms}
          className="w-full p-4 flex items-center justify-between gap-3 hover:bg-white/[0.03] text-left"
        >
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-neutral-400" />
            <span className="text-sm font-bold text-white">Terms</span>
          </div>
          <ChevronRight className="w-4 h-4 text-neutral-500" />
        </button>

        <button
          type="button"
          onClick={onOpenPrivacy}
          className="w-full p-4 flex items-center justify-between gap-3 hover:bg-white/[0.03] text-left"
        >
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-neutral-400" />
            <span className="text-sm font-bold text-white">Privacy Policy</span>
          </div>
          <ChevronRight className="w-4 h-4 text-neutral-500" />
        </button>

        <button
          type="button"
          onClick={onOpenHelp}
          data-testid="settings-help-btn"
          className="w-full p-4 flex items-center justify-between gap-3 hover:bg-white/[0.03] text-left"
        >
          <div className="flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-[#E50914]" />
            <span className="text-sm font-bold text-white">Help &amp; Support</span>
          </div>
          <ChevronRight className="w-4 h-4 text-neutral-500" />
        </button>
      </section>

      <button
        type="button"
        onClick={handleReset}
        data-testid="reset-settings-btn"
        className="w-full min-h-[48px] rounded-2xl bg-white/10 hover:bg-white/15 text-white text-sm font-bold inline-flex items-center justify-center gap-2"
      >
        <RotateCcw className="w-4 h-4" />
        <span>Reset Settings to Default</span>
      </button>

      {/* What's New Modal */}
      {whatsNewOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#141414] border border-white/15 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">
                What&apos;s New in StreamWilly {APP_VERSION}
              </h3>
              <button
                type="button"
                onClick={() => setWhatsNewOpen(false)}
                className="min-h-[36px] min-w-[36px] rounded-full hover:bg-white/10 flex items-center justify-center text-neutral-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ul className="space-y-2 text-xs text-neutral-300 list-disc pl-4">
              <li>In-App Offline Downloads &amp; My Downloads offline player</li>
              <li>Per-Season Select All episode batch downloader for Series</li>
              <li>Free Accounts with Email OTP verification, My List &amp; Episode Alerts</li>
              <li>Live Playback Skip Jumps &amp; Default Speed settings</li>
              <li>Help Center search, Share Sheet &amp; Issue Reporting</li>
            </ul>
          </div>
        </div>
      )}

      {/* Hide Earlier Videos Coming Soon Modal */}
      {hideSoonOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#141414] border border-white/15 p-5 space-y-4">
            <h3 className="font-display text-lg font-bold text-white">
              Hide Earlier Videos
            </h3>
            <p className="text-xs text-neutral-300">Coming soon.</p>
            <button
              type="button"
              onClick={() => setHideSoonOpen(false)}
              className="w-full min-h-[44px] rounded-xl bg-[#E50914] text-white text-xs font-bold"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {/* Delete Account Confirmation Modal */}
      {deleteModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="delete-account-modal"
          className="fixed inset-0 z-[95] bg-black/85 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#141414] border border-[#E50914]/40 p-5 space-y-4">
            <h3 className="font-display text-lg font-extrabold text-white">
              Delete Account?
            </h3>
            <p className="text-xs text-neutral-300 leading-relaxed">
              This will permanently delete your account, My List, Continue Watching, and
              Download History. Cannot be undone.
            </p>
            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-neutral-300">
                Type DELETE to confirm
              </span>
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="DELETE"
                data-testid="delete-account-confirm-input"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
              />
            </label>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setDeleteModalOpen(false);
                  setDeleteConfirmText('');
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-white/10 text-white text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteConfirmText !== 'DELETE' || deleting}
                onClick={() => void handleConfirmDeleteAccount()}
                data-testid="delete-forever-btn"
                className="flex-1 min-h-[44px] rounded-xl bg-[#E50914] disabled:opacity-40 text-white text-xs font-bold"
              >
                {deleting ? 'Deleting...' : 'Delete Forever'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
