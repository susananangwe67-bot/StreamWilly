import React, { useRef, useState } from 'react';
import {
  Camera,
  ChevronRight,
  Clapperboard,
  Crown,
  Film,
  MicOff,
  MonitorUp,
  Music,
  RefreshCw,
  Square,
  VideoOff,
  Volume2,
  X,
} from 'lucide-react';
import type { MovieItem } from '../types/streamwilly';
import {
  CAMERA_EFFECTS_CATALOG,
  FUNNY_SOUNDS_CATALOG,
  LIVE_MUSIC_TRACKS,
  type CameraEffectKey,
  type FunnySoundItem,
  type LiveMusicTrack,
} from '../utils/liveAudio';

interface LiveSettingsSheetProps {
  open: boolean;
  initialSection?: 'main' | 'music' | 'movies';
  hostAvatarUrl: string;
  activeMusic: LiveMusicTrack | null;
  musicVolume: number;
  cameraEffect: CameraEffectKey;
  cameraOff: boolean;
  micOff: boolean;
  facingMode: 'user' | 'environment';
  resolution: 480 | 720;
  movies: MovieItem[];
  activeMovie: MovieItem | null;
  hasScreenShare: boolean;
  onClose: () => void;
  onSelectMusic: (track: LiveMusicTrack) => void;
  onStopMusic: () => void;
  onMusicVolumeChange: (vol: number) => void;
  onPlayFunnySound: (sound: FunnySoundItem) => void;
  onSelectEffect: (effect: CameraEffectKey) => void;
  onToggleCameraOff: () => void;
  onToggleMicOff: () => void;
  onFlipCamera: () => void;
  onSelectResolution: (res: 480 | 720) => void;
  onSelectMovie: (movie: MovieItem) => void;
  onStopMovie: () => void;
  onShareScreen: () => void;
  onPickLocalVideo: (file: File) => void;
  onStopScreenShare: () => void;
}

