import type { DownloadSpeedMode, OfflineDownloadItem } from '../types/streamwilly';

export function sanitizeFilename(rawName: string): string {
  const cleaned = rawName
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const base = cleaned || 'StreamWilly Video';
  return base.slice(0, 120);
}

export function getDownloadUrl(rawUrl: string, rawFilename: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  const safeName = sanitizeFilename(rawFilename).replace(/\s+/g, '_').replace(/\.mp4$/i, '');

  // Cloudinary URL: insert /fl_attachment:<filename>/ right after /upload/
  if (/^https:\/\/res\.cloudinary\.com\//i.test(trimmed) && trimmed.includes('/upload/')) {
    if (trimmed.includes('/upload/fl_attachment')) {
      return trimmed;
    }
    return trimmed.replace('/upload/', `/upload/fl_attachment:${encodeURIComponent(safeName)}/`);
  }
  return trimmed;
}

export function isDownloadableMediaUrl(urlStr: string): boolean {
  const trimmed = urlStr.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/uploads/')) return true;
  if (trimmed.startsWith('/api/classic/download-proxy')) return true;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.startsWith('169.254.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.')
    ) {
      // Allow same-origin dev server if explicitly matching window location
      if (typeof window !== 'undefined' && parsed.origin === window.location.origin) {
        return true;
      }
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function downloadFile(url: string, filename: string): boolean {
  const resolved = getDownloadUrl(url, filename);
  if (!resolved || typeof document === 'undefined') return false;
  const safeFile = sanitizeFilename(filename);
  const fullName = /\.mp4$/i.test(safeFile) ? safeFile : `${safeFile}.mp4`;
  const anchor = document.createElement('a');
  anchor.href = resolved;
  anchor.download = fullName;
  anchor.rel = 'noopener noreferrer';
  anchor.target = '_blank';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  return true;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function isCellularConnection(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & {
    connection?: { type?: string; effectiveType?: string; saveData?: boolean };
  };
  const conn = nav.connection;
  if (!conn) return false;
  if (conn.type === 'cellular') return true;
  if (conn.saveData) return true;
  return false;
}

export function resolveQueueItemDelayMs(speed: DownloadSpeedMode): number {
  if (speed === 'max') return 800;
  if (speed === 'fast') return 800;
  return 1200;
}

// ============================================================================
// INDEXEDDB IN-APP OFFLINE VIDEO STORAGE (DEFAULT STREAMWILLY DOWNLOAD MODE)
// ============================================================================

const DB_NAME = 'streamwilly_offline_db';
const DB_VERSION = 1;
const STORE_META = 'downloads_meta';
const STORE_BLOBS = 'downloads_blobs';

interface StoredBlobRecord {
  id: string;
  blob: Blob;
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Offline storage is not supported in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open offline storage.'));
  });
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: string }).name || '';
  const msg = (err as { message?: string }).message || '';
  return (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    /quota|space|storage/i.test(msg)
  );
}

export async function listOfflineDownloads(): Promise<OfflineDownloadItem[]> {
  try {
    const db = await openOfflineDb();
    return await new Promise<OfflineDownloadItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const store = tx.objectStore(STORE_META);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result || []) as OfflineDownloadItem[];
        rows.sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveOfflineMetadata(item: OfflineDownloadItem): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveOfflineBlobAndMeta(
  item: OfflineDownloadItem,
  blob: Blob
): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_META).put(item);
    tx.objectStore(STORE_BLOBS).put({ id: item.id, blob } satisfies StoredBlobRecord);
    tx.oncomplete = () => resolve();
    tx.onerror = () => {
      if (isQuotaError(tx.error)) {
        reject(new Error('Not enough space.'));
      } else {
        reject(tx.error || new Error('Failed to save offline video.'));
      }
    };
  });
}

export async function getOfflineVideoBlobUrl(id: string): Promise<string | null> {
  try {
    const db = await openOfflineDb();
    const record = await new Promise<StoredBlobRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_BLOBS, 'readonly');
      const req = tx.objectStore(STORE_BLOBS).get(id);
      req.onsuccess = () => resolve(req.result as StoredBlobRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    if (!record || !record.blob) return null;
    return URL.createObjectURL(record.blob);
  } catch {
    return null;
  }
}

