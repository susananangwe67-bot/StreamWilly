export interface LiveMusicTrack {
  id: string;
  name: string;
  genre: string;
  bpm: number;
  notes: readonly number[];
  bass: readonly number[];
  wave: OscillatorType;
}

export const LIVE_MUSIC_TRACKS: readonly LiveMusicTrack[] = [
  { id: 'amapiano', name: 'Amapiano', genre: 'Log Drum Groove', bpm: 112, notes: [293.66, 349.23, 440, 392], bass: [73.42, 73.42, 87.31, 65.41], wave: 'triangle' },
  { id: 'afrobeats', name: 'Afrobeats', genre: 'Lagos Bounce', bpm: 108, notes: [261.63, 329.63, 392, 440], bass: [65.41, 82.41, 98, 73.42], wave: 'sine' },
  { id: 'bongo', name: 'Bongo', genre: 'Dar Melodic Beat', bpm: 98, notes: [246.94, 293.66, 369.99, 329.63], bass: [61.74, 73.42, 92.5, 82.41], wave: 'sine' },
  { id: 'gospel', name: 'Gospel', genre: 'Uplifting Chords', bpm: 84, notes: [261.63, 329.63, 392, 523.25], bass: [65.41, 87.31, 98, 65.41], wave: 'triangle' },
  { id: 'chill', name: 'Chill', genre: 'Late Night Lo-Fi', bpm: 78, notes: [220, 261.63, 329.63, 293.66], bass: [55, 65.41, 82.41, 73.42], wave: 'sine' },
  { id: 'gengetone', name: 'Gengetone', genre: 'Nairobi Street', bpm: 120, notes: [196, 233.08, 293.66, 261.63], bass: [49, 58.27, 73.42, 49], wave: 'sawtooth' },
  { id: 'rhumba', name: 'Rhumba', genre: 'Classic Guitar', bpm: 102, notes: [329.63, 392, 493.88, 440], bass: [82.41, 98, 123.47, 110], wave: 'triangle' },
  { id: 'trap', name: 'Trap', genre: '808 Bass Loop', bpm: 128, notes: [146.83, 174.61, 220, 155.56], bass: [36.71, 36.71, 43.65, 38.89], wave: 'sawtooth' },
  { id: 'reggae', name: 'Reggae', genre: 'Island Skank', bpm: 86, notes: [293.66, 369.99, 440, 329.63], bass: [73.42, 92.5, 110, 82.41], wave: 'triangle' },
  { id: 'acoustic', name: 'Acoustic', genre: 'Warm Unplugged', bpm: 90, notes: [261.63, 329.63, 392, 329.63], bass: [65.41, 82.41, 98, 82.41], wave: 'sine' },
] as const;

export type FunnySoundKey =
  | 'airhorn'
  | 'laugh'
  | 'clap'
  | 'boo'
  | 'drum'
  | 'trombone'
  | 'wow';

export interface FunnySoundItem {
  key: FunnySoundKey;
  label: string;
  emoji: string;
  badgeColor: string;
}

export const FUNNY_SOUNDS_CATALOG: readonly FunnySoundItem[] = [
  { key: 'airhorn', label: 'Air Horn', emoji: '📣', badgeColor: '#FF0000' },
  { key: 'laugh', label: 'Laugh', emoji: '😂', badgeColor: '#FACC15' },
  { key: 'clap', label: 'Clap', emoji: '👏', badgeColor: '#FB923C' },
  { key: 'boo', label: 'Boo', emoji: '👎', badgeColor: '#94A3B8' },
  { key: 'drum', label: 'Drum', emoji: '🥁', badgeColor: '#EF4444' },
  { key: 'trombone', label: 'Sad Trombone', emoji: '🎺', badgeColor: '#EAB308' },
  { key: 'wow', label: 'Wow', emoji: '🤩', badgeColor: '#EC4899' },
] as const;

export type CameraEffectKey =
  | 'normal'
  | 'portrait'
  | 'beauty'
  | 'bw'
  | 'vintage'
  | 'cartoon';

export interface CameraEffectItem {
  key: CameraEffectKey;
  label: string;
  shortLabel: string;
  cssFilter: string;
}

export const CAMERA_EFFECTS_CATALOG: readonly CameraEffectItem[] = [
  { key: 'normal', label: 'Normal', shortLabel: 'Norm', cssFilter: 'none' },
  { key: 'portrait', label: 'Portrait', shortLabel: 'Port', cssFilter: 'contrast(1.06) saturate(1.08)' },
  { key: 'beauty', label: 'Beauty', shortLabel: 'Glow', cssFilter: 'brightness(1.09) contrast(0.95) saturate(1.12)' },
  { key: 'bw', label: 'Black & White', shortLabel: 'B&W', cssFilter: 'grayscale(1) contrast(1.18)' },
  { key: 'vintage', label: 'Vintage', shortLabel: 'Retro', cssFilter: 'sepia(0.55) contrast(1.08) brightness(0.96)' },
  { key: 'cartoon', label: 'Cartoon', shortLabel: 'Toon', cssFilter: 'saturate(1.9) contrast(1.28) brightness(1.04)' },
] as const;

export function getCameraEffectFilter(effect: CameraEffectKey): string {
  return (
    CAMERA_EFFECTS_CATALOG.find((item) => item.key === effect)?.cssFilter ||
    'none'
  );
}

