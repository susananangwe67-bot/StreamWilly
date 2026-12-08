export const AUTO_HIDE_CONTROLS_MS = 3000;
export const MIN_BRIGHTNESS = 30;
export const MAX_BRIGHTNESS = 130;
export const DEFAULT_BRIGHTNESS = 100;

export type ScreenSide = 'left' | 'right';
export type VerticalGestureTarget = 'brightness' | 'volume';

export interface StageRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface MappedStagePoint {
  normX: number; // 0 (left of video) to 1 (right of video)
  normY: number; // 0 (top of video) to 1 (bottom of video)
  side: ScreenSide;
}

export function clampBrightness(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_BRIGHTNESS;
  return Math.max(MIN_BRIGHTNESS, Math.min(MAX_BRIGHTNESS, Math.round(value)));
}

export function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 85;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Maps viewport pointer coordinates into normalized video-stage coordinates,
 * accounting for 90deg clockwise CSS rotation when a phone stays portrait.
 */
export function mapPointerToStageCoords(params: {
  clientX: number;
  clientY: number;
  rect: StageRect;
  cssRotated: boolean;
}): MappedStagePoint {
  const { clientX, clientY, rect, cssRotated } = params;
  const safeW = Math.max(1, rect.width);
  const safeH = Math.max(1, rect.height);

  if (!cssRotated) {
    const normX = Math.max(0, Math.min(1, (clientX - rect.left) / safeW));
    const normY = Math.max(0, Math.min(1, (clientY - rect.top) / safeH));
    return {
      normX,
      normY,
      side: normX < 0.5 ? 'left' : 'right',
    };
  }

  // Stage is rotated +90deg clockwise around center:
  // Screen Y (top->bottom) maps along video X (left->right)
  // Screen X (right->left) maps along video Y (top->bottom)
  const normX = Math.max(0, Math.min(1, (clientY - rect.top) / safeH));
  const normY = Math.max(0, Math.min(1, 1 - (clientX - rect.left) / safeW));
  return {
    normX,
    normY,
    side: normX < 0.5 ? 'left' : 'right',
  };
}

/**
 * Maps a pointer delta in viewport pixels into vertical gesture delta in video-space
 * (positive value = swipe UP in video orientation, negative = swipe DOWN).
 */
export function computeVerticalSwipeUpDelta(params: {
  deltaClientX: number;
  deltaClientY: number;
  cssRotated: boolean;
}): number {
  const { deltaClientX, deltaClientY, cssRotated } = params;
  if (!cssRotated) {
    // Moving finger up lowers clientY -> positive upward delta
    return -deltaClientY;
  }
  // Rotated +90deg clockwise: video UP is physical screen RIGHT (+deltaClientX)
  return deltaClientX;
}

/**
 * Computes next brightness or volume value from a vertical swipe gesture.
 * Left half = Brightness (Mwanga), Right half = Volume (Sauti).
 */
export function applyVerticalSwipeGesture(params: {
  side: ScreenSide;
  swipeUpPixels: number;
  startBrightness: number;
  startVolume: number;
  stageHeight: number;
}): {
  target: VerticalGestureTarget;
  nextBrightness: number;
  nextVolume: number;
} {
  const { side, swipeUpPixels, startBrightness, startVolume, stageHeight } = params;
  const sensitivity = Math.max(180, stageHeight * 0.7);
  const ratio = swipeUpPixels / sensitivity;

  if (side === 'left') {
    const nextBrightness = clampBrightness(startBrightness + ratio * 100);
    return {
      target: 'brightness',
      nextBrightness,
      nextVolume: startVolume,
    };
  }

  const nextVolume = clampVolume(startVolume + ratio * 100);
  return {
    target: 'volume',
    nextBrightness: startBrightness,
    nextVolume,
  };
}

/**
 * Double-tap Left = -jumpSeconds, Double-tap Right = +jumpSeconds (default 10s).
 */
export function evaluateDoubleTapSeek(
  side: ScreenSide,
  jumpSeconds = 10
): number {
  const magnitude = Math.max(1, Math.abs(Math.round(jumpSeconds || 10)));
  return side === 'left' ? -magnitude : magnitude;
}
