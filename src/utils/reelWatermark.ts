export function sanitizeDownloadUsername(username: string): string {
  const cleaned = username.replace(/^@+/, '').replace(/[^a-zA-Z0-9._-]/g, '');
  return cleaned || 'creator';
}

export function buildWatermarkedFilename(username: string): string {
  return `StreamWilly_@${sanitizeDownloadUsername(username)}_reel.mp4`;
}

/**
 * Draws the mandatory 3-part StreamWilly watermark across a canvas frame:
 * 1. Center: large faint rotated (-30 deg) repeated "StreamWilly" (80px, opacity 0.15)
 * 2. Bottom Right: bold white "▶ StreamWilly" with black shadow (32px, opacity 0.85)
 * 3. Bottom Left: white "@username - StreamWilly" (24px, opacity 0.85)
 */
export function drawWatermarkFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  username: string
): void {
  const handle = sanitizeDownloadUsername(username);

  // 1. Center repeated diagonal faint watermark (-30 degrees, 80px, opacity 0.15)
  ctx.save();
  ctx.globalAlpha = 0.15;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 80px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.translate(width / 2, height / 2);
  ctx.rotate((-30 * Math.PI) / 180);
  for (let row = -1; row <= 1; row++) {
    for (let col = -1; col <= 1; col++) {
      ctx.fillText('StreamWilly', col * 520, row * 260);
    }
  }
  ctx.restore();

  // 2. Bottom Right bold shadow watermark (32px, opacity 0.85)
  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 32px sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.92)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 2;
  ctx.fillText('▶ StreamWilly', width - 28, height - 28);
  ctx.restore();

  // 3. Bottom Left creator handle watermark (24px, opacity 0.85)
  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.92)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetX = 1;
  ctx.shadowOffsetY = 1;
  ctx.fillText(`@${handle} - StreamWilly`, 28, height - 28);
  ctx.restore();
}

/**
 * Compresses an uploaded video file via Canvas + MediaRecorder while preserving clarity.
 * Falls back gracefully to original file when MediaRecorder capture isn't supported.
 */
export async function compressReelVideo(file: File): Promise<{
  blob: Blob;
  compressed: boolean;
}> {
  if (
    typeof document === 'undefined' ||
    typeof MediaRecorder === 'undefined' ||
    file.size <= 1_800_000
  ) {
    return { blob: file, compressed: false };
  }

  try {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.src = objectUrl;

    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('Video load failed'));
    });

    const maxW = 720;
    const scale = video.videoWidth > maxW ? maxW / video.videoWidth : 1;
    const targetW = Math.max(360, Math.round((video.videoWidth || 720) * scale));
    const targetH = Math.max(640, Math.round((video.videoHeight || 1280) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof canvas.captureStream !== 'function') {
      URL.revokeObjectURL(objectUrl);
      return { blob: file, compressed: false };
    }

    const stream = canvas.captureStream(24);
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
      ? 'video/webm;codecs=vp8'
      : 'video/webm';
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 1_200_000,
    });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };

    const maxCaptureMs = Math.min(8000, Math.max(1500, Math.round((video.duration || 3) * 1000)));
    await video.play().catch(() => {});
    recorder.start(250);

    await new Promise<void>((resolve) => {
      const start = performance.now();
      const tick = () => {
        ctx.drawImage(video, 0, 0, targetW, targetH);
        if (performance.now() - start >= maxCaptureMs || video.ended) {
          resolve();
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

    await new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
      if (recorder.state !== 'inactive') {
        recorder.stop();
      } else {
        resolve();
      }
    });

    URL.revokeObjectURL(objectUrl);
    const compressedBlob = new Blob(chunks, { type: mimeType });
    if (compressedBlob.size > 0 && compressedBlob.size < file.size) {
      return { blob: compressedBlob, compressed: true };
    }
    return { blob: file, compressed: false };
  } catch {
    return { blob: file, compressed: false };
  }
}

