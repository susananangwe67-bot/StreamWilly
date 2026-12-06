import React, { useEffect, useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone ===
        true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export const PWAInstallHeaderButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        aria-label="Install StreamWilly"
        className="min-h-[34px] px-2.5 rounded-lg bg-[#E50914] hover:bg-[#c80812] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Install</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="Install StreamWilly on iOS"
          className="min-h-[34px] px-2.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
        >
          <Download className="w-3.5 h-3.5 text-[#E50914]" />
          <span>Install</span>
        </button>

        {showIOSGuide && (
          <PWAInstallGuideModal
            isIOS
            onClose={() => setShowIOSGuide(false)}
          />
        )}
      </>
    );
  }

  return null;
};

export const PWAInstallSettingsCard: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <section className="rounded-2xl bg-[#141414] border border-[#E50914]/35 p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/icon-192.png"
            alt="StreamWilly app icon"
            className="w-11 h-11 rounded-xl border border-white/15 shrink-0"
          />
          <div className="min-w-0">
            <h2 className="font-display text-sm font-bold text-white truncate">
              Install StreamWilly App
            </h2>
            <p className="text-xs text-neutral-400 truncate">
              Launch full screen from your home screen
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleClick}
          className="shrink-0 min-h-[40px] px-3.5 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span>Install</span>
        </button>
      </section>

      {showGuide && (
        <PWAInstallGuideModal
          isIOS={isIOS}
          onClose={() => setShowGuide(false)}
        />
      )}
    </>
  );
};

const PWAInstallGuideModal: React.FC<{
  isIOS: boolean;
  onClose: () => void;
}> = ({ isIOS, onClose }) => (
  <div
    role="dialog"
    aria-modal="true"
    aria-label="Install StreamWilly"
    className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
  >
    <div className="w-full max-w-sm rounded-2xl bg-[#161618] border border-white/15 p-5 space-y-3.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img
            src="/icon-192.png"
            alt="StreamWilly icon"
            className="w-8 h-8 rounded-lg"
          />
          <h3 className="font-display text-base font-bold text-white">
            Install StreamWilly
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close install instructions"
          className="min-h-[36px] min-w-[36px] rounded-full hover:bg-white/10 flex items-center justify-center text-neutral-400"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {isIOS ? (
        <ol className="text-xs text-neutral-300 space-y-2 list-decimal pl-4">
          <li>
            Tap the <strong className="text-white">Share</strong> button in
            Safari&apos;s toolbar.
          </li>
          <li>
            Scroll down and tap{' '}
            <strong className="text-white">Add to Home Screen</strong>.
          </li>
          <li>
            Tap <strong className="text-white">Add</strong> to install
            StreamWilly.
          </li>
        </ol>
      ) : (
        <ol className="text-xs text-neutral-300 space-y-2 list-decimal pl-4">
          <li>
            Open your browser&apos;s menu (<strong className="text-white">⋮</strong>{' '}
            or install icon in the address bar).
          </li>
          <li>
            Select <strong className="text-white">Install StreamWilly</strong> or{' '}
            <strong className="text-white">Add to Home screen</strong>.
          </li>
        </ol>
      )}

      <button
        type="button"
        onClick={onClose}
        className="w-full min-h-[42px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-xs font-semibold"
      >
        Got it
      </button>
    </div>
  </div>
);

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600/95 px-3 py-1.5 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5" />
      <span>Offline Mode — Cached shell active</span>
    </div>
  );
};
