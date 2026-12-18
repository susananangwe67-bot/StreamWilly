import liveHostAminaImg from '../assets/images/live_host_amina_1797605931500.jpg';
import liveGuestZainabImg from '../assets/images/live_guest_zainab_1797605931231.jpg';
import liveGuestBarakaImg from '../assets/images/live_guest_baraka_1797605930793.jpg';

const LOCAL_ASSET_MAP: Record<string, string> = {
  '/src/assets/images/live_host_amina_1797605931500.jpg': liveHostAminaImg,
  '/src/assets/images/live_host_juma_1797605932111.jpg': liveGuestBarakaImg,
  '/src/assets/images/live_guest_zainab_1797605931231.jpg': liveGuestZainabImg,
  '/src/assets/images/live_guest_baraka_1797605930793.jpg': liveGuestBarakaImg,
};

export function resolveLiveAssetUrl(url?: string | null, fallbackIndex = 0): string {
  const clean = String(url || '').trim();
  if (clean && LOCAL_ASSET_MAP[clean]) {
    return LOCAL_ASSET_MAP[clean];
  }
  if (clean && (clean.startsWith('http') || clean.startsWith('/'))) {
    return clean;
  }
  const fallbacks = [liveHostAminaImg, liveGuestBarakaImg, liveGuestZainabImg];
  return fallbacks[Math.abs(fallbackIndex) % fallbacks.length];
}

export const DEFAULT_LIVE_HOST_AVATAR = liveHostAminaImg;
