import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Film,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { syncRequestToFirestore } from '../firebase';
import type { AdminTrailer } from '../types/streamwilly';

interface FunZoneViewProps {
  trailers: AdminTrailer[];
  viewerId: string;
  viewerName: string;
  requestedTrailerIds: string[];
  onTrailerRequested: (trailerId: string, title: string) => void;
  onShowToast: (msg: string) => void;
}

export const FunZoneView: React.FC<FunZoneViewProps> = ({
  trailers,
  viewerId,
  viewerName,
  requestedTrailerIds,
  onTrailerRequested,
  onShowToast,
}) => {
  const feedRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [muted, setMuted] = useState(true);
  const [requestingId, setRequestingId] = useState<string | null>(null);

  const handleFeedScroll = () => {
    const container = feedRef.current;
    if (!container || container.clientHeight === 0) return;
    const idx = Math.round(container.scrollTop / container.clientHeight);
    if (idx >= 0 && idx < trailers.length && idx !== activeIndex) {
      setActiveIndex(idx);
    }
  };

  const scrollToIndex = (idx: number) => {
    const container = feedRef.current;
    if (!container) return;
    const bounded = Math.max(0, Math.min(trailers.length - 1, idx));
    container.scrollTo({
      top: bounded * container.clientHeight,
      behavior: 'smooth',
    });
    setActiveIndex(bounded);
  };

  const handleRequestMovieOrSeries = async (trailer: AdminTrailer) => {
    if (requestedTrailerIds.includes(trailer.id)) {
      onShowToast(`Already requested "${trailer.title}"`);
      return;
    }

    setRequestingId(trailer.id);
    try {
      const resp = await fetch('/api/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          viewerId,
          requesterName: viewerName || 'StreamWilly Viewer',
          trailerId: trailer.id,
          title: trailer.title,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        onShowToast(data.error || 'Could not submit request.');
        return;
      }

      onTrailerRequested(trailer.id, trailer.title);
      onShowToast(`Request sent to Admin: "${trailer.title}"`);

      if (data.request?.id) {
        void syncRequestToFirestore({
          requestId: data.request.id,
          requesterName: viewerName || 'StreamWilly Viewer',
          trailerId: trailer.id,
          title: trailer.title,
        }).catch(() => {});
      }
    } catch {
      onShowToast('Network error sending request.');
    } finally {
      setRequestingId(null);
    }
  };

  return (
    <div className="relative w-full h-[calc(100dvh-64px)] bg-[#0A0A0A] overflow-hidden">
      {/* Top Overlay Header (Admin Trailers Only — zero user upload controls) */}
      <header className="absolute top-0 inset-x-0 z-30 px-4 py-3 flex items-center justify-between gap-2 bg-gradient-to-b from-black/85 via-black/45 to-transparent pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto">
          <span className="font-display text-lg font-extrabold tracking-tight text-white">
            Fun<span className="text-[#E50914]">Zone</span>
          </span>
          <span className="px-2 py-0.5 rounded-md bg-[#E50914]/20 border border-[#E50914]/40 text-[#ff8086] text-[10px] font-bold uppercase tracking-wider">
            Official Trailers
          </span>
        </div>

        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          aria-label={muted ? 'Unmute trailer sound' : 'Mute trailer sound'}
          className="pointer-events-auto min-h-[38px] px-3 rounded-full bg-black/60 hover:bg-black/80 border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          <span>{muted ? 'Muted' : 'Sound On'}</span>
        </button>
      </header>

      {/* Vertical Snap Trailer Feed */}
      <div
        ref={feedRef}
        onScroll={handleFeedScroll}
        data-testid="funzone-trailers-feed"
        className="w-full h-full overflow-y-auto snap-y snap-mandatory no-scrollbar"
      >
        {trailers.map((trailer, index) => {
          const isRequested = requestedTrailerIds.includes(trailer.id);
          const isBusy = requestingId === trailer.id;
          const isActiveSlide = index === activeIndex;

          return (
            <section
              key={trailer.id}
              data-testid={`trailer-slide-${trailer.id}`}
              className="relative w-full h-[calc(100dvh-64px)] snap-start snap-always overflow-hidden bg-[#0A0A0A] flex items-center justify-center"
            >
              <div className="relative w-full max-w-lg h-full bg-black flex flex-col justify-between overflow-hidden">
                {/* Background poster blur */}
                <img
                  src={trailer.posterUrl}
                  alt={trailer.title}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover opacity-25 blur-sm pointer-events-none"
                />

                {/* Top spacer under header */}
                <div className="relative z-10 pt-14 px-4">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/70 border border-white/15 text-[11px] font-semibold text-neutral-200">
                    <Film className="w-3.5 h-3.5 text-[#E50914]" />
                    <span>
                      {trailer.category} · {trailer.year}
                    </span>
                  </div>
                </div>

                {/* Centered 16:9 YouTube Trailer Player */}
                <div className="relative z-20 w-full px-3">
                  <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-black border border-white/15 shadow-2xl">
                    {isActiveSlide ? (
                      <iframe
                        src={`https://www.youtube.com/embed/${encodeURIComponent(
                          trailer.youtubeId
                        )}?autoplay=0&mute=${muted ? 1 : 0}&controls=1&playsinline=1&rel=0&modestbranding=1`}
                        title={trailer.title}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        className="w-full h-full border-0"
                      />
                    ) : (
                      <img
                        src={trailer.posterUrl}
                        alt={trailer.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                </div>

                {/* Bottom Info + Mandatory "Request This Movie/Series" Button */}
                <div className="relative z-20 px-4 pb-5 pt-3 bg-gradient-to-t from-black via-black/90 to-transparent space-y-3">
                  <div className="space-y-1">
                    <h2 className="font-display text-lg sm:text-xl font-extrabold text-white leading-tight">
                      {trailer.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-neutral-300 line-clamp-2 leading-relaxed">
                      {trailer.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleRequestMovieOrSeries(trailer)}
                    data-testid={`request-trailer-btn-${trailer.id}`}
                    className={`w-full min-h-[46px] px-4 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors ${
                      isRequested
                        ? 'bg-emerald-600/20 border border-emerald-500/40 text-emerald-300'
                        : 'bg-[#E50914] hover:bg-[#c80812] text-white'
                    }`}
                  >
                    {isRequested ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Requested ✓</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>
                          {isBusy ? 'Sending Request...' : 'Request This Movie/Series'}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Desktop Quick Up/Down Navigation */}
              <div className="hidden sm:flex flex-col gap-2 ml-4">
                <button
                  type="button"
                  onClick={() => scrollToIndex(activeIndex - 1)}
                  disabled={activeIndex === 0}
                  aria-label="Previous trailer"
                  className="w-11 h-11 rounded-full bg-[#1C1C1E] hover:bg-[#2A2A2E] disabled:opacity-35 border border-white/10 flex items-center justify-center text-white"
                >
                  <ChevronUp className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToIndex(activeIndex + 1)}
                  disabled={activeIndex >= trailers.length - 1}
                  aria-label="Next trailer"
                  className="w-11 h-11 rounded-full bg-[#1C1C1E] hover:bg-[#2A2A2E] disabled:opacity-35 border border-white/10 flex items-center justify-center text-white"
                >
                  <ChevronDown className="w-5 h-5" />
                </button>
              </div>
            </section>
          );
        })}

        {trailers.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center space-y-2">
            <Film className="w-8 h-8 text-[#E50914]" />
            <p className="text-base font-bold text-white">No Trailers Yet</p>
            <p className="text-xs text-neutral-400">
              Admin trailers will appear here soon. Check back shortly!
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
