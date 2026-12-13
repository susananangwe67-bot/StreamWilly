import React, { useEffect, useState } from 'react';

/**
 * StreamWilly Splash Screen (Web + PWA + APK)
 * - Pure black #000000 full-screen overlay
 * - Big Red "S" logo (120px x 120px)
 * - "StreamWilly" in White bold 22px
 * - Red loading dots below
 * - Shows for 2 seconds on every app launch, then fades out smoothly
 */
export const SplashScreen: React.FC = () => {
  const [fading, setFading] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => {
      setFading(true);
    }, 2000);
    const removeTimer = window.setTimeout(() => {
      setDone(true);
    }, 2500);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(removeTimer);
    };
  }, []);

  if (done) return null;

  return (
    <div
      data-testid="streamwilly-splash-screen"
      aria-label="StreamWilly loading"
      className={`fixed inset-0 z-[9999] bg-[#000000] flex flex-col items-center justify-center transition-opacity duration-500 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <img
        src="/icons/icon-512.png"
        alt="StreamWilly"
        width={120}
        height={120}
        className="w-[120px] h-[120px] rounded-3xl object-contain"
      />
      <p className="mt-5 font-display font-bold text-white text-[22px] tracking-tight">
        StreamWilly
      </p>
      <div className="mt-4 flex items-center gap-2" aria-hidden="true">
        <span className="w-2.5 h-2.5 rounded-full bg-[#E50914] animate-bounce [animation-delay:-0.3s]" />
        <span className="w-2.5 h-2.5 rounded-full bg-[#E50914] animate-bounce [animation-delay:-0.15s]" />
        <span className="w-2.5 h-2.5 rounded-full bg-[#E50914] animate-bounce" />
      </div>
    </div>
  );
};
