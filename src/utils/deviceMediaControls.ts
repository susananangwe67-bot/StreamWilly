/**
 * StreamWilly Real Device Media Controls Bridge
 * - Volume: HTML5 <video>.volume + YouTube API + optional Android/Capacitor native system volume bridge
 * - Brightness: optional Android/Capacitor native screen brightness plugin + real CSS darkening overlay fallback
 * - Restores original device brightness when exiting the player
 */

export interface NativeMediaBridgeWindow {
  Capacitor?: {
    Plugins?: {
      ScreenBrightness?: {
        getBrightness?: () => Promise<{ brightness?: number }>;
        setBrightness?: (opts: { brightness: number }) => Promise<void> | void;
      };
      Brightness?: {
        getBrightness?: () => Promise<{ brightness?: number }>;
        setBrightness?: (opts: { brightness: number }) => Promise<void> | void;
      };
      VolumeControl?: {
        getVolume?: () => Promise<{ value?: number; volume?: number }>;
        setVolume?: (opts: { value: number; volume: number }) => Promise<void> | void;
        addListener?: (
          eventName: string,
          cb: (payload: { value?: number; volume?: number }) => void
        ) => Promise<{ remove?: () => void }> | { remove?: () => void };
      };
      SystemVolume?: {
        getVolume?: () => Promise<{ value?: number; volume?: number }>;
        setVolume?: (opts: { value: number; volume: number }) => Promise<void> | void;
      };
    };
  };
  AndroidBridge?: {
    setVolume?: (level0to100: number) => void;
    getVolume?: () => number;
    setBrightness?: (level0to1: number) => void;
    getBrightness?: () => number;
  };
}

function getBridgeWindow(): NativeMediaBridgeWindow | null {
  if (typeof window === 'undefined') return null;
  return window as unknown as NativeMediaBridgeWindow;
}

export function normalizePercentToUnit(percent: number): number {
  if (!Number.isFinite(percent)) return 1;
  return Math.max(0, Math.min(1, percent / 100));
}

export function normalizeUnitToPercent(unit: number): number {
  if (!Number.isFinite(unit)) return 100;
  return Math.max(0, Math.min(100, Math.round(unit <= 1 ? unit * 100 : unit)));
}

/**
 * Compute real CSS darkening overlay opacity for web/PWA fallback when native
 * screen brightness API is unavailable:
 *   100% -> 0.00 (fully bright)
 *    50% -> 0.45 (noticeably dimmed)
 *    10% -> 0.81 (very dark)
 *     0% -> 0.90 (almost completely black, controls remain subtly visible)
 */
export function computeBrightnessOverlayOpacity(percent: number): number {
  const safe = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 100));
  return Number((((100 - safe) / 100) * 0.9).toFixed(3));
}

/**
 * Apply real system volume if running inside Capacitor / Android WebView.
 * Returns true if a native system volume bridge was invoked.
 */
export function setSystemVolume(percent: number): boolean {
  const win = getBridgeWindow();
  if (!win) return false;
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const unit = normalizePercentToUnit(clamped);

  try {
    if (win.AndroidBridge?.setVolume) {
      win.AndroidBridge.setVolume(clamped);
      return true;
    }
    const vc = win.Capacitor?.Plugins?.VolumeControl || win.Capacitor?.Plugins?.SystemVolume;
    if (vc?.setVolume) {
      void vc.setVolume({ value: unit, volume: clamped });
      return true;
    }
  } catch {
    // ignore unavailable bridge error
  }
  return false;
}

/**
 * Read current system volume (0..100) if a native bridge is present.
 */
export async function getSystemVolume(): Promise<number | null> {
  const win = getBridgeWindow();
  if (!win) return null;
  try {
    if (win.AndroidBridge?.getVolume) {
      return normalizeUnitToPercent(Number(win.AndroidBridge.getVolume()));
    }
    const vc = win.Capacitor?.Plugins?.VolumeControl || win.Capacitor?.Plugins?.SystemVolume;
    if (vc?.getVolume) {
      const res = await vc.getVolume();
      const raw = typeof res?.volume === 'number' ? res.volume : res?.value;
      if (typeof raw === 'number' && Number.isFinite(raw)) {
        return normalizeUnitToPercent(raw);
      }
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Read original system brightness (0..1) so it can be restored on player exit.
 */
export async function getSystemBrightness(): Promise<number | null> {
  const win = getBridgeWindow();
  if (!win) return null;
  try {
    if (win.AndroidBridge?.getBrightness) {
      const val = Number(win.AndroidBridge.getBrightness());
      return Number.isFinite(val) ? normalizePercentToUnit(val <= 1 ? val * 100 : val) : null;
    }
    const plugin =
      win.Capacitor?.Plugins?.ScreenBrightness || win.Capacitor?.Plugins?.Brightness;
    if (plugin?.getBrightness) {
      const res = await plugin.getBrightness();
      if (typeof res?.brightness === 'number' && Number.isFinite(res.brightness)) {
        return Math.max(0, Math.min(1, res.brightness));
      }
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Apply real system screen brightness (0..100%) on Android/Capacitor when available.
 * Pass -1 (on Android) or null to restore device Auto-Brightness.
 */
export function setSystemBrightness(percentOrAuto: number | 'auto'): boolean {
  const win = getBridgeWindow();
  if (!win) return false;
  const target =
    percentOrAuto === 'auto' ? -1 : normalizePercentToUnit(percentOrAuto);

  try {
    if (win.AndroidBridge?.setBrightness) {
      win.AndroidBridge.setBrightness(target);
      return true;
    }
    const plugin =
      win.Capacitor?.Plugins?.ScreenBrightness || win.Capacitor?.Plugins?.Brightness;
    if (plugin?.setBrightness) {
      void plugin.setBrightness({ brightness: target });
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}
