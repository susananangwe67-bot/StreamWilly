import React, { useState } from 'react';
import { ChevronRight, Download, Film, Heart, Sparkles, UserPlus } from 'lucide-react';
import { APP_VERSION, WELCOME_STORAGE_KEY } from '../utils/settings';

interface WelcomeOverlayProps {
  onClose: () => void;
  onSignup: () => void;
  onLogin: () => void;
}

export const WelcomeOverlay: React.FC<WelcomeOverlayProps> = ({
  onClose,
  onSignup,
  onLogin,
}) => {
  const [slide, setSlide] = useState(0);

  const markSeenAndRun = (cb: () => void) => {
    try {
      localStorage.setItem(WELCOME_STORAGE_KEY, 'true');
    } catch {
      // ignore storage errors
    }
    cb();
  };

  const slides = [
    {
      icon: Film,
      title: 'Welcome to StreamWilly',
      subtitle: 'Your Home For Movies & Series',
      body: 'StreamWilly is your free streaming home for full-length movies, multi-season series, and official upcoming trailers — fast, clean, and built for every screen.',
    },
    {
      icon: Download,
      title: 'Watch & Download',
      subtitle: 'Stream in HD or download offline',
      body: 'Download movies in one tap or pick episodes per Season to watch offline anytime inside My Downloads.',
      badges: ['HD Streaming', 'Offline Mode', 'Per-Season Pick'],
    },
    {
      icon: Sparkles,
      title: 'Create Free Account',
      subtitle: 'Sync your world everywhere',
      body: 'Unlock Continue Watching, My List, Personalized Recommendations, Download History, Episode Notifications, and synced Settings.',
    },
    {
      icon: Heart,
      title: 'About StreamWilly',
      subtitle: 'Built for movie lovers — by a movie lover',
      body: 'Just press Play and enjoy. Made for You.',
      version: `Version ${APP_VERSION}`,
    },
  ];

  const current = slides[slide];
  const Icon = current.icon;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to StreamWilly"
      data-testid="welcome-overlay"
      className="fixed inset-0 z-[90] bg-[#0A0A0A]/98 backdrop-blur-md flex flex-col justify-between p-5 sm:p-8"
    >
      {/* Top Bar */}
      <div className="max-w-xl w-full mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded bg-[#E50914] flex items-center justify-center font-display font-extrabold text-sm text-white">
            S
          </span>
          <span className="font-display font-extrabold text-base text-white">
            StreamWilly
          </span>
        </div>

        <button
          type="button"
          onClick={() => markSeenAndRun(onClose)}
          data-testid="welcome-skip-btn"
          className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white"
        >
          Skip
        </button>
      </div>

      {/* Center Slide */}
      <div className="max-w-lg w-full mx-auto rounded-2xl bg-[#141414] border border-white/10 p-6 sm:p-8 text-center space-y-5 shadow-2xl">
        <div className="w-16 h-16 rounded-2xl bg-[#E50914]/15 border border-[#E50914]/35 text-[#E50914] flex items-center justify-center mx-auto">
          <Icon className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            {current.title}
          </h1>
          <p className="text-sm font-bold text-[#E50914]">{current.subtitle}</p>
          <p className="text-sm text-neutral-300 leading-relaxed pt-1">{current.body}</p>
        </div>

        {current.badges && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {current.badges.map((b) => (
              <span
                key={b}
                className="px-3 py-1 rounded-lg bg-[#0A0A0A] border border-white/15 text-xs font-bold text-white"
              >
                {b}
              </span>
            ))}
          </div>
        )}

        {slide === 2 && (
          <div className="space-y-2.5 pt-2">
            <button
              type="button"
              onClick={() => markSeenAndRun(onSignup)}
              className="w-full min-h-[46px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white font-bold text-sm inline-flex items-center justify-center gap-2"
            >
              <UserPlus className="w-4 h-4" />
              <span>Create Free Account</span>
            </button>
            <p className="text-xs text-neutral-400">
              No account? You can still watch &amp; download free.
            </p>
          </div>
        )}

        {slide === 3 && (
          <div className="space-y-3 pt-1">
            <p className="text-xs font-mono-tabular text-neutral-400">{current.version}</p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => markSeenAndRun(onClose)}
                data-testid="welcome-get-started-btn"
                className="min-h-[46px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white font-bold text-sm"
              >
                Get Started
              </button>
              <button
                type="button"
                onClick={() => markSeenAndRun(onLogin)}
                className="min-h-[46px] rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-sm"
              >
                Login
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Dots + Next */}
      <div className="max-w-lg w-full mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          {slides.map((_, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Slide ${idx + 1}`}
              onClick={() => setSlide(idx)}
              className={`h-2.5 rounded-full transition-all ${
                idx === slide ? 'w-7 bg-[#E50914]' : 'w-2.5 bg-white/25'
              }`}
            />
          ))}
        </div>

        {slide < slides.length - 1 ? (
          <button
            type="button"
            onClick={() => setSlide((s) => Math.min(slides.length - 1, s + 1))}
            data-testid="welcome-next-btn"
            className="min-h-[44px] px-5 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white font-bold text-sm inline-flex items-center gap-1.5"
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => markSeenAndRun(onClose)}
            className="min-h-[44px] px-5 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white font-bold text-sm"
          >
            Start Watching
          </button>
        )}
      </div>
    </div>
  );
};