export const LiveSettingsSheet: React.FC<LiveSettingsSheetProps> = ({
  open,
  initialSection = 'main',
  hostAvatarUrl,
  activeMusic,
  musicVolume,
  cameraEffect,
  cameraOff,
  micOff,
  facingMode,
  resolution,
  movies,
  activeMovie,
  hasScreenShare,
  onClose,
  onSelectMusic,
  onStopMusic,
  onMusicVolumeChange,
  onPlayFunnySound,
  onSelectEffect,
  onToggleCameraOff,
  onToggleMicOff,
  onFlipCamera,
  onSelectResolution,
  onSelectMovie,
  onStopMovie,
  onShareScreen,
  onPickLocalVideo,
  onStopScreenShare,
}) => {
  const [section, setSection] = useState<'main' | 'music' | 'movies'>(
    initialSection
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (open) {
      setSection(initialSection);
    }
  }, [open, initialSection]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Live Settings"
      data-testid="live-settings-sheet"
      onClick={onClose}
      className="absolute inset-0 z-50 bg-black/45 flex items-end justify-center"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-h-[82dvh] bg-white text-neutral-900 rounded-t-[28px] shadow-2xl flex flex-col overflow-hidden animate-sheet-up"
      >
        {/* Drag Handle */}
        <div className="pt-2.5 pb-1 flex justify-center shrink-0">
          <span className="w-10 h-1 rounded-full bg-neutral-300" />
        </div>

        {/* Sheet Header */}
        <div className="px-5 py-2 flex items-center justify-between border-b border-neutral-100 shrink-0">
          <div className="flex items-center gap-2">
            {section !== 'main' && (
              <button
                type="button"
                onClick={() => setSection('main')}
                className="text-xs font-bold text-[#FF0000] px-2 py-1 rounded-lg hover:bg-red-50"
              >
                ← Back
              </button>
            )}
            <h2 className="font-display text-lg font-extrabold text-neutral-900">
              {section === 'music'
                ? 'Music for Live'
                : section === 'movies'
                ? 'Play StreamWilly Movie'
                : 'Settings'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            data-testid="live-settings-close-btn"
            className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center text-neutral-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Sheet Body */}
        <div className="overflow-y-auto px-4 py-2.5 space-y-3">
          {section === 'music' && (
            <div className="space-y-3" data-testid="settings-music-panel">
              {activeMusic && (
                <div className="rounded-2xl bg-neutral-950 text-white p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-8 h-8 rounded-full bg-[#FF0000] flex items-center justify-center shrink-0">
                        <Music className="w-4 h-4 text-white" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold truncate">
                          Playing: {activeMusic.name}
                        </p>
                        <p className="text-[11px] text-neutral-400 truncate">
                          {activeMusic.genre}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onStopMusic}
                      data-testid="stop-live-music-btn"
                      className="min-h-[34px] px-3 rounded-full bg-[#FF0000] text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                    >
                      <Square className="w-3 h-3 fill-white" />
                      <span>Stop Music</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <Volume2 className="w-4 h-4 text-[#FFD700] shrink-0" />
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={musicVolume}
                      onChange={(e) => onMusicVolumeChange(Number(e.target.value))}
                      aria-label="Music volume"
                      className="w-full accent-[#FF0000]"
                    />
                    <span className="text-[11px] font-bold tabular-nums w-9 text-right">
                      {Math.round(musicVolume * 100)}%
                    </span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                {LIVE_MUSIC_TRACKS.map((track) => {
                  const isPlaying = activeMusic?.id === track.id;
                  return (
                    <button
                      key={track.id}
                      type="button"
                      onClick={() => onSelectMusic(track)}
                      data-testid={`music-track-${track.id}`}
                      className={`p-3 rounded-2xl border text-left transition-colors ${
                        isPlaying
                          ? 'bg-red-50 border-[#FF0000] text-[#FF0000]'
                          : 'bg-neutral-50 border-neutral-200 hover:bg-neutral-100 text-neutral-900'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold truncate">
                          {track.name}
                        </span>
                        <Music className="w-3.5 h-3.5 shrink-0 opacity-70" />
                      </div>
                      <p className="text-[10px] text-neutral-500 truncate mt-0.5">
                        {track.genre}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {section === 'movies' && (
            <div className="space-y-3" data-testid="settings-movies-panel">
              {(activeMovie || hasScreenShare) && (
                <div className="rounded-2xl bg-neutral-950 text-white p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[#FFD700] truncate">
                      {activeMovie ? `Now Playing: ${activeMovie.title}` : 'Screen / Video Active'}
                    </p>
                    <p className="text-[10px] text-neutral-400">
                      Visible to everyone inside Live
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeMovie) onStopMovie();
                      if (hasScreenShare) onStopScreenShare();
                    }}
                    data-testid="stop-live-movie-btn"
                    className="min-h-[34px] px-3 rounded-full bg-[#FF0000] text-white text-[11px] font-bold shrink-0"
                  >
                    Stop Movie
                  </button>
                </div>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onShareScreen}
                  className="flex-1 min-h-[42px] px-3 rounded-xl bg-neutral-900 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <MonitorUp className="w-4 h-4 text-[#FFD700]" />
                  <span>Share Screen</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 min-h-[42px] px-3 rounded-xl bg-neutral-100 border border-neutral-300 text-neutral-900 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Film className="w-4 h-4" />
                  <span>Play Video</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      onPickLocalVideo(file);
                      e.target.value = '';
                      onClose();
                    }
                  }}
                />
              </div>

              {movies.length === 0 ? (
                <p className="text-xs text-neutral-500 text-center py-6">
                  No StreamWilly movies available yet. Use Play Video to stream any clip.
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {movies.slice(0, 20).map((movie) => {
                    const selected = activeMovie?.id === movie.id;
                    return (
                      <button
                        key={movie.id}
                        type="button"
                        onClick={() => {
                          onSelectMovie(movie);
                          onClose();
                        }}
                        data-testid={`live-pick-movie-${movie.id}`}
                        className={`w-full p-2 rounded-xl border flex items-center gap-3 text-left transition-colors ${
                          selected
                            ? 'bg-amber-50 border-[#FFD700]'
                            : 'bg-neutral-50 border-neutral-200 hover:bg-neutral-100'
                        }`}
                      >
                        {movie.posterUrl ? (
                          <img
                            src={movie.posterUrl}
                            alt={movie.title}
                            referrerPolicy="no-referrer"
                            className="w-10 h-14 rounded-lg object-cover bg-neutral-200 shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-14 rounded-lg bg-neutral-900 text-[#FFD700] flex items-center justify-center shrink-0">
                            <Clapperboard className="w-4 h-4" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-extrabold text-neutral-900 truncate">
                            {movie.title}
                          </p>
                          <p className="text-[11px] text-neutral-500 truncate">
                            {movie.year || 'StreamWilly'} · {movie.category || 'Movie'}
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-neutral-900 text-[#FFD700] text-[10px] font-extrabold shrink-0">
                          {selected ? 'Playing' : 'Play'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {section === 'main' && (
            <>
              {/* A) Music for Live */}
              <button
                type="button"
                onClick={() => setSection('music')}
                data-testid="settings-open-music-btn"
                className="w-full py-1.5 flex items-center justify-between gap-3 text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-full bg-neutral-900 text-white flex items-center justify-center shrink-0">
                    <Music className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-neutral-900">
                      Music for Live
                    </p>
                    <p className="text-[11px] text-neutral-500 truncate">
                      {activeMusic
                        ? `Playing: ${activeMusic.name}`
                        : '10 songs · Amapiano, Afrobeats, Bongo & more'}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-neutral-400 shrink-0" />
              </button>

              {/* B) Funny Sounds — full 4-column grid, zero clipping */}
              <div className="space-y-1.5">
                <h3 className="text-xs font-bold text-neutral-600">
                  Funny Sounds
                </h3>
                <div className="grid grid-cols-4 gap-1.5">
                  {FUNNY_SOUNDS_CATALOG.map((sound) => (
                    <button
                      key={sound.key}
                      type="button"
                      onClick={() => onPlayFunnySound(sound)}
                      data-testid={`funny-sound-${sound.key}`}
                      className="flex flex-col items-center gap-1 py-1 px-0.5 rounded-xl hover:bg-neutral-50 active:scale-95 transition-transform"
                    >
                      <span className="w-10 h-10 rounded-full bg-neutral-100 border border-neutral-200 flex items-center justify-center text-xl shadow-sm">
                        {sound.emoji}
                      </span>
                      <span className="text-[10px] font-semibold text-neutral-700 leading-tight text-center">
                        {sound.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* C) Effect / Portrait — 6 effects visible cleanly */}
              <div className="space-y-1.5">
                <h3 className="text-xs font-bold text-neutral-600">Effect</h3>
                <div className="grid grid-cols-6 gap-1">
                  {CAMERA_EFFECTS_CATALOG.map((fx) => {
                    const active = cameraEffect === fx.key;
                    return (
                      <button
                        key={fx.key}
                        type="button"
                        onClick={() => onSelectEffect(fx.key)}
                        data-testid={`camera-effect-${fx.key}`}
                        className="flex flex-col items-center gap-1"
                      >
                        <span
                          className={`relative w-11 h-11 rounded-full overflow-hidden border-2 flex items-center justify-center ${
                            active
                              ? 'border-[#FF0000] ring-2 ring-[#FF0000]/25'
                              : 'border-neutral-200'
                          }`}
                        >
                          {fx.key === 'bw' ? (
                            <span className="w-full h-full bg-neutral-900 text-white text-[10px] font-extrabold flex items-center justify-center">
                              B&amp;W
                            </span>
                          ) : (
                            <img
                              src={hostAvatarUrl}
                              alt={fx.label}
                              referrerPolicy="no-referrer"
                              style={{ filter: fx.cssFilter }}
                              className="w-full h-full object-cover"
                            />
                          )}
                        </span>
                        <span
                          className={`text-[10px] leading-tight text-center truncate max-w-full ${
                            active
                              ? 'font-extrabold text-[#FF0000]'
                              : 'font-semibold text-neutral-700'
                          }`}
                        >
                          {fx.label === 'Black & White' ? 'B&W' : fx.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* D) Camera & Sound ON/OFF + Flip + 480p/720p Quality */}
              <div className="divide-y divide-neutral-100 border-t border-neutral-100">
                <div className="py-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <VideoOff className="w-5 h-5 text-neutral-800" />
                    <span className="text-sm font-bold text-neutral-900">
                      Camera Off
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={cameraOff}
                    aria-label="Camera Off"
                    data-testid="toggle-camera-off"
                    onClick={onToggleCameraOff}
                    className={`w-12 h-7 rounded-full p-0.5 transition-colors flex items-center ${
                      cameraOff ? 'bg-[#FF0000] justify-end' : 'bg-neutral-300 justify-start'
                    }`}
                  >
                    <span className="w-6 h-6 rounded-full bg-white shadow" />
                  </button>
                </div>

                <div className="py-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <MicOff className="w-5 h-5 text-neutral-800" />
                    <span className="text-sm font-bold text-neutral-900">
                      Mic Off
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={micOff}
                    aria-label="Mic Off"
                    data-testid="toggle-mic-off"
                    onClick={onToggleMicOff}
                    className={`w-12 h-7 rounded-full p-0.5 transition-colors flex items-center ${
                      micOff ? 'bg-[#FF0000] justify-end' : 'bg-neutral-300 justify-start'
                    }`}
                  >
                    <span className="w-6 h-6 rounded-full bg-white shadow" />
                  </button>
                </div>

                <div className="py-2.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={onFlipCamera}
                    data-testid="flip-camera-btn"
                    className="flex-1 min-h-[38px] px-3 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-900 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Flip Camera ({facingMode === 'user' ? 'Front' : 'Back'})</span>
                  </button>

                  <div className="inline-flex rounded-xl bg-neutral-100 p-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSelectResolution(480)}
                      data-testid="quality-480p-btn"
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold ${
                        resolution === 480
                          ? 'bg-neutral-900 text-[#FFD700]'
                          : 'text-neutral-600'
                      }`}
                    >
                      480p
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectResolution(720)}
                      data-testid="quality-720p-btn"
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold ${
                        resolution === 720
                          ? 'bg-neutral-900 text-[#FFD700]'
                          : 'text-neutral-600'
                      }`}
                    >
                      720p
                    </button>
                  </div>
                </div>
              </div>

              {/* E) Play StreamWilly Movie in Live (Gold + Black) + Share Screen */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setSection('movies')}
                  data-testid="settings-open-movies-btn"
                  className="w-full rounded-2xl bg-gradient-to-r from-[#0A0A0A] via-[#1C1608] to-[#3A2B0A] border border-[#FFD700]/60 px-4 py-3.5 flex items-center justify-between gap-3 text-left shadow-lg active:scale-[0.99] transition-transform"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-[#FFD700]/15 border border-[#FFD700]/50 flex items-center justify-center text-[#FFD700] shrink-0">
                      <Clapperboard className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-display text-sm font-extrabold text-white truncate">
                        {activeMovie ? 'Switch / Stop Movie' : 'Play StreamWilly Movie'}
                      </p>
                      <p className="text-[11px] text-[#FFD700]/90 truncate">
                        {activeMovie
                          ? `Playing: ${activeMovie.title}`
                          : 'Exclusive · FunZone Original'}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#FFD700] shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (hasScreenShare) {
                      onStopScreenShare();
                    } else {
                      onShareScreen();
                    }
                  }}
                  data-testid="settings-share-screen-btn"
                  className="w-full min-h-[40px] rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-900 text-xs font-bold inline-flex items-center justify-center gap-2"
                >
                  <Camera className="w-4 h-4" />
                  <span>
                    {hasScreenShare ? 'Stop Screen Share' : 'Share Screen / Play Video'}
                  </span>
                </button>
              </div>
            </>
          )}
        </div>

        {/* FunZone Brand Footer matching reference */}
        <div className="py-2.5 border-t border-neutral-100 flex items-center justify-center gap-1.5 bg-white shrink-0">
          <Crown className="w-3.5 h-3.5 text-[#FFD700] fill-[#FFD700]" />
          <span className="font-display text-sm font-black tracking-tight text-[#FF0000]">
            FZ
          </span>
          <span className="font-display text-sm font-extrabold text-neutral-900">
            FunZone
          </span>
          <span className="text-[9px] font-bold tracking-widest text-neutral-400 uppercase ml-1">
            Live · Play · Earn
          </span>
        </div>
      </div>
    </div>
  );
};