export async function deleteOfflineDownload(id: string): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_META).delete(id);
    tx.objectStore(STORE_BLOBS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllOfflineDownloads(): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_META).clear();
    tx.objectStore(STORE_BLOBS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getTotalOfflineStorageBytes(): Promise<number> {
  const items = await listOfflineDownloads();
  return items
    .filter((i) => i.status === 'downloaded')
    .reduce((sum, i) => sum + (i.sizeBytes || 0), 0);
}

export interface InAppDownloadParams {
  id: string;
  contentId: string;
  contentType: 'movie' | 'episode';
  seriesId?: string;
  seasonNumber?: number;
  episodeNumber?: number;
  title: string;
  subtitle?: string;
  posterUrl: string;
  videoUrl: string;
  filename: string;
  signal?: AbortSignal;
  onProgress?: (progressPct: number, item: OfflineDownloadItem) => void;
}

export async function startInAppDownload(
  params: InAppDownloadParams
): Promise<OfflineDownloadItem> {
  const now = Date.now();
  const baseItem: OfflineDownloadItem = {
    id: params.id,
    contentId: params.contentId,
    contentType: params.contentType,
    seriesId: params.seriesId,
    seasonNumber: params.seasonNumber,
    episodeNumber: params.episodeNumber,
    title: params.title,
    subtitle: params.subtitle,
    posterUrl: params.posterUrl,
    videoUrl: params.videoUrl,
    filename: sanitizeFilename(params.filename),
    sizeBytes: 0,
    progress: 0,
    status: 'downloading',
    createdAt: now,
    updatedAt: now,
  };

  await saveOfflineMetadata(baseItem);
  params.onProgress?.(0, baseItem);

  if (!isDownloadableMediaUrl(params.videoUrl)) {
    const failed: OfflineDownloadItem = {
      ...baseItem,
      status: 'failed',
      errorMessage: 'Direct video file is not available for offline saving on this title.',
      updatedAt: Date.now(),
    };
    await saveOfflineMetadata(failed);
    params.onProgress?.(0, failed);
    throw new Error(failed.errorMessage);
  }

  try {
    const resp = await fetch(params.videoUrl, { signal: params.signal });
    if (!resp.ok) {
      throw new Error(`Download failed (HTTP ${resp.status})`);
    }

    const contentLength = Number(resp.headers.get('content-length') || 0);
    let blob: Blob;

    if (resp.body && typeof resp.body.getReader === 'function') {
      const reader = resp.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;
      let lastReport = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.byteLength;
          const pct =
            contentLength > 0
              ? Math.min(99, Math.round((received / contentLength) * 100))
              : Math.min(95, Math.round((received / (2 * 1024 * 1024)) * 20));
          if (pct - lastReport >= 2) {
            lastReport = pct;
            const partial: OfflineDownloadItem = {
              ...baseItem,
              sizeBytes: received,
              progress: pct,
              updatedAt: Date.now(),
            };
            params.onProgress?.(pct, partial);
          }
        }
      }
      const type = resp.headers.get('content-type') || 'video/mp4';
      blob = new Blob(chunks as BlobPart[], { type });
    } else {
      blob = await resp.blob();
    }

    const doneItem: OfflineDownloadItem = {
      ...baseItem,
      sizeBytes: blob.size,
      progress: 100,
      status: 'downloaded',
      updatedAt: Date.now(),
    };

    try {
      await saveOfflineBlobAndMeta(doneItem, blob);
    } catch (storageErr) {
      const msg = isQuotaError(storageErr)
        ? 'Not enough space.'
        : storageErr instanceof Error
          ? storageErr.message
          : 'Failed to store offline video.';
      throw new Error(msg);
    }

    params.onProgress?.(100, doneItem);
    return doneItem;
  } catch (err) {
    const message =
      isQuotaError(err)
        ? 'Not enough space.'
        : err instanceof Error
          ? err.message
          : 'Download failed.';
    const failedItem: OfflineDownloadItem = {
      ...baseItem,
      status: 'failed',
      errorMessage: message,
      updatedAt: Date.now(),
    };
    await saveOfflineMetadata(failedItem);
    params.onProgress?.(baseItem.progress, failedItem);
    throw new Error(message);
  }
}
