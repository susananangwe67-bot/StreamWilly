export interface LandscapeState {
  forcedLandscape: boolean;
  naturalLandscape: boolean;
  rotationLocked: boolean;
  userExitedWhileLandscape: boolean;
}

export function createInitialLandscapeState(
  viewportWidth: number,
  viewportHeight: number
): LandscapeState {
  const naturalLandscape = isMobileLandscapeViewport(viewportWidth, viewportHeight);
  return {
    forcedLandscape: false,
    naturalLandscape,
    rotationLocked: false,
    userExitedWhileLandscape: false,
  };
}

/**
 * Detects mobile landscape viewports (width > height, with shorter edge <= 768px)
 * so desktop viewports (e.g. 1440x900) stay in normal layout unless Rotate is clicked.
 */
export function isMobileLandscapeViewport(width: number, height: number): boolean {
  if (width <= 0 || height <= 0) return false;
  return width > height && Math.min(width, height) <= 768;
}

/**
 * Returns true when the video player should be in Full Screen Landscape mode.
 */
export function isLandscapeActive(state: LandscapeState): boolean {
  if (state.rotationLocked) return true;
  if (state.forcedLandscape) return true;
  if (state.naturalLandscape && !state.userExitedWhileLandscape) return true;
  return false;
}

/**
 * Returns true when CSS 90-degree rotation transform must be applied
 * (i.e. landscape mode is active while the phone's physical viewport is still portrait).
 */
export function needsCssRotationTransform(
  state: LandscapeState,
  viewportWidth: number,
  viewportHeight: number
): boolean {
  return isLandscapeActive(state) && viewportWidth < viewportHeight;
}

/**
 * Handles physical device orientation / viewport resize changes.
 */
export function reduceOrientationChange(
  state: LandscapeState,
  viewportWidth: number,
  viewportHeight: number
): LandscapeState {
  const naturalLandscape = isMobileLandscapeViewport(viewportWidth, viewportHeight);
  if (naturalLandscape) {
    return {
      ...state,
      naturalLandscape: true,
      userExitedWhileLandscape: false,
    };
  }

  // Phone rotated back to portrait
  if (state.rotationLocked) {
    return {
      ...state,
      naturalLandscape: false,
      forcedLandscape: true,
    };
  }

  return {
    ...state,
    naturalLandscape: false,
    forcedLandscape: false,
    userExitedWhileLandscape: false,
  };
}

/**
 * Handles clicking the Rotate button next to the Fullscreen button.
 * Forces landscape even if phone auto-rotate is OFF.
 */
export function reduceRotateClick(state: LandscapeState): LandscapeState {
  if (isLandscapeActive(state)) {
    return {
      ...state,
      forcedLandscape: false,
      rotationLocked: false,
      userExitedWhileLandscape: state.naturalLandscape,
    };
  }

  return {
    ...state,
    forcedLandscape: true,
    userExitedWhileLandscape: false,
  };
}

/**
 * Handles clicking the Rotation Lock button.
 * When locked, video stays in landscape even if the phone moves back to portrait.
 */
export function reduceLockToggle(state: LandscapeState): LandscapeState {
  const nextLocked = !state.rotationLocked;
  if (nextLocked) {
    return {
      ...state,
      rotationLocked: true,
      forcedLandscape: true,
      userExitedWhileLandscape: false,
    };
  }

  return {
    ...state,
    rotationLocked: false,
    forcedLandscape: state.naturalLandscape ? false : state.forcedLandscape,
  };
}

/**
 * Handles clicking Exit Fullscreen in landscape mode.
 */
export function reduceExitFullscreen(state: LandscapeState): LandscapeState {
  return {
    ...state,
    forcedLandscape: false,
    rotationLocked: false,
    userExitedWhileLandscape: state.naturalLandscape,
  };
}
