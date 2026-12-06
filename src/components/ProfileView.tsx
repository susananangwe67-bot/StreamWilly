import React, { useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  CheckCircle2,
  Clock,
  LogIn,
  LogOut,
  MessageSquarePlus,
  Send,
  Settings,
  Shield,
  User as UserIcon,
} from 'lucide-react';
import {
  signInWithGooglePopup,
  signOutFirebase,
  syncFeedbackToFirestore,
} from '../firebase';
import type { FeedbackCategory } from '../types/streamwilly';

interface ProfileViewProps {
  firebaseUser: FirebaseUser | null;
  viewerId: string;
  watchLaterCount: number;
  subscribedToChannel: boolean;
  onOpenSettings: () => void;
  onOpenWatchLater: () => void;
  onOpenAdmin: () => void;
  onShowToast: (msg: string) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  firebaseUser,
  viewerId,
  watchLaterCount,
  subscribedToChannel,
  onOpenSettings,
  onOpenWatchLater,
  onOpenAdmin,
  onShowToast,
}) => {
  const [authBusy, setAuthBusy] = useState(false);

  // Feedback state
  const [feedbackCategory, setFeedbackCategory] =
    useState<FeedbackCategory>('suggestion');
  const [feedbackName, setFeedbackName] = useState(
    firebaseUser?.displayName || ''
  );
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState(false);

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    try {
      const user = await signInWithGooglePopup();
      onShowToast(`Signed in as ${user.displayName || user.email}`);
    } catch {
      onShowToast('Sign-in was cancelled or unavailable.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOutFirebase();
      onShowToast('Signed out');
    } finally {
      setAuthBusy(false);
    }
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
        feedbackName.trim() || firebaseUser?.displayName || 'StreamWilly Viewer';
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

      {/* Account Card */}
      <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            {firebaseUser?.photoURL ? (
              <img
                src={firebaseUser.photoURL}
                alt={firebaseUser.displayName || 'User'}
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-full object-cover border-2 border-[#E50914] shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-full bg-gradient-to-br from-neutral-700 to-neutral-900 border border-white/20 flex items-center justify-center text-white shrink-0">
                <UserIcon className="w-6 h-6" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">
                {firebaseUser?.displayName || 'StreamWilly Viewer'}
              </h2>
              <p className="text-xs text-neutral-400 truncate">
                {firebaseUser?.email ||
                  (subscribedToChannel
                    ? 'Subscribed to @StreamWilly · Free'
                    : 'Sign in with Google to sync likes & comments')}
              </p>
            </div>
          </div>

          {firebaseUser ? (
            <button
              type="button"
              disabled={authBusy}
              onClick={handleGoogleSignOut}
              className="min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={authBusy}
              onClick={handleGoogleSignIn}
              className="min-h-[40px] px-3.5 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{authBusy ? 'Signing In...' : 'Google Sign In'}</span>
            </button>
          )}
        </div>
      </section>

      {/* Library & Settings Shortcuts (NO Downloads, NO Chats/Inbox) */}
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
          className="rounded-2xl bg-[#141414] hover:bg-[#1b1b1e] border border-white/10 p-3 text-left space-y-1"
        >
          <Shield className="w-4 h-4 text-[#E50914]" />
          <p className="text-xs font-bold text-white">Admin</p>
          <p className="text-[11px] text-neutral-400">Protected</p>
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
