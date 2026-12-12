import React from 'react';
import { ArrowLeft, Clapperboard, Search, User } from 'lucide-react';
import type { UserAccountPublic } from '../types/streamwilly';
import { PWAInstallHeaderButton } from './PWAInstallControls';

interface BongoMoviesViewProps {
  user: UserAccountPublic | null;
  onBackHome: () => void;
  onOpenSearch: () => void;
  onOpenProfile: () => void;
}

export const BongoMoviesView: React.FC<BongoMoviesViewProps> = ({
  user,
  onBackHome,
  onOpenSearch,
  onOpenProfile,
}) => {
  return (
    <div
      data-testid="bongo-movies-page"
      className="w-full px-3 sm:px-5 pt-3 pb-24 space-y-5"
    >
      {/* Top Bar */}
      <header className="relative flex items-center justify-between gap-2 h-12">
        <div className="flex items-center gap-2 shrink-0 select-none text-left">
          <span
            aria-hidden="true"
            className="w-8 h-8 rounded-lg bg-[#E50914] flex items-center justify-center font-display font-extrabold text-base text-white"
          >
            S
          </span>
          <span className="font-display text-xl font-extrabold tracking-tight text-white whitespace-nowrap">
            Stream<span className="text-[#E50914]">WILLY</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <PWAInstallHeaderButton />

          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Open search"
            className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 flex items-center justify-center text-white transition-colors"
          >
            <Search className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Open profile"
            className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-bold text-white inline-flex items-center gap-1.5 max-w-[110px]"
          >
            <User className="w-4 h-4 text-[#E50914] shrink-0" />
            <span className="truncate">{user?.name || 'Profile'}</span>
          </button>
        </div>
      </header>

      {/* Row 1 - Special Collections */}
      <nav
        aria-label="Special Collections"
        data-testid="bongo-special-collections"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"
      >
        <button
          type="button"
          onClick={onBackHome}
          aria-label="Back to Home"
          className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-[#141414] border border-white/15 hover:bg-white/10 text-neutral-300 hover:text-white inline-flex items-center justify-center transition-colors shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          aria-current="page"
          data-testid="special-collection-bongo-btn"
          className="min-h-[44px] py-2.5 px-4 rounded-xl bg-[#E50914] border border-[#E50914] text-white text-[15px] font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors"
        >
          <Clapperboard className="w-4 h-4" />
          <span>Bongo Movies</span>
        </button>
      </nav>

      {/* Clean Coming Soon Card */}
      <section className="rounded-3xl bg-[#141414] border border-white/10 p-8 sm:p-14 text-center space-y-5 my-4">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-[#E50914]/15 border border-[#E50914]/35 flex items-center justify-center text-[#E50914]">
          <Clapperboard className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#E50914]">
            Bongo Movies
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Coming Soon
          </h1>
          <p className="text-[15px] text-neutral-300 leading-relaxed">
            Tanzanian &amp; East African Bongo cinema collection is arriving soon on StreamWilly.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={onBackHome}
            data-testid="bongo-back-home-btn"
            className="min-h-[48px] py-3.5 px-5 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-[16px] font-bold inline-flex items-center justify-center transition-colors"
          >
            Back to Home
          </button>
        </div>
      </section>
    </div>
  );
};
