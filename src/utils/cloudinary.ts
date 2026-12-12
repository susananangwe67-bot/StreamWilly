import { loadAdminVault } from './adminVault';

export interface CloudinaryConfig {
  cloudName: string;
  uploadPreset: string;
  folder: string;
}

export const DEFAULT_CLOUDINARY_CLOUD_NAME = 'ghidrabp';
export const DEFAULT_CLOUDINARY_UPLOAD_PRESET = 'streamwilly_upload';
export const DEFAULT_CLOUDINARY_FOLDER = 'streamwilly';
export const MAX_AD_VIDEO_BYTES = 5 * 1024 * 1024; // 5MB
export const MAX_AD_IMAGE_BYTES = 500 * 1024; // 500KB

export function getCloudinaryConfig(): CloudinaryConfig {
  const vault = loadAdminVault();
  const env =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env as Record<string, string | undefined>)
      : {};

  return {
    cloudName: (
      vault.cloudinaryCloudName ||
      env.VITE_CLOUDINARY_CLOUD_NAME ||
      DEFAULT_CLOUDINARY_CLOUD_NAME
    ).trim(),
    uploadPreset: (
      vault.cloudinaryUploadPreset ||
      env.VITE_CLOUDINARY_UPLOAD_PRESET ||
      DEFAULT_CLOUDINARY_UPLOAD_PRESET
    ).trim(),
    folder: (env.VITE_CLOUDINARY_FOLDER || DEFAULT_CLOUDINARY_FOLDER).trim(),
  };
}

export function buildCloudinaryUploadUrl(
  cloudName: string,
  resourceType: 'video' | 'image'
): string {
  const cleanCloud = String(cloudName || '').trim();
  if (!/^[a-zA-Z0-9_-]+$/.test(cleanCloud)) {
    throw new Error('Invalid Cloudinary cloud name configuration.');
  }
  return `https://api.cloudinary.com/v1_1/${cleanCloud}/${resourceType}/upload`;
}

export function optimizeCloudinaryImageUrl(
  rawUrl: string,
  width = 500
): string {
  const clean = String(rawUrl || '').trim();
  if (!clean) return '';
  if (!clean.includes('res.cloudinary.com') || !clean.includes('/upload/')) {
    return clean;
  }
  const [prefix, rest] = clean.split('/upload/');
  if (!rest) return clean;
  if (/^([a-z]_[^/]+,?)+/i.test(rest) && rest.includes('f_auto')) {
    return clean;
  }
  return `${prefix}/upload/f_auto,q_auto,w_${width}/${rest}`;
}

export function optimizeCloudinaryVideoUrl(
  rawUrl: string,
  width = 720
): string {
  const clean = String(rawUrl || '').trim();
  if (!clean) return '';
  if (!clean.includes('res.cloudinary.com') || !clean.includes('/upload/')) {
    return clean;
  }
  const [prefix, rest] = clean.split('/upload/');
  if (!rest) return clean;
  if (/^([a-z]_[^/]+,?)+/i.test(rest) && rest.includes('f_auto')) {
    return clean;
  }
  return `${prefix}/upload/q_auto,f_auto,w_${width}/${rest}`;
}

export function isValidCloudinarySecureUrl(
  urlStr: string,
  expectedCloudName?: string
): boolean {
  const trimmed = String(urlStr || '').trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.hostname !== 'res.cloudinary.com') return false;
    if (expectedCloudName) {
      const prefix = `/${expectedCloudName.trim()}/`;
      if (!parsed.pathname.startsWith(prefix)) return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function parseCloudinaryResponse(
  status: number,
  responseText: string
): { secureUrl: string } {
  let parsed: { secure_url?: unknown; error?: { message?: unknown } } = {};
  try {
    parsed = JSON.parse(responseText || '{}') as {
      secure_url?: unknown;
      error?: { message?: unknown };
    };
  } catch {
    if (status >= 200 && status < 300) {
      throw new Error('Cloudinary returned an invalid response.');
    }
    throw new Error(`Upload failed with status ${status}.`);
  }

  if (status < 200 || status >= 300) {
    const msg =
      typeof parsed?.error?.message === 'string' && parsed.error.message.trim()
        ? parsed.error.message.trim()
        : `Cloudinary upload failed (HTTP ${status}).`;
    throw new Error(msg);
  }

  const secureUrl =
    typeof parsed.secure_url === 'string' ? parsed.secure_url.trim() : '';
  if (!secureUrl || !isValidCloudinarySecureUrl(secureUrl)) {
    throw new Error('Cloudinary did not return a valid secure_url.');
  }

  return { secureUrl };
}

export interface UploadToCloudinaryOptions {
  resourceType: 'video' | 'image';
  folder?: string;
  optimizeWidth?: number;
  onProgress?: (percent: number) => void;
}

export function uploadToCloudinary(
  file: File,
  options: UploadToCloudinaryOptions
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file || file.size <= 0) {
      reject(new Error('Selected file is empty.'));
      return;
    }

    const { cloudName, uploadPreset, folder: defaultFolder } = getCloudinaryConfig();
    const targetFolder = (options.folder || defaultFolder).trim();

    let endpoint: string;
    try {
      endpoint = buildCloudinaryUploadUrl(cloudName, options.resourceType);
    } catch (err) {
      reject(
        err instanceof Error
          ? err
          : new Error('Invalid Cloudinary configuration.')
      );
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', uploadPreset);
    if (targetFolder) {
      formData.append('folder', targetFolder);
    }

    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint, true);

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        const pct = Math.min(
          99,
          Math.max(1, Math.round((ev.loaded / ev.total) * 100))
        );
        options.onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      try {
        const { secureUrl } = parseCloudinaryResponse(
          xhr.status,
          xhr.responseText
        );
        options.onProgress?.(100);
        const transformed =
          options.resourceType === 'video'
            ? optimizeCloudinaryVideoUrl(secureUrl, options.optimizeWidth || 720)
            : optimizeCloudinaryImageUrl(secureUrl, options.optimizeWidth || 800);
        resolve(transformed);
      } catch (err) {
        reject(
          err instanceof Error
            ? err
            : new Error('Upload Failed - Try Again')
        );
      }
    };

    xhr.onerror = () => {
      reject(new Error('Upload Failed - Try Again'));
    };

    xhr.onabort = () => {
      reject(new Error('Upload was cancelled.'));
    };

    xhr.send(formData);
  });
}