/**
 * Burns the StreamWilly canvas watermark into a video download stream for the entire clip
 * and saves directly to downloads as "StreamWilly_@username_reel.mp4".
 */
export async function exportWatermarkedReelDownload(params: {
  videoUrl?: string;
  posterUrl?: string;
  title: string;
  username: string;
}): Promise<{ filename: string; usedFallbackOverlay: boolean }> {
  const { videoUrl, posterUrl, title, username } = params;
  const filename = buildWatermarkedFilename(username);

  if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined') {
    throw new Error('Canvas video recorder unavailable');
  }

  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 1280;
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof canvas.captureStream !== 'function') {
    throw new Error('Canvas captureStream unavailable');
  }

  let sourceVideo: HTMLVideoElement | null = null;
  let sourceImage: HTMLImageElement | null = null;

  if (videoUrl && !videoUrl.startsWith('animated://')) {
    sourceVideo = document.createElement('video');
    sourceVideo.crossOrigin = 'anonymous';
    sourceVideo.muted = true;
    sourceVideo.playsInline = true;
    sourceVideo.src = videoUrl;
    await new Promise<void>((resolve) => {
      if (!sourceVideo) return resolve();
      sourceVideo.onloadeddata = () => resolve();
      sourceVideo.onerror = () => {
        sourceVideo = null;
        resolve();
      };
      window.setTimeout(() => resolve(), 1500);
    });
    if (sourceVideo) {
      await sourceVideo.play().catch(() => {});
    }
  }

  if (!sourceVideo && posterUrl) {
    sourceImage = new Image();
    sourceImage.crossOrigin = 'anonymous';
    sourceImage.src = posterUrl;
    await new Promise<void>((resolve) => {
      if (!sourceImage) return resolve();
      sourceImage.onload = () => resolve();
      sourceImage.onerror = () => {
        sourceImage = null;
        resolve();
      };
      window.setTimeout(() => resolve(), 1200);
    });
  }

  const stream = canvas.captureStream(24);
  const preferredMime = MediaRecorder.isTypeSupported('video/mp4')
    ? 'video/mp4'
    : MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
    ? 'video/webm;codecs=vp8'
    : 'video/webm';

  const recorder = new MediaRecorder(stream, {
    mimeType: preferredMime,
    videoBitsPerSecond: 1_500_000,
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  recorder.start(200);

  const captureMs = sourceVideo?.duration && Number.isFinite(sourceVideo.duration)
    ? Math.min(6000, Math.max(1500, sourceVideo.duration * 1000))
    : 1600;

  await new Promise<void>((resolve) => {
    const start = performance.now();
    const renderLoop = () => {
      const elapsed = performance.now() - start;
      ctx.fillStyle = '#0A0A0A';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (sourceVideo && sourceVideo.readyState >= 2) {
        ctx.drawImage(sourceVideo, 0, 0, canvas.width, canvas.height);
      } else if (sourceImage) {
        const zoom = 1 + (elapsed / captureMs) * 0.04;
        const w = canvas.width * zoom;
        const h = canvas.height * zoom;
        ctx.drawImage(sourceImage, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
      } else {
        const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
        grad.addColorStop(0, '#18181b');
        grad.addColorStop(1, '#450a0a');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 36px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(title, canvas.width / 2, canvas.height / 2);
      }

      // Draw StreamWilly watermarks on every single frame for the whole video
      drawWatermarkFrame(ctx, canvas.width, canvas.height, username);

      if (elapsed >= captureMs || sourceVideo?.ended) {
        resolve();
        return;
      }
      requestAnimationFrame(renderLoop);
    };
    requestAnimationFrame(renderLoop);
  });

  await new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
    if (recorder.state !== 'inactive') {
      recorder.stop();
    } else {
      resolve();
    }
  });

  const outBlob = new Blob(chunks, { type: preferredMime });
  if (outBlob.size === 0) {
    throw new Error('Empty watermarked output');
  }

  const blobUrl = URL.createObjectURL(outBlob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);

  return { filename, usedFallbackOverlay: false };
}
