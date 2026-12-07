import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Edit3,
  LogOut,
  MessageSquarePlus,
  Phone,
  Send,
  Settings,
  Shield,
  User as UserIcon,
} from 'lucide-react';
import { syncFeedbackToFirestore } from '../firebase';
import type { FeedbackCategory, ViewerProfile } from '../types/streamwilly';

interface ProfileViewProps {
  viewerProfile: ViewerProfile | null;
  viewerId: string;
  viewerName: string;
  watchLaterCount: number;
  subscribedToChannel: boolean;
  onSignInProfile: (params: {
    displayName: string;
    phoneNumber?: string;
    authMode: 'guest' | 'phone';
  }) => Promise<void>;
  onUpdateViewerName: (name: string) => void;
  onSignOutProfile: () => void;
  onOpenSettings: () => void;
  onOpenWatchLater: () => void;
  onOpenAdmin: () => void;
  onShowToast: (msg: string) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  viewerProfile,
  viewerId,
  viewerName,
  watchLaterCount,
  subscribedToChannel,
  onSignInProfile,
  onUpdateViewerName,
  onSignOutProfile,
  onOpenSettings,
  onOpenWatchLater,
  onOpenAdmin,
  onShowToast,
}) => {
  const [loginTab, setLoginTab] = useState<'guest' | 'phone'>('guest');
  const [guestNameInput, setGuestNameInput] = useState('');
  const [phoneNameInput, setPhoneNameInput] = useState('');
  const [phoneNumberInput, setPhoneNumberInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [editingName, setEditingName] = useState(false);
  const [displayNameDraft, setDisplayNameDraft] = useState(
    viewerName === 'StreamWilly Viewer' ? '' : viewerName
  );

  // Feedback state
  const [feedbackCategory, setFeedbackCategory] =
    useState<FeedbackCategory>('suggestion');
  const [feedbackName, setFeedbackName] = useState(
    viewerProfile?.displayName || (viewerName === 'StreamWilly Viewer' ? '' : viewerName)
  );
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState(false);

  const handleGuestContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = guestNameInput.trim();
    if (!clean) {
      setAuthError('Please enter a display name (e.g. Rep willy 1).');
      return;
    }
    setAuthError(null);
    setAuthBusy(true);
    try {
      await onSignInProfile({ displayName: clean, authMode: 'guest' });
      setGuestNameInput('');
      setDisplayNameDraft(clean);
      setFeedbackName(clean);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Could not save your guest profile.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handlePhoneContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = phoneNameInput.trim();
    const cleanPhone = phoneNumberInput.trim();
    if (!clean) {
      setAuthError('Please enter your name.');
      return;
    }
    setAuthError(null);
    setAuthBusy(true);
    try {
      await onSignInProfile({
        displayName: clean,
        phoneNumber: cleanPhone || undefined,
        authMode: 'phone',
      });
      setPhoneNameInput('');
      setPhoneNumberInput('');
      setDisplayNameDraft(clean);
      setFeedbackName(clean);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Could not save your profile.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSaveEditedName = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = displayNameDraft.trim();
    if (!clean) {
      onShowToast('Enter a valid name');
      return;
    }
    onUpdateViewerName(clean);
    setFeedbackName(clean);
    setEditingName(false);
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackError(null);
    setFeedbackSuccess(false);
    const trimmed = feedbackMessage.trim();
    if (trimmed.length < 3) {
      setFeedbackError('Please write at least 3 characters.');
      return;
    }

    setSubmittingFeedback(true);
    try {
      const authorName =
        feedbackName.trim() || viewerProfile?.displayName || viewerName || 'StreamWilly Viewer';
      const resp = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          viewerId,
          authorName,
          category: feedbackCategory,
          message: trimmed,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setFeedbackError(data.error || 'Unable to send feedback.');
        return;
      }

      setFeedbackMessage('');
      setFeedbackSuccess(true);
      onShowToast('Feedback sent to Admin. Thank you!');

      if (data.feedback?.id) {
        void syncFeedbackToFirestore({
          feedbackId: data.feedback.id,
          authorName,
          category: feedbackCategory,
          message: trimmed,
        }).catch(() => {});
      }
    } catch {
      setFeedbackError('Network error sending feedback.');
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const avatarLetter = (viewerProfile?.displayName || viewerName || 'S')
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <div className="w-full max-w-2xl mx-auto px-4 pt-3 pb-24 space-y-5">
      {/* Header */}
      <header className="flex items-center justify-between gap-2 h-12">
        <div className="min-w-0">
          <h1 className="font-display text-xl font-bold text-white truncate">
            Profile
          </h1>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open Settings"
          className="min-h-[42px] min-w-[42px] rounded-full hover:bg-white/10 flex items-center justify-center text-white"
        >
          <Settings className="w-5 h-5" />
        </button>
      </header>

      {/* Easy Login OR Active Profile Card (Zero Google Auth, Zero Email, Zero Password) */}
      {viewerProfile ? (
        <section
          data-testid="logged-in-profile-card"
          className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-14 h-14 rounded-full bg-[#E50914] flex items-center justify-center font-display text-2xl font-extrabold text-white shrink-0 shadow-lg">
                {avatarLetter}
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">
                  {viewerProfile.displayName}
                </h2>
                <p className="text-xs text-neutral-400 truncate">
                  {viewerProfile.phoneNumber
                    ? `${viewerProfile.phoneNumber} · ${
                        subscribedToChannel ? 'Subscribed @StreamWilly' : 'StreamWilly Member'
                      }`
                    : subscribedToChannel
                    ? 'Guest · Subscribed to @StreamWilly'
                    : 'Guest Viewer · Ready to Like, Comment & Request'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setDisplayNameDraft(viewerProfile.displayName);
                  setEditingName((v) => !v);
                }}
                className="min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit Name</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingName(false);
                  onSignOutProfile();
                }}
                className="min-h-[38px] px-3 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-xs font-semibold text-red-300 inline-flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>

          {editingName && (
            <form
              onSubmit={handleSaveEditedName}
              className="flex items-center gap-2 pt-3 border-t border-white/10"
            >
              <input
                type="text"
                value={displayNameDraft}
                onChange={(e) => setDisplayNameDraft(e.target.value)}
                placeholder="Enter your Display Name"
                maxLength={40}
                aria-label="Edit Display Name"
                className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 focus:border-[#E50914] focus:outline-none text-xs sm:text-sm text-white"
              />
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-xs font-bold text-white shrink-0"
              >
                Save
              </button>
            </form>
          )}
        </section>
      ) : (
        <section
          data-testid="easy-login-card"
          className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-4"
        >
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-[#E50914]/15 border border-[#E50914]/40 flex items-center justify-center text-[#E50914] shrink-0">
              <UserIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-white">
                Quick Sign In
              </h2>
              <p className="text-xs text-neutral-400">
                No email or password needed — jump straight in to Like, Comment &amp; Request.
              </p>
            </div>
          </div>

          {/* Login Mode Selector */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#0A0A0A] border border-white/10">
            <button
              type="button"
              onClick={() => {
                setLoginTab('guest');
                setAuthError(null);
              }}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                loginTab === 'guest'
                  ? 'bg-[#E50914] text-white'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Continue as Guest
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginTab('phone');
                setAuthError(null);
              }}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 ${
                loginTab === 'phone'
                  ? 'bg-[#E50914] text-white'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Phone / Name</span>
            </button>
          </div>

          {loginTab === 'guest' ? (
            <form onSubmit={handleGuestContinue} className="space-y-2.5">
              <div>
                <label
                  htmlFor="guest-display-name"
                  className="block text-[11px] text-neutral-400 mb-1"
                >
                  Display Name
                </label>
                <input
                  id="guest-display-name"
                  type="text"
                  required
                  maxLength={40}
                  value={guestNameInput}
                  onChange={(e) => setGuestNameInput(e.target.value)}
                  placeholder="e.g. Rep willy 1"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 focus:border-[#E50914] focus:outline-none text-sm text-white"
                />
              </div>
              <button
                type="submit"
                disabled={authBusy}
                className="w-full min-h-[44px] rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-60 text-white text-sm font-bold transition-colors"
              >
                {authBusy ? 'Saving...' : 'Continue as Guest'}
              </button>
            </form>
          ) : (
            <form onSubmit={handlePhoneContinue} className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="phone-display-name"
                    className="block text-[11px] text-neutral-400 mb-1"
                  >
                    Your Name
                  </label>
                  <input
                    id="phone-display-name"
                    type="text"
                    required
                    maxLength={40}
                    value={phoneNameInput}
                    onChange={(e) => setPhoneNameInput(e.target.value)}
                    placeholder="e.g. Rep willy 1"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 focus:border-[#E50914] focus:outline-none text-sm text-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor="phone-number-input"
                    className="block text-[11px] text-neutral-400 mb-1"
                  >
                    Phone Number (optional)
                  </label>
                  <input
                    id="phone-number-input"
                    type="tel"
                    maxLength={24}
                    value={phoneNumberInput}
                    onChange={(e) => setPhoneNumberInput(e.target.value)}
                    placeholder="+254 700 000 000"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 focus:border-[#E50914] focus:outline-none text-sm text-white"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={authBusy}
                className="w-full min-h-[44px] rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-60 text-white text-sm font-bold transition-colors"
              >
                {authBusy ? 'Saving...' : 'Continue with Phone / Name'}
              </button>
            </form>
          )}

          {authError && (
            <p role="alert" className="text-xs text-red-400">
              {authError}
            </p>
          )}
        </section>
      )}

      {/* Library, Settings & Admin Panel Shortcuts (Admin Panel visible to ALL users, password-gated inside) */}
      <section className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={onOpenWatchLater}
          className="rounded-2xl bg-[#141414] hover:bg-[#1b1b1e] border border-white/10 p-3 text-left space-y-1"
        >
          <Clock className="w-4 h-4 text-[#E50914]" />
          <p className="text-xs font-bold text-white">Watch Later</p>
          <p className="text-[11px] text-neutral-400 tabular-nums">
            {watchLaterCount} queued
          </p>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="rounded-2xl bg-[#141414] hover:bg-[#1b1b1e] border border-white/10 p-3 text-left space-y-1"
        >
          <Settings className="w-4 h-4 text-[#E50914]" />
          <p className="text-xs font-bold text-white">Settings</p>
          <p className="text-[11px] text-neutral-400">Quality &amp; App</p>
        </button>

        <button
          type="button"
          onClick={onOpenAdmin}
          data-testid="open-admin-btn"
          className="rounded-2xl bg-[#141414] hover:bg-[#1b1b1e] border border-white/10 p-3 text-left space-y-1"
        >
          <Shield className="w-4 h-4 text-[#E50914]" />
          <p className="text-xs font-bold text-white">Admin Panel</p>
          <p className="text-[11px] text-neutral-400">Password Lock</p>
        </button>
      </section>

      {/* Send Feedback to Admin */}
      <section
        data-testid="feedback-section"
        className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3"
      >
        <div className="flex items-center gap-2">
          <MessageSquarePlus className="w-5 h-5 text-[#E50914]" />
          <div>
            <h2 className="font-display text-base font-bold text-white">
              Send Feedback
            </h2>
            <p className="text-xs text-neutral-400">
              Share suggestions or report an issue directly to the Admin team.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmitFeedback} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="feedback-category"
                className="block text-[11px] text-neutral-400 mb-1"
              >
                Topic
              </label>
              <select
                id="feedback-category"
                value={feedbackCategory}
                onChange={(e) =>
                  setFeedbackCategory(e.target.value as FeedbackCategory)
                }
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-xs sm:text-sm text-white"
              >
                <option value="suggestion">Suggestion</option>
                <option value="playback">Playback Issue</option>
                <option value="bug">Bug Report</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="feedback-name"
                className="block text-[11px] text-neutral-400 mb-1"
              >
                Your Name (optional)
              </label>
              <input
                id="feedback-name"
                type="text"
                value={feedbackName}
                onChange={(e) => setFeedbackName(e.target.value)}
                placeholder="e.g. Alex"
                maxLength={50}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-xs sm:text-sm text-white"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="feedback-message"
              className="block text-[11px] text-neutral-400 mb-1"
            >
              Message
            </label>
            <textarea
              id="feedback-message"
              rows={3}
              required
              minLength={3}
              maxLength={1000}
              value={feedbackMessage}
              onChange={(e) => setFeedbackMessage(e.target.value)}
              placeholder="Write your feedback or describe any issue..."
              className="w-full px-3 py-2.5 rounded-xl bg-[#0A0A0A] border border-white/15 focus:border-[#E50914] focus:outline-none text-xs sm:text-sm text-white resize-none"
            />
          </div>

          {feedbackError && (
            <p className="text-xs text-red-400" role="alert">
              {feedbackError}
            </p>
          )}

          {feedbackSuccess && (
            <div
              role="status"
              className="rounded-xl bg-emerald-500/15 border border-emerald-500/35 px-3 py-2 text-xs font-medium text-emerald-300 flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Feedback sent! Admin will review your message.</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submittingFeedback}
            className="w-full min-h-[44px] rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Send className="w-4 h-4" />
            <span>{submittingFeedback ? 'Sending...' : 'Send Feedback'}</span>
          </button>
        </form>
      </section>
    </div>
  );
};
