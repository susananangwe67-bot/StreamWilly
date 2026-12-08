import React, { useState } from 'react';
import {
  Check,
  Copy,
  Flag,
  MessageCircle,
  Send,
  Share2,
  X,
} from 'lucide-react';
import type { ReportReason } from '../types/streamwilly';

export interface ShareTarget {
  id: string;
  title: string;
}

interface ShareSheetModalProps {
  target: ShareTarget | null;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const ShareSheetModal: React.FC<ShareSheetModalProps> = ({
  target,
  onClose,
  onToast,
}) => {
  const [copied, setCopied] = useState(false);

  if (!target) return null;

  const shareUrl = `${window.location.origin}/watch/${encodeURIComponent(target.id)}`;
  const shareText = `Check this on StreamWilly: ${target.title}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      onToast('Link copied!');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onToast(shareUrl);
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: target.title,
          text: shareText,
          url: shareUrl,
        });
        onClose();
      } catch {
        // user cancelled
      }
    }
  };

  const channels = [
    {
      label: 'WhatsApp',
      href: `https://wa.me/?text=${encodeURIComponent(`${shareText} ${shareUrl}`)}`,
      accent: 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300',
    },
    {
      label: 'Telegram',
      href: `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`,
      accent: 'bg-sky-600/20 border-sky-500/40 text-sky-300',
    },
    {
      label: 'X',
      href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`,
      accent: 'bg-white/10 border-white/20 text-white',
    },
    {
      label: 'Facebook',
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`,
      accent: 'bg-blue-600/20 border-blue-500/40 text-blue-300',
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share title"
      data-testid="share-sheet-modal"
      className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#141414] border border-white/15 p-5 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Share2 className="w-5 h-5 text-[#E50914] shrink-0" />
            <h2 className="font-display text-lg font-bold text-white truncate">
              Share {target.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share sheet"
            className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 flex items-center justify-center text-neutral-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {channels.map((c) => (
            <a
              key={c.label}
              href={c.href}
              target="_blank"
              rel="noopener noreferrer"
              className={`min-h-[46px] px-3.5 rounded-xl border text-sm font-bold flex items-center justify-center gap-2 transition-opacity hover:opacity-90 ${c.accent}`}
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>{c.label}</span>
            </a>
          ))}
        </div>

        <button
          type="button"
          onClick={handleCopy}
          data-testid="share-copy-link-btn"
          className="w-full min-h-[46px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-sm font-bold inline-flex items-center justify-center gap-2"
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          <span>{copied ? 'Link copied!' : 'Copy Link'}</span>
        </button>

        {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
          <button
            type="button"
            onClick={handleNativeShare}
            className="w-full min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold"
          >
            More Apps...
          </button>
        )}
      </div>
    </div>
  );
};

export interface ReportTarget {
  contentId: string;
  contentType: 'movie' | 'series';
  title: string;
}

const REPORT_REASONS: ReportReason[] = [
  'Video not playing',
  'Wrong movie',
  'Bad quality',
  'Audio problem',
  'Other',
];

interface ReportModalProps {
  target: ReportTarget | null;
  authToken?: string | null;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const ReportModal: React.FC<ReportModalProps> = ({
  target,
  authToken,
  onClose,
  onToast,
}) => {
  const [reason, setReason] = useState<ReportReason>('Video not playing');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  if (!target) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const resp = await fetch('/api/reports', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          contentId: target.contentId,
          contentType: target.contentType,
          title: target.title,
          reason,
          message: message.trim() || undefined,
        }),
      });
      if (!resp.ok) {
        const data = await resp.json().catch(() => ({}));
        onToast(data.error || 'Could not send report.');
        return;
      }
      onToast('Thanks! We will fix it soon.');
      setMessage('');
      onClose();
    } catch {
      onToast('Network error sending report.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Report video problem"
      data-testid="report-modal"
      className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl bg-[#141414] border border-white/15 p-5 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Flag className="w-5 h-5 text-[#E50914] shrink-0" />
            <h2 className="font-display text-lg font-bold text-white truncate">
              Report Issue
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report dialog"
            className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 flex items-center justify-center text-neutral-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-neutral-400 truncate">Title: {target.title}</p>

        <div className="space-y-2">
          {REPORT_REASONS.map((item) => (
            <label
              key={item}
              className={`min-h-[44px] px-3.5 rounded-xl border flex items-center gap-3 cursor-pointer transition-colors ${
                reason === item
                  ? 'bg-[#E50914]/15 border-[#E50914] text-white'
                  : 'bg-[#0A0A0A] border-white/10 text-neutral-300'
              }`}
            >
              <input
                type="radio"
                name="reportReason"
                checked={reason === item}
                onChange={() => setReason(item)}
                className="accent-[#E50914] w-4 h-4"
              />
              <span className="text-sm font-medium">{item}</span>
            </label>
          ))}
        </div>

        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Optional details (e.g. buffering at 12:30)..."
          rows={3}
          className="w-full rounded-xl bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#E50914]"
        />

        <button
          type="submit"
          disabled={busy}
          data-testid="report-submit-btn"
          className="w-full min-h-[46px] rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2"
        >
          <Send className="w-4 h-4" />
          <span>{busy ? 'Sending...' : 'Send Report'}</span>
        </button>
      </form>
    </div>
  );
};
