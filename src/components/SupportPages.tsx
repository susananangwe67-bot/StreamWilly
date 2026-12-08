import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  Heart,
  HelpCircle,
  Mail,
  MessageCircle,
  Search,
  Send,
} from 'lucide-react';
import type {
  DownloadHistoryItem,
  MovieItem,
  MyListItem,
  SeriesItem,
  UserAccountPublic,
} from '../types/streamwilly';
import {
  HELP_ARTICLES,
  HELP_CATEGORIES,
  filterHelpArticles,
  type HelpCategory,
} from '../utils/helpArticles';
import { PosterCard } from './PosterCard';

// ============================================================================
// /help — HELP CENTER
// ============================================================================

interface HelpCenterViewProps {
  onBack: () => void;
  onContactSupport: () => void;
}

export const HelpCenterView: React.FC<HelpCenterViewProps> = ({
  onBack,
  onContactSupport,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<HelpCategory>('All');
  const [openId, setOpenId] = useState<string | null>(HELP_ARTICLES[0]?.id || null);

  const filtered = useMemo(
    () => filterHelpArticles(HELP_ARTICLES, category, query),
    [category, query]
  );

  return (
    <div
      data-testid="help-center-page"
      className="w-full max-w-3xl mx-auto px-4 pt-3 pb-24 space-y-5"
    >
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-3 -ml-2 rounded-xl hover:bg-white/10 text-white text-xs font-bold inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </button>
        <div className="flex items-center gap-1.5 text-[#E50914]">
          <HelpCircle className="w-4 h-4" />
          <span className="text-xs font-extrabold uppercase tracking-wider">
            Help Center
          </span>
        </div>
      </header>

      <div className="space-y-3">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
          How can we help?
        </h1>
        <div className="relative">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search help... e.g. download, password, subtitles"
            data-testid="help-search-input"
            className="w-full min-h-[48px] pl-10 pr-4 rounded-2xl bg-[#141414] border border-white/15 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#E50914]"
          />
        </div>
      </div>

      {/* Category Filter Row */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {HELP_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 border transition-colors ${
              category === cat
                ? 'bg-[#E50914] border-[#E50914] text-white'
                : 'bg-[#141414] border-white/10 text-neutral-300 hover:text-white'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Articles Accordion */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-[#141414] border border-white/10 p-8 text-center space-y-2">
          <p className="text-sm font-bold text-white">
            No results for &lsquo;{query.trim()}&rsquo;
          </p>
          <p className="text-xs text-neutral-400">
            Try searching another keyword or contact our support team below.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((article) => {
            const open = openId === article.id;
            return (
              <div
                key={article.id}
                className="rounded-2xl bg-[#141414] border border-white/10 overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenId(open ? null : article.id)}
                  className="w-full min-h-[54px] p-4 flex items-center justify-between gap-3 text-left"
                >
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#E50914] block mb-0.5">
                      {article.category}
                    </span>
                    <span className="text-sm font-bold text-white">
                      {article.question}
                    </span>
                  </div>
                  {open ? (
                    <ChevronUp className="w-4 h-4 text-neutral-400 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-neutral-400 shrink-0" />
                  )}
                </button>
                {open && (
                  <div className="px-4 pb-4 text-xs sm:text-sm text-neutral-300 leading-relaxed border-t border-white/5 pt-3">
                    {article.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Footer Actions */}
      <div className="grid sm:grid-cols-2 gap-3 pt-2">
        <button
          type="button"
          onClick={onContactSupport}
          className="min-h-[48px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-sm font-bold"
        >
          Contact Support
        </button>
        <button
          type="button"
          onClick={onBack}
          className="min-h-[48px] rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-bold"
        >
          Back to Home
        </button>
      </div>
    </div>
  );
};

// ============================================================================
// /contact — CONTACT US
// ============================================================================

interface ContactPageViewProps {
  user: UserAccountPublic | null;
  onBack: () => void;
  onToast: (msg: string) => void;
}

export const ContactPageView: React.FC<ContactPageViewProps> = ({
  user,
  onBack,
  onToast,
}) => {
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  const supportEmail = 'support@streamwilly.com';

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(supportEmail);
      setCopied(true);
      onToast('Email copied!');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onToast(supportEmail);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const resp = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          message: message.trim(),
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        onToast(data.error || 'Could not send message.');
        return;
      }
      setMessage('');
      onToast('Message sent! We will reply in 24h.');
    } catch {
      onToast('Network error sending message.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-testid="contact-page"
      className="w-full max-w-2xl mx-auto px-4 pt-3 pb-24 space-y-5"
    >
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-3 -ml-2 rounded-xl hover:bg-white/10 text-white text-xs font-bold inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
        <h1 className="font-display text-xl font-extrabold text-white">Contact Us</h1>
        <div className="w-12" />
      </header>

      <div className="grid sm:grid-cols-2 gap-3">
        <div className="rounded-2xl bg-[#141414] border border-white/10 p-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Mail className="w-5 h-5 text-[#E50914] shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] text-neutral-400">Support Email</p>
              <p className="text-xs font-bold text-white truncate">{supportEmail}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyEmail}
            className="min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center gap-1 shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        <a
          href="https://wa.me/254700000000?text=Hello%20StreamWilly%20Support"
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-2xl bg-emerald-600/15 border border-emerald-500/35 p-4 flex items-center justify-center gap-2 text-emerald-300 font-bold text-sm hover:bg-emerald-600/25 transition-colors"
        >
          <MessageCircle className="w-5 h-5" />
          <span>WhatsApp Support</span>
        </a>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl bg-[#141414] border border-white/10 p-5 space-y-4"
      >
        <h2 className="font-display text-lg font-bold text-white">Send a Message</h2>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-neutral-300">Name</span>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-neutral-300">Email</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-neutral-300">Message</span>
          <textarea
            required
            minLength={5}
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Tell us how we can help..."
            className="w-full rounded-xl bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm text-white"
          />
        </label>

        <button
          type="submit"
          disabled={busy}
          data-testid="contact-submit-btn"
          className="w-full min-h-[48px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-sm font-bold inline-flex items-center justify-center gap-2"
        >
          <Send className="w-4 h-4" />
          <span>{busy ? 'Sending...' : 'Send'}</span>
        </button>
      </form>
    </div>
  );
};

// ============================================================================
// /terms & /privacy
// ============================================================================

export const LegalPageView: React.FC<{
  mode: 'terms' | 'privacy';
  onBack: () => void;
}> = ({ mode, onBack }) => (
  <div className="w-full max-w-3xl mx-auto px-4 pt-3 pb-24 space-y-5">
    <header className="flex items-center justify-between">
      <button
        type="button"
        onClick={onBack}
        className="min-h-[44px] px-3 -ml-2 rounded-xl hover:bg-white/10 text-white text-xs font-bold inline-flex items-center gap-1.5"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back</span>
      </button>
      <h1 className="font-display text-xl font-extrabold text-white">
        {mode === 'terms' ? 'Terms of Use' : 'Privacy Policy'}
      </h1>
      <div className="w-12" />
    </header>

    <div className="rounded-2xl bg-[#141414] border border-white/10 p-6 space-y-4 text-sm text-neutral-300 leading-relaxed">
      {mode === 'terms' ? (
        <>
          <h2 className="font-display text-base font-bold text-white">
            1. Streaming &amp; Offline Downloads
          </h2>
          <p>
            StreamWilly provides free streaming of approved movies, series, and official
            upcoming trailers. Offline downloads saved via In-App Storage are strictly for
            your personal, offline viewing inside the app.
          </p>
          <h2 className="font-display text-base font-bold text-white">
            2. Community Conduct
          </h2>
          <p>
            Comments, reviews, and movie requests must remain respectful and free of spam,
            hate speech, or abusive content.
          </p>
          <h2 className="font-display text-base font-bold text-white">
            3. Free Account &amp; Termination
          </h2>
          <p>
            Accounts are completely free. You may delete your account and all associated
            data at any time inside Settings &gt; Account.
          </p>
        </>
      ) : (
        <>
          <h2 className="font-display text-base font-bold text-white">
            1. What We Store
          </h2>
          <p>
            You can watch and download without creating an account. When you sign up, we
            store your name, email address, hashed password, My List, Continue Watching
            progress, Download History, Series Follows, and Settings preferences.
          </p>
          <h2 className="font-display text-base font-bold text-white">
            2. Offline Video Storage
          </h2>
          <p>
            Videos downloaded in-app are saved directly inside your browser&apos;s private
            IndexedDB storage on your device so you can play them offline without internet.
          </p>
          <h2 className="font-display text-base font-bold text-white">
            3. Full Account Deletion
          </h2>
          <p>
            Using Settings &gt; Account &gt; Delete My Account permanently erases your
            profile, My List, Continue Watching history, follows, notifications, and
            download history.
          </p>
        </>
      )}
    </div>
  </div>
);

// ============================================================================
// /my-list — SAVED MOVIES & SERIES
// ============================================================================

interface MyListPageViewProps {
  user: UserAccountPublic | null;
  myList: MyListItem[];
  movies: MovieItem[];
  series: SeriesItem[];
  onOpenMovie: (m: MovieItem) => void;
  onOpenSeries: (s: SeriesItem) => void;
  onToggleMyList: (contentId: string, contentType: 'movie' | 'series') => void;
  onLogin: () => void;
  onSignup: () => void;
  onBack: () => void;
}

export const MyListPageView: React.FC<MyListPageViewProps> = ({
  user,
  myList,
  movies,
  series,
  onOpenMovie,
  onOpenSeries,
  onToggleMyList,
  onLogin,
  onSignup,
  onBack,
}) => (
  <div className="w-full max-w-5xl mx-auto px-4 pt-3 pb-24 space-y-5">
    <header className="flex items-center justify-between">
      <button
        type="button"
        onClick={onBack}
        className="min-h-[44px] px-3 -ml-2 rounded-xl hover:bg-white/10 text-white text-xs font-bold inline-flex items-center gap-1.5"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back</span>
      </button>
      <div className="flex items-center gap-2">
        <Bookmark className="w-4 h-4 text-[#E50914]" />
        <h1 className="font-display text-xl font-extrabold text-white">My List</h1>
      </div>
      <div className="w-12" />
    </header>

    {!user ? (
      <div className="rounded-2xl bg-[#141414] border border-white/10 p-8 text-center space-y-4">
        <Heart className="w-9 h-9 text-[#E50914] mx-auto" />
        <h2 className="font-display text-lg font-bold text-white">
          Sign in to save your favorites
        </h2>
        <p className="text-xs text-neutral-400 max-w-sm mx-auto">
          Create a free StreamWilly account to keep your personal My List across all your
          devices.
        </p>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={onLogin}
            className="min-h-[44px] px-5 rounded-xl bg-white/10 text-white text-xs font-bold"
          >
            Login
          </button>
          <button
            type="button"
            onClick={onSignup}
            className="min-h-[44px] px-5 rounded-xl bg-[#E50914] text-white text-xs font-bold"
          >
            Create Free Account
          </button>
        </div>
      </div>
    ) : myList.length === 0 ? (
      <div className="rounded-2xl bg-[#141414] border border-white/10 p-8 text-center space-y-2">
        <Heart className="w-8 h-8 text-neutral-500 mx-auto" />
        <p className="text-sm font-bold text-white">Your My List is empty</p>
        <p className="text-xs text-neutral-400">
          Tap the Heart button on any movie or series to save it here.
        </p>
      </div>
    ) : (
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
        {myList.map((entry) => {
          if (entry.contentType === 'movie') {
            const m = movies.find((item) => item.id === entry.contentId);
            if (!m) return null;
            return (
              <PosterCard
                key={entry.id}
                title={m.title}
                posterUrl={m.posterUrl}
                year={m.year}
                durationOrSeasons={m.durationLabel}
                rating={m.rating}
                genre={m.genres[0] || m.category}
                onClick={() => onOpenMovie(m)}
                className="!w-full"
              />
            );
          }
          const s = series.find((item) => item.id === entry.contentId);
          if (!s) return null;
          return (
            <PosterCard
              key={entry.id}
              title={s.title}
              posterUrl={s.posterUrl}
              year={s.year}
              durationOrSeasons={`${s.seasons.length} Season${s.seasons.length > 1 ? 's' : ''}`}
              rating={s.rating}
              genre={s.genres[0] || s.category}
              onClick={() => onOpenSeries(s)}
              className="!w-full"
            />
          );
        })}
      </div>
    )}
  </div>
);

// ============================================================================
// /downloads-history — ACCOUNT DOWNLOAD HISTORY
// ============================================================================

interface DownloadHistoryPageViewProps {
  user: UserAccountPublic | null;
  history: DownloadHistoryItem[];
  onBack: () => void;
  onOpenMyDownloads: () => void;
  onLogin: () => void;
}

export const DownloadHistoryPageView: React.FC<DownloadHistoryPageViewProps> = ({
  user,
  history,
  onBack,
  onOpenMyDownloads,
  onLogin,
}) => (
  <div className="w-full max-w-3xl mx-auto px-4 pt-3 pb-24 space-y-5">
    <header className="flex items-center justify-between">
      <button
        type="button"
        onClick={onBack}
        className="min-h-[44px] px-3 -ml-2 rounded-xl hover:bg-white/10 text-white text-xs font-bold inline-flex items-center gap-1.5"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back</span>
      </button>
      <h1 className="font-display text-xl font-extrabold text-white">
        Download History
      </h1>
      <button
        type="button"
        onClick={onOpenMyDownloads}
        className="min-h-[40px] px-3 rounded-xl bg-[#E50914] text-white text-xs font-bold"
      >
        My Downloads
      </button>
    </header>

    {!user ? (
      <div className="rounded-2xl bg-[#141414] border border-white/10 p-8 text-center space-y-3">
        <Clock className="w-8 h-8 text-neutral-500 mx-auto" />
        <p className="text-sm font-bold text-white">
          Sign in to sync your Download History
        </p>
        <button
          type="button"
          onClick={onLogin}
          className="min-h-[44px] px-5 rounded-xl bg-[#E50914] text-white text-xs font-bold"
        >
          Login
        </button>
      </div>
    ) : history.length === 0 ? (
      <div className="rounded-2xl bg-[#141414] border border-white/10 p-8 text-center space-y-2">
        <Download className="w-8 h-8 text-neutral-500 mx-auto" />
        <p className="text-sm font-bold text-white">No download history yet</p>
        <p className="text-xs text-neutral-400">
          Movies and episodes you download while signed in appear here forever.
        </p>
      </div>
    ) : (
      <div className="space-y-2.5">
        {history.map((item) => (
          <div
            key={item.id}
            className="rounded-2xl bg-[#141414] border border-white/10 p-3.5 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              {item.posterUrl && (
                <img
                  src={item.posterUrl}
                  alt={item.title}
                  className="w-16 h-11 rounded-lg object-cover bg-black shrink-0"
                />
              )}
              <div className="min-w-0">
                <p className="text-sm font-bold text-white truncate">{item.title}</p>
                <p className="text-xs text-neutral-400">
                  {new Date(item.downloadedAt).toLocaleString()}
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-white/10 text-[11px] font-bold text-neutral-300 uppercase shrink-0">
              {item.contentType}
            </span>
          </div>
        ))}
      </div>
    )}
  </div>
);
