export interface ManifestIconEntry {
  src: string;
  sizes: string;
  type: string;
  purpose?: string;
}

export interface WebManifestShape {
  id?: string;
  name?: string;
  short_name?: string;
  start_url?: string;
  scope?: string;
  display?: string;
  background_color?: string;
  theme_color?: string;
  icons?: ManifestIconEntry[];
}

export interface ManifestValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateManifestData(manifest: WebManifestShape): ManifestValidationResult {
  const errors: string[] = [];

  if (!manifest.id) errors.push('Missing id');
  if (manifest.name !== 'StreamWilly') errors.push('name must be "StreamWilly"');
  if (manifest.short_name !== 'StreamWilly') {
    errors.push('short_name must be "StreamWilly"');
  } else if (manifest.short_name.length > 12) {
    errors.push('short_name must be <= 12 characters');
  }
  if (manifest.start_url !== '/') errors.push('start_url must be "/"');
  if (manifest.scope !== '/') errors.push('scope must be "/"');
  if (manifest.display !== 'standalone') errors.push('display must be "standalone"');
  if (manifest.background_color !== '#000000') {
    errors.push('background_color must be "#000000"');
  }
  if (manifest.theme_color !== '#E50914') {
    errors.push('theme_color must be "#E50914"');
  }

  const icons = Array.isArray(manifest.icons) ? manifest.icons : [];
  if (icons.length === 0) {
    errors.push('icons array must not be empty');
  }

  for (const icon of icons) {
    if (icon.purpose && icon.purpose.includes(' ')) {
      errors.push(`Icon "${icon.src}" must keep purpose "any" separate from "maskable"`);
    }
    if (icon.type !== 'image/png') {
      errors.push(`Icon "${icon.src}" must have type "image/png"`);
    }
  }

  const has192Any = icons.some(
    (i) => i.src === '/icon-192.png' && i.sizes === '192x192' && i.purpose === 'any'
  );
  const has512Any = icons.some(
    (i) => i.src === '/icon-512.png' && i.sizes === '512x512' && i.purpose === 'any'
  );
  const has192Maskable = icons.some(
    (i) => i.src === '/icon-192.png' && i.sizes === '192x192' && i.purpose === 'maskable'
  );
  const has512Maskable = icons.some(
    (i) => i.src === '/icon-512.png' && i.sizes === '512x512' && i.purpose === 'maskable'
  );

  if (!has192Any) errors.push('Missing 192x192 PNG icon with purpose "any"');
  if (!has512Any) errors.push('Missing 512x512 PNG icon with purpose "any"');
  if (!has192Maskable) errors.push('Missing 192x192 PNG icon with purpose "maskable"');
  if (!has512Maskable) errors.push('Missing 512x512 PNG icon with purpose "maskable"');

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function parsePngDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 24) return null;
  const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < pngSig.length; i++) {
    if (bytes[i] !== pngSig[i]) return null;
  }
  const ihdr = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
  if (ihdr !== 'IHDR') return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return {
    width: view.getUint32(16, false),
    height: view.getUint32(20, false),
  };
}