class LiveAudioEngine {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private loopTimer: number | null = null;
  private step = 0;
  private volume = 0.35;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public setMusicVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(
        this.volume * 0.25,
        this.ctx.currentTime,
        0.04
      );
    }
  }

  public stopMusic() {
    if (this.loopTimer !== null) {
      window.clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    this.step = 0;
  }

  public playMusic(track: LiveMusicTrack) {
    this.stopMusic();
    const ctx = this.getContext();
    if (!ctx) return;

    if (!this.musicGain) {
      this.musicGain = ctx.createGain();
      this.musicGain.connect(ctx.destination);
    }
    this.musicGain.gain.value = this.volume * 0.25;

    const intervalMs = Math.max(220, Math.round((60_000 / track.bpm) / 2));

    const playStep = () => {
      const audioCtx = this.getContext();
      if (!audioCtx || !this.musicGain) return;
      const now = audioCtx.currentTime;
      const noteIdx = this.step % track.notes.length;
      const bassIdx = Math.floor(this.step / 2) % track.bass.length;

      // Melodic voice
      const osc = audioCtx.createOscillator();
      const noteGain = audioCtx.createGain();
      osc.type = track.wave;
      osc.frequency.setValueAtTime(track.notes[noteIdx], now);
      noteGain.gain.setValueAtTime(0.001, now);
      noteGain.gain.exponentialRampToValueAtTime(0.4, now + 0.02);
      noteGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(noteGain);
      noteGain.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.3);

      // Bass pulse on even steps
      if (this.step % 2 === 0) {
        const bassOsc = audioCtx.createOscillator();
        const bassGain = audioCtx.createGain();
        bassOsc.type = 'sine';
        bassOsc.frequency.setValueAtTime(track.bass[bassIdx] * 1.4, now);
        bassOsc.frequency.exponentialRampToValueAtTime(
          track.bass[bassIdx],
          now + 0.08
        );
        bassGain.gain.setValueAtTime(0.001, now);
        bassGain.gain.exponentialRampToValueAtTime(0.6, now + 0.015);
        bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        bassOsc.connect(bassGain);
        bassGain.connect(this.musicGain);
        bassOsc.start(now);
        bassOsc.stop(now + 0.36);
      }

      this.step += 1;
    };

    playStep();
    this.loopTimer = window.setInterval(playStep, intervalMs);
  }

  public playFunnySound(key: FunnySoundKey) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const master = ctx.createGain();
    master.gain.value = 0.22;
    master.connect(ctx.destination);

    if (key === 'airhorn') {
      [0, 0.16, 0.32].forEach((offset, i) => {
        const dur = i === 2 ? 0.5 : 0.12;
        [349.23, 440, 523.25].forEach((freq) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq, now + offset);
          g.gain.setValueAtTime(0.001, now + offset);
          g.gain.linearRampToValueAtTime(0.28, now + offset + 0.015);
          g.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
          osc.connect(g);
          g.connect(master);
          osc.start(now + offset);
          osc.stop(now + offset + dur + 0.02);
        });
      });
      return;
    }

    if (key === 'laugh') {
      [0, 0.12, 0.24, 0.36, 0.48].forEach((offset, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        const base = 520 - i * 32;
        osc.frequency.setValueAtTime(base, now + offset);
        osc.frequency.exponentialRampToValueAtTime(base * 0.72, now + offset + 0.09);
        g.gain.setValueAtTime(0.001, now + offset);
        g.gain.linearRampToValueAtTime(0.35, now + offset + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.1);
        osc.connect(g);
        g.connect(master);
        osc.start(now + offset);
        osc.stop(now + offset + 0.11);
      });
      return;
    }

    if (key === 'clap') {
      [0, 0.1, 0.22, 0.34, 0.46, 0.6].forEach((offset) => {
        const bufferSize = Math.floor(ctx.sampleRate * 0.07);
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
        }
        const noise = ctx.createBufferSource();
        noise.buffer = buffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 1400;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.65, now + offset);
        g.gain.exponentialRampToValueAtTime(0.01, now + offset + 0.07);
        noise.connect(filter);
        filter.connect(g);
        g.connect(master);
        noise.start(now + offset);
      });
      return;
    }

    if (key === 'boo') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(195, now);
      osc.frequency.linearRampToValueAtTime(140, now + 0.75);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.28, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
      osc.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + 0.82);
      return;
    }

    if (key === 'drum') {
      [0, 0.14, 0.34].forEach((offset, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(i === 2 ? 180 : 140, now + offset);
        osc.frequency.exponentialRampToValueAtTime(48, now + offset + 0.16);
        g.gain.setValueAtTime(0.9, now + offset);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.2);
        osc.connect(g);
        g.connect(master);
        osc.start(now + offset);
        osc.stop(now + offset + 0.22);
      });
      return;
    }

    if (key === 'trombone') {
      const freqs = [293.66, 277.18, 261.63, 246.94];
      freqs.forEach((f, i) => {
        const offset = i * 0.22;
        const dur = i === 3 ? 0.52 : 0.19;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now + offset);
        if (i === 3) {
          osc.frequency.linearRampToValueAtTime(f - 18, now + offset + dur);
        }
        g.gain.setValueAtTime(0.001, now + offset);
        g.gain.linearRampToValueAtTime(0.32, now + offset + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
        osc.connect(g);
        g.connect(master);
        osc.start(now + offset);
        osc.stop(now + offset + dur + 0.02);
      });
      return;
    }

    // 'wow'
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.24);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.55);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.42, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 0.62);
  }
}

export const liveAudioEngine = new LiveAudioEngine();
