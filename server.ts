import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import JSZip from 'jszip';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  ADMIN_SESSION_TTL_MS,
  canSetupInitialPassword,
  hashAdminPassword,
  issueAdminToken as issueSignedAdminToken,
  verifyAdminPasswordInput,
  verifyAdminToken as verifySignedAdminToken,
} from './src/server/adminAuth';
import {
  computeAdminStats,
  loadStore,
  saveStore,
  type PersistentStore,
} from './src/server/store';
import {
  extractTmdbIdFromInput,
  fetchTmdbById,
  fetchTmdbCastAndDetails,
  fetchTmdbFunZoneTrailers,
  fetchTmdbTrendingCatalog,
} from './src/server/tmdb';
import type {
  AdminTrailer,
  CategoryKey,
  EngagementTargetType,
  Episode,
  FeedbackCategory,
  FeedbackEntry,
  LocalAd,
  MovieItem,
  MovieRequestEntry,
  SeriesItem,
  TitleComment,
  VideoSourceType,
  ViewerProfile,
  WatchProgressItem,
} from './src/types/streamwilly';
import { checkContentSafety } from './src/utils/safetyFilter';
import { partitionFunZoneTrailers } from './src/utils/trailerPartition';
import {
  classifyAndFilterYouTubeVideo,
  extractYouTubeChannelIdentifier,
  extractYouTubeVideoId,
  formatDuration,
  parseIso8601Duration,
} from './src/utils/youtubeFilter';

dotenv.config();

let store: PersistentStore = loadStore();

const PORT = 3000;
const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  store.adminSessionSecret ||
  crypto.randomBytes(32).toString('hex');
const ADMIN_COOKIE_NAME = 'sw_admin_session';
const UPLOADS_DIR = path.resolve(process.cwd(), 'public', 'uploads');
const UPLOADS_MOVIES_DIR = path.join(UPLOADS_DIR, 'movies');
const UPLOADS_FUNZONE_DIR = path.join(UPLOADS_DIR, 'funzone');
const MAX_VIDEO_UPLOAD_BYTES = 250 * 1024 * 1024;

for (const dir of [UPLOADS_DIR, UPLOADS_MOVIES_DIR, UPLOADS_FUNZONE_DIR]) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function issueAdminToken(): string {
  return issueSignedAdminToken(SESSION_SECRET);
}

function verifyAdminToken(token: string): boolean {
  return verifySignedAdminToken(token, SESSION_SECRET);
}

function isHttpsRequest(req: Request): boolean {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return req.secure || forwardedProto === 'https';
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function isSameOriginMutation(req: Request): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host;
    const rawExpected = String(req.headers['x-forwarded-host'] || req.headers.host || '');
    const expectedHost = rawExpected.split(',')[0].trim();
    return Boolean(expectedHost && originHost === expectedHost);
  } catch {
    return false;
  }
}

function extractAdminTokenFromRequest(req: Request): string {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[ADMIN_COOKIE_NAME] || '';
}

function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  if (
    req.method !== 'GET' &&
    req.method !== 'HEAD' &&
    !req.headers.authorization &&
    !isSameOriginMutation(req)
  ) {
    res.status(403).json({ error: 'Cross-origin request rejected.' });
    return;
  }
  const token = extractAdminTokenFromRequest(req);
  if (!token || !verifyAdminToken(token)) {
    res.status(401).json({ error: 'Unauthorized: admin sign-in required.' });
    return;
  }
  next();
}

function isSafeHttpUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isValidCategory(cat: unknown): cat is Exclude<CategoryKey, 'All'> {
  return (
    cat === 'Hollywood Action' ||
    cat === 'Nollywood' ||
    cat === 'Bollywood' ||
    cat === 'Kenyan Movies'
  );
}

function normalizeEngagementTargetType(raw: unknown): EngagementTargetType {
  if (raw === 'series') return 'series';
  if (raw === 'trailer') return 'trailer';
  return 'movie';
}

function getEnvAdminPassword(): string {
  return (process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD_V2 || '').trim();
}

function isSafeCloudinaryMediaUrl(urlStr: string): boolean {
  const trimmed = urlStr.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.hostname !== 'res.cloudinary.com') return false;
    return parsed.pathname.length > 5;
  } catch {
    return false;
  }
}

function isSafeLocalVideoUrl(urlStr: string): boolean {
  const trimmed = urlStr.trim();
  return (
    /^\/uploads\/(movies|funzone)\/[a-zA-Z0-9._-]+\.(mp4|webm|mov|m4v)$/i.test(
      trimmed
    ) || isSafeCloudinaryMediaUrl(trimmed)
  );
}

function isSafePosterImageUrl(urlStr: string): boolean {
  const trimmed = urlStr.trim();
  return (
    /^\/uploads\/[a-zA-Z0-9._-]+\.(png|jpg|jpeg|webp)$/i.test(trimmed) ||
    isSafeCloudinaryMediaUrl(trimmed)
  );
}

function resolveVideoUploadExt(rawFileName: string, contentType: string): string {
  const lowerName = rawFileName.toLowerCase();
  if (lowerName.endsWith('.webm') || contentType.includes('webm')) return 'webm';
  if (lowerName.endsWith('.mov') || contentType.includes('quicktime')) return 'mov';
  if (lowerName.endsWith('.m4v') || contentType.includes('x-m4v')) return 'm4v';
  return 'mp4';
}

function saveBase64Upload(dataUri: string, prefix = 'ad'): string | null {
  const match = dataUri.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > 3 * 1024 * 1024) {
    return null;
  }
  const filename = `${prefix}_${crypto.randomUUID()}.${ext}`;
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    return null;
  }
  fs.writeFileSync(resolved, buffer);
  return `/uploads/${filename}`;
}

async function fetchYouTubeVideosDetails(videoIds: string[], apiKey: string) {
  if (videoIds.length === 0) return [];
  const url = new URL('https://www.googleapis.com/youtube/v3/videos');
  url.searchParams.set('part', 'snippet,contentDetails,statistics');
  url.searchParams.set('id', videoIds.join(','));
  url.searchParams.set('key', apiKey);
  const resp = await fetch(url.toString(), { signal: AbortSignal.timeout(6000) });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`YouTube Data API error (${resp.status}): ${text}`);
  }
  const json = (await resp.json()) as {
    items?: Array<{
      id: string;
      snippet: {
        title: string;
        description: string;
        publishedAt: string;
        channelId: string;
        channelTitle: string;
        thumbnails?: {
          maxres?: { url: string };
          high?: { url: string };
          medium?: { url: string };
        };
      };
      contentDetails: {
        duration: string;
      };
      statistics?: {
        viewCount?: string;
      };
    }>;
  };
  return json.items || [];
}

async function startServer() {
  const app = express();

  // Streaming Admin video upload route (MUST be registered before express.json)
  app.post('/api/admin/upload-video', requireAdminAuth, (req, res) => {
    const rawBucket = String(req.query.bucket || req.headers['x-upload-bucket'] || 'movies')
      .trim()
      .toLowerCase();
    const bucket: 'movies' | 'funzone' = rawBucket === 'funzone' ? 'funzone' : 'movies';
    const targetDir = bucket === 'funzone' ? UPLOADS_FUNZONE_DIR : UPLOADS_MOVIES_DIR;

    const rawFileName = String(req.headers['x-file-name'] || 'video.mp4');
    const contentType = String(req.headers['content-type'] || '').toLowerCase();
    if (contentType && contentType.includes('application/json')) {
      res.status(400).json({ error: 'Send raw binary video stream for upload.' });
      return;
    }

    const declaredLen = Number(req.headers['content-length'] || 0);
    if (declaredLen > MAX_VIDEO_UPLOAD_BYTES) {
      res.status(413).json({ error: 'Video file exceeds the 250 MB upload limit.' });
      return;
    }

    const ext = resolveVideoUploadExt(rawFileName, contentType);
    const filename = `vid_${crypto.randomUUID()}.${ext}`;
    const resolvedPath = path.resolve(targetDir, filename);
    if (!resolvedPath.startsWith(targetDir + path.sep)) {
      res.status(400).json({ error: 'Invalid upload destination path.' });
      return;
    }

    let bytesReceived = 0;
    let settled = false;
    const writeStream = fs.createWriteStream(resolvedPath);

    const cleanupAndFail = (status: number, message: string) => {
      if (settled) return;
      settled = true;
      writeStream.destroy();
      fs.unlink(resolvedPath, () => {});
      if (!res.headersSent) {
        res.status(status).json({ error: message });
      }
    };

    req.on('data', (chunk: Buffer) => {
      bytesReceived += chunk.length;
      if (bytesReceived > MAX_VIDEO_UPLOAD_BYTES) {
        req.destroy();
        cleanupAndFail(413, 'Video file exceeds the 250 MB upload limit.');
        return;
      }
      if (!writeStream.write(chunk)) {
        req.pause();
      }
    });

    writeStream.on('drain', () => {
      req.resume();
    });

    req.on('aborted', () => {
      cleanupAndFail(499, 'Upload aborted.');
    });

    req.on('error', () => {
      cleanupAndFail(500, 'Upload stream failed.');
    });

    writeStream.on('error', () => {
      cleanupAndFail(500, 'Failed to write uploaded video.');
    });

    req.on('end', () => {
      if (settled) return;
      writeStream.end(() => {
        if (settled) return;
        settled = true;
        if (bytesReceived === 0) {
          fs.unlink(resolvedPath, () => {});
          res.status(400).json({ error: 'Uploaded video file was empty.' });
          return;
        }
        res.status(201).json({
          videoType: 'upload' as VideoSourceType,
          videoUrl: `/uploads/${bucket}/${filename}`,
          sizeBytes: bytesReceived,
        });
      });
    });
  });

  app.use(express.json({ limit: '10mb' }));

  app.get('/health', (_req, res) => {
    res.status(200).json({ ok: true });
  });

  const PUBLIC_DIR = path.resolve(process.cwd(), 'public');

  // Explicit PWA manifest, service worker, and icons with strict MIME headers
  app.get('/manifest.json', (_req, res) => {
    const manifestPath = path.join(PUBLIC_DIR, 'manifest.json');
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(manifestPath);
  });

  app.get('/service-worker.js', (_req, res) => {
    const swPath = path.join(PUBLIC_DIR, 'service-worker.js');
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Service-Worker-Allowed', '/');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.sendFile(swPath);
  });

  app.get('/icon-192.png', (_req, res) => {
    res.setHeader('Content-Type', 'image/png');
    res.sendFile(path.join(PUBLIC_DIR, 'icon-192.png'));
  });

  app.get('/icon-512.png', (_req, res) => {
    res.setHeader('Content-Type', 'image/png');
    res.sendFile(path.join(PUBLIC_DIR, 'icon-512.png'));
  });

  app.get('/icon.svg', (_req, res) => {
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.sendFile(path.join(PUBLIC_DIR, 'icon.svg'));
  });

  // Serve uploaded local ad images & MP4/WebM videos with HTTP range support
  app.use('/uploads', express.static(UPLOADS_DIR, { acceptRanges: true }));

  // Public catalog endpoint (approved movies/series + exclusive unreleased FunZone trailers + TMDB trending)
  app.get('/api/catalog', async (req, res) => {
    const viewerId = String(req.query.viewerId || '').trim();
    const subscribersCount = store.stats.baseSubscribers + store.subscriptions.length;
    const subscribedByMe = viewerId
      ? store.subscriptions.some((s) => s.userId === viewerId)
      : false;

    const approvedMovies = store.movies.filter((m) => m.approved);
    const approvedSeries = store.series.filter((s) => s.approved);
    const tmdbTrending = await fetchTmdbTrendingCatalog();

    const inAppMovies = [...approvedMovies, ...tmdbTrending.movies];
    const inAppSeries = [...approvedSeries, ...tmdbTrending.series];
    const tmdbFunZonePool = await fetchTmdbFunZoneTrailers(inAppMovies, inAppSeries);

    const funzoneTrailers = partitionFunZoneTrailers({
      tmdbFunZoneTrailers: tmdbFunZonePool,
      adminTrailers: store.trailers,
      inAppMovies,
      inAppSeries,
    });

    const trailerEngagement: Record<
      string,
      { likesCount: number; likedByMe: boolean; commentsCount: number }
    > = {};
    for (const trl of funzoneTrailers) {
      const likesForTrailer = store.likes.filter(
        (l) => l.targetType === 'trailer' && l.targetId === trl.id
      );
      const commentsForTrailer = store.comments.filter(
        (c) => c.targetType === 'trailer' && c.targetId === trl.id
      );
      trailerEngagement[trl.id] = {
        likesCount: likesForTrailer.length,
        likedByMe: viewerId ? likesForTrailer.some((l) => l.userId === viewerId) : false,
        commentsCount: commentsForTrailer.length,
      };
    }

    res.json({
      movies: approvedMovies,
      series: approvedSeries,
      trailers: funzoneTrailers,
      tmdbTrending,
      trailerEngagement,
      localAds: store.localAds.filter((ad) => ad.active),
      adConfig: store.adConfig,
      youtubeApiConfigured: Boolean(process.env.YOUTUBE_API_KEY),
      tmdbApiConfigured: Boolean(process.env.TMDB_API_KEY),
      subscribersCount,
      subscribedByMe,
    });
  });

  // TMDB Trending & On-Demand Playable Trailer / Cast Resolution
  app.get('/api/tmdb/trending', async (_req, res) => {
    const trending = await fetchTmdbTrendingCatalog();
    res.json({
      configured: Boolean(process.env.TMDB_API_KEY),
      movies: trending.movies,
      series: trending.series,
    });
  });

  app.get('/api/tmdb/play-info', async (req, res) => {
    const kind = req.query.kind === 'tv' ? 'tv' : 'movie';
    const rawTmdbId = Number(req.query.tmdbId || 0);
    const title = String(req.query.title || '').trim();

    const details =
      rawTmdbId > 0
        ? await fetchTmdbById(rawTmdbId, kind)
        : title
          ? await fetchTmdbCastAndDetails(title, kind)
          : null;

    if (!details) {
      res.json({
        trailerYoutubeId: null,
        cast: [],
        overview: null,
      });
      return;
    }

    res.json({
      tmdbId: details.tmdbId,
      trailerYoutubeId: details.trailerYoutubeId,
      cast: details.cast,
      overview: details.overview,
      genres: details.genres,
      rating: details.rating,
    });
  });

  // Continue Watching (watch_progress) persistence
  app.get('/api/watch-progress', (req, res) => {
    const viewerId = String(req.query.viewerId || '').trim();
    if (!viewerId) {
      res.json({ items: [] });
      return;
    }
    const items = store.watchProgress
      .filter((item) => item.viewerId === viewerId)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 20);
    res.json({ items });
  });

  app.post('/api/watch-progress', (req, res) => {
    const viewerId = String(req.body?.viewerId || '').trim();
    const itemType = req.body?.itemType === 'series' ? 'series' : 'movie';
    const itemId = String(req.body?.itemId || '').trim();
    const title = String(req.body?.title || '').trim().slice(0, 140);
    const posterUrl = String(req.body?.posterUrl || '').trim();
    const backdropUrl = String(req.body?.backdropUrl || '').trim();
    const positionSeconds = Math.max(0, Number(req.body?.positionSeconds || 0));
    const durationSeconds = Math.max(1, Number(req.body?.durationSeconds || 0));

    if (!viewerId || !itemId || !title) {
      res.status(400).json({ error: 'viewerId, itemId, and title are required.' });
      return;
    }

    const entry: WatchProgressItem = {
      id: `${viewerId}:${itemType}:${itemId}`,
      viewerId,
      itemType,
      itemId,
      title,
      posterUrl,
      backdropUrl: backdropUrl || posterUrl,
      seasonNumber:
        typeof req.body?.seasonNumber === 'number' ? req.body.seasonNumber : undefined,
      episodeId:
        typeof req.body?.episodeId === 'string' ? req.body.episodeId : undefined,
      episodeNumber:
        typeof req.body?.episodeNumber === 'number' ? req.body.episodeNumber : undefined,
      episodeTitle:
        typeof req.body?.episodeTitle === 'string'
          ? req.body.episodeTitle.slice(0, 140)
          : undefined,
      positionSeconds,
      durationSeconds,
      updatedAt: Date.now(),
    };

    store.watchProgress = store.watchProgress.filter((w) => w.id !== entry.id);
    store.watchProgress.unshift(entry);
    if (store.watchProgress.length > 300) {
      store.watchProgress = store.watchProgress.slice(0, 300);
    }
    saveStore(store);
    res.json({ item: entry });
  });

  app.delete('/api/watch-progress/:itemId', (req, res) => {
    const viewerId = String(req.query.viewerId || '').trim();
    const itemId = String(req.params.itemId || '').trim();
    if (!viewerId || !itemId) {
      res.status(400).json({ error: 'viewerId and itemId are required.' });
      return;
    }
    store.watchProgress = store.watchProgress.filter(
      (w) => !(w.viewerId === viewerId && w.itemId === itemId)
    );
    saveStore(store);
    res.json({ ok: true });
  });

  // Track movie view
  app.post('/api/movies/:id/view', (req, res) => {
    const movie = store.movies.find((m) => m.id === req.params.id);
    if (!movie) {
      res.status(404).json({ error: 'Movie not found' });
      return;
    }
    movie.views += 1;
    saveStore(store);
    res.json({ views: movie.views });
  });

  // Track series view
  app.post('/api/series/:id/view', (req, res) => {
    const ser = store.series.find((s) => s.id === req.params.id);
    if (!ser) {
      res.status(404).json({ error: 'Series not found' });
      return;
    }
    ser.views = (ser.views || 0) + 1;
    saveStore(store);
    res.json({ views: ser.views });
  });

  // ============================================================================
  // SHARED PERSISTENT ENGAGEMENT: LIKES, COMMENTS, SUBSCRIPTIONS, REQUESTS, FEEDBACK
  // ============================================================================

  // Guest & Phone+Name Viewer Profiles (no password/email/Google required)
  app.post('/api/profiles', (req, res) => {
    const rawId = String(req.body?.id || '').trim();
    const displayName = String(req.body?.displayName || '').trim().slice(0, 40);
    const phoneNumber = String(req.body?.phoneNumber || '').trim().slice(0, 24);
    const authMode = req.body?.authMode === 'phone' ? 'phone' : 'guest';

    if (!displayName) {
      res.status(400).json({ error: 'Display name is required.' });
      return;
    }

    const safety = checkContentSafety([displayName]);
    if (!safety.safe) {
      res.status(400).json({ error: 'Display name violates community guidelines.' });
      return;
    }

    const now = new Date().toISOString();
    const existing = rawId ? store.profiles.find((p) => p.id === rawId) : undefined;
    if (existing) {
      existing.displayName = displayName;
      existing.phoneNumber = phoneNumber || undefined;
      existing.authMode = authMode;
      existing.updatedAt = now;
      saveStore(store);
      res.json({ profile: existing });
      return;
    }

    const profile: ViewerProfile = {
      id: rawId || `viewer-${crypto.randomUUID().slice(0, 8)}`,
      displayName,
      phoneNumber: phoneNumber || undefined,
      authMode,
      createdAt: now,
      updatedAt: now,
    };
    store.profiles.unshift(profile);
    saveStore(store);
    res.status(201).json({ profile });
  });

  app.get('/api/engagement/:targetType/:targetId', (req, res) => {
    const targetType = normalizeEngagementTargetType(req.params.targetType);
    const targetId = String(req.params.targetId || '').trim();
    const viewerId = String(req.query.viewerId || '').trim();

    const targetLikes = store.likes.filter(
      (l) => l.targetId === targetId && l.targetType === targetType
    );
    const targetComments = store.comments
      .filter((c) => c.targetId === targetId && c.targetType === targetType)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    res.json({
      likesCount: targetLikes.length,
      likedByMe: viewerId ? targetLikes.some((l) => l.userId === viewerId) : false,
      comments: targetComments,
      subscribersCount: store.stats.baseSubscribers + store.subscriptions.length,
      subscribedByMe: viewerId
        ? store.subscriptions.some((s) => s.userId === viewerId)
        : false,
    });
  });

  app.post('/api/likes/toggle', (req, res) => {
    const targetId = String(req.body?.targetId || '').trim();
    const targetType = normalizeEngagementTargetType(req.body?.targetType);
    const viewerId = String(req.body?.viewerId || '').trim();

    if (!targetId || !viewerId) {
      res.status(400).json({ error: 'targetId and viewerId are required.' });
      return;
    }

    const existingIdx = store.likes.findIndex(
      (l) => l.targetId === targetId && l.targetType === targetType && l.userId === viewerId
    );

    let likedByMe = false;
    if (existingIdx >= 0) {
      store.likes.splice(existingIdx, 1);
      likedByMe = false;
    } else {
      store.likes.push({
        id: `like-${crypto.randomUUID().slice(0, 8)}`,
        targetId,
        targetType,
        userId: viewerId,
        createdAt: new Date().toISOString(),
      });
      likedByMe = true;
    }

    saveStore(store);
    const likesCount = store.likes.filter(
      (l) => l.targetId === targetId && l.targetType === targetType
    ).length;
    res.json({ likesCount, likedByMe });
  });

  app.post('/api/comments', (req, res) => {
    const targetId = String(req.body?.targetId || '').trim();
    const targetType = normalizeEngagementTargetType(req.body?.targetType);
    const viewerId = String(req.body?.viewerId || '').trim() || 'guest';
    const authorName = String(req.body?.authorName || 'StreamWilly Viewer').trim().slice(0, 60);
    const text = String(req.body?.text || '').trim().slice(0, 500);

    if (!targetId || !text) {
      res.status(400).json({ error: 'Comment text cannot be empty.' });
      return;
    }

    const safety = checkContentSafety([authorName, text]);
    if (!safety.safe) {
      res.status(400).json({ error: 'Comment blocked for violating community guidelines.' });
      return;
    }

    const newComment: TitleComment = {
      id: `cmt-${crypto.randomUUID().slice(0, 8)}`,
      targetId,
      targetType,
      userId: viewerId,
      authorName: authorName || 'StreamWilly Viewer',
      text,
      createdAt: new Date().toISOString(),
    };

    store.comments.unshift(newComment);
    saveStore(store);

    const comments = store.comments
      .filter((c) => c.targetId === targetId && c.targetType === targetType)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    res.status(201).json({ comment: newComment, comments });
  });

  app.post('/api/subscriptions/toggle', (req, res) => {
    const viewerId = String(req.body?.viewerId || '').trim();
    if (!viewerId) {
      res.status(400).json({ error: 'viewerId is required.' });
      return;
    }

    const existingIdx = store.subscriptions.findIndex((s) => s.userId === viewerId);
    let subscribedByMe = false;
    if (existingIdx >= 0) {
      store.subscriptions.splice(existingIdx, 1);
      subscribedByMe = false;
    } else {
      store.subscriptions.push({
        id: `sub-${crypto.randomUUID().slice(0, 8)}`,
        channelHandle: '@StreamWilly',
        userId: viewerId,
        createdAt: new Date().toISOString(),
      });
      subscribedByMe = true;
    }

    saveStore(store);
    res.json({
      subscribersCount: store.stats.baseSubscribers + store.subscriptions.length,
      subscribedByMe,
    });
  });

  // Submit Feedback to Admin
  app.post('/api/feedback', (req, res) => {
    const viewerId = String(req.body?.viewerId || '').trim() || 'guest';
    const authorName = String(req.body?.authorName || 'Viewer').trim().slice(0, 60);
    const rawCat = String(req.body?.category || 'suggestion');
    const category: FeedbackCategory =
      rawCat === 'bug' || rawCat === 'playback' || rawCat === 'other'
        ? rawCat
        : 'suggestion';
    const message = String(req.body?.message || '').trim().slice(0, 1000);

    if (message.length < 3) {
      res.status(400).json({ error: 'Please write at least 3 characters of feedback.' });
      return;
    }

    const entry: FeedbackEntry = {
      id: `fb-${crypto.randomUUID().slice(0, 8)}`,
      userId: viewerId,
      authorName: authorName || 'Viewer',
      category,
      message,
      status: 'open',
      createdAt: new Date().toISOString(),
    };

    store.feedback.unshift(entry);
    saveStore(store);
    res.status(201).json({ feedback: entry });
  });

  // Submit Movie/Series Request (from FunZone, Hero, Empty State, or Search) to Admin
  app.post('/api/requests', (req, res) => {
    const viewerId = String(req.body?.viewerId || '').trim() || 'guest';
    const requesterName = String(req.body?.requesterName || 'Viewer').trim().slice(0, 60);
    const trailerId = String(req.body?.trailerId || 'general-request').trim();
    const title = String(req.body?.title || '').trim().slice(0, 160);
    const requestType: 'movie' | 'series' =
      req.body?.type === 'series' || /\bseries|season|episode\b/i.test(title)
        ? 'series'
        : 'movie';

    if (!title) {
      res.status(400).json({ error: 'Movie or Series title is required.' });
      return;
    }

    const entry: MovieRequestEntry = {
      id: `req-${crypto.randomUUID().slice(0, 8)}`,
      userId: viewerId,
      requesterName: requesterName || 'Viewer',
      trailerId,
      title,
      type: requestType,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    store.requests.unshift(entry);
    saveStore(store);
    res.status(201).json({ request: entry });
  });

  // Public YouTube Data API v3 search with strict Full Movie / Full Episode filtering
  app.get('/api/youtube/search', async (req, res) => {
    const query = String(req.query.q || '').trim();
    const apiKey = process.env.YOUTUBE_API_KEY || '';
    if (!query) {
      res.json({ configured: Boolean(apiKey), results: [] });
      return;
    }

    if (!apiKey) {
      res.json({ configured: false, results: [] });
      return;
    }

    try {
      const searchUrl = new URL('https://www.googleapis.com/youtube/v3/search');
      searchUrl.searchParams.set('part', 'snippet');
      searchUrl.searchParams.set('type', 'video');
      searchUrl.searchParams.set('videoDuration', 'long');
      searchUrl.searchParams.set('videoEmbeddable', 'true');
      searchUrl.searchParams.set('maxResults', '20');
      searchUrl.searchParams.set('q', `${query} Full Movie`);
      searchUrl.searchParams.set('key', apiKey);

      const searchResp = await fetch(searchUrl.toString(), { signal: AbortSignal.timeout(6000) });
      if (!searchResp.ok) {
        const msg = await searchResp.text();
        res.status(502).json({ error: `YouTube search failed: ${msg}` });
        return;
      }

      const searchData = (await searchResp.json()) as {
        items?: Array<{ id?: { videoId?: string } }>;
      };
      const ids = (searchData.items || [])
        .map((item) => item.id?.videoId)
        .filter((id): id is string => Boolean(id));

      const details = await fetchYouTubeVideosDetails(ids, apiKey);
      const filtered: MovieItem[] = [];

      for (const video of details) {
        const durationSeconds = parseIso8601Duration(video.contentDetails.duration);
        const check = classifyAndFilterYouTubeVideo({
          title: video.snippet.title,
          description: video.snippet.description,
          durationSeconds,
        });
        if (!check.valid) continue;

        const thumb =
          video.snippet.thumbnails?.maxres?.url ||
          video.snippet.thumbnails?.high?.url ||
          video.snippet.thumbnails?.medium?.url ||
          '/src/assets/images/poster_hollywood_action_1796499196891.jpg';

        filtered.push({
          id: `yt-${video.id}`,
          youtubeId: video.id,
          title:
            video.snippet.title
              .replace(/\s*[-|]\s*full\s+(movie|episode|series).*/i, '')
              .trim() || video.snippet.title,
          youtubeTitle: video.snippet.title,
          year: new Date(video.snippet.publishedAt).getFullYear() || 2024,
          durationSeconds,
          durationLabel: formatDuration(durationSeconds),
          rating: 7.5,
          genres: ['Full Feature'],
          category: 'Hollywood Action',
          description:
            video.snippet.description.slice(0, 260) ||
            'Full-length presentation via YouTube.',
          posterUrl: thumb,
          backdropUrl: thumb,
          channelTitle: video.snippet.channelTitle,
          channelId: video.snippet.channelId,
          approved: true,
          frontPage: false,
          trending: false,
          views: Number(video.statistics?.viewCount || 0),
          uploadedAt: 'YouTube',
          cast: [],
        });
      }

      res.json({ configured: true, results: filtered });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'YouTube API error';
      res.status(500).json({ error: message });
    }
  });

  // ============================================================================
  // ADMIN AUTHENTICATION (Password-only, Persistent 30-day HMAC Session)
  // ============================================================================

  app.get('/api/admin/auth-status', (req, res) => {
    const token = extractAdminTokenFromRequest(req);
    const authenticated = Boolean(token && verifyAdminToken(token));
    res.json({
      authenticated,
      requiresSecretValue: false,
      adminPasswordConfigured: Boolean(store.adminPasswordHash),
      needsPasswordSetup: canSetupInitialPassword(store.adminPasswordHash, ''),
    });
  });

  app.post('/api/admin/setup-password', (req, res) => {
    if (!canSetupInitialPassword(store.adminPasswordHash, '')) {
      res.status(403).json({ error: 'Admin password is already configured. Please sign in.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword.trim() : '';
    if (password.length < 4 || password.length > 100) {
      res.status(400).json({ error: 'Password must be 4 to 100 characters.' });
      return;
    }
    if (confirmPassword && password !== confirmPassword) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }

    store.adminPasswordHash = hashAdminPassword(password);
    saveStore(store);

    const token = issueAdminToken();
    const maxAgeMs = ADMIN_SESSION_TTL_MS;
    const isHttps = isHttpsRequest(req);

    res.cookie(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      secure: isHttps,
      sameSite: isHttps ? 'none' : 'lax',
      ...(isHttps ? { partitioned: true } : {}),
      maxAge: maxAgeMs,
      path: '/',
    } as express.CookieOptions);

    res.json({ token, expiresAt: Date.now() + maxAgeMs });
  });

  app.post('/api/admin/login', (req, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';

    if (!store.adminPasswordHash) {
      res.status(400).json({
        error: 'Admin password is not configured yet.',
      });
      return;
    }

    const passOk = verifyAdminPasswordInput({
      input: password,
      storedHash: store.adminPasswordHash,
      envPassword: '',
    });

    if (!passOk) {
      res.status(401).json({ error: 'Wrong Password' });
      return;
    }

    const token = issueAdminToken();
    const maxAgeMs = ADMIN_SESSION_TTL_MS;
    const isHttps = isHttpsRequest(req);

    res.cookie(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      secure: isHttps,
      sameSite: isHttps ? 'none' : 'lax',
      ...(isHttps ? { partitioned: true } : {}),
      maxAge: maxAgeMs,
      path: '/',
    } as express.CookieOptions);

    res.json({ token, expiresAt: Date.now() + maxAgeMs });
  });

  app.post('/api/admin/change-password', requireAdminAuth, (req, res) => {
    const nextPassword =
      typeof req.body?.newPassword === 'string' ? req.body.newPassword.trim() : '';
    if (nextPassword.length < 4 || nextPassword.length > 100) {
      res.status(400).json({ error: 'New password must be 4 to 100 characters.' });
      return;
    }
    store.adminPasswordHash = hashAdminPassword(nextPassword);
    saveStore(store);
    res.json({ ok: true });
  });

  app.post('/api/admin/logout', (req, res) => {
    const isHttps = isHttpsRequest(req);
    res.clearCookie(ADMIN_COOKIE_NAME, {
      httpOnly: true,
      secure: isHttps,
      sameSite: isHttps ? 'none' : 'lax',
      ...(isHttps ? { partitioned: true } : {}),
      path: '/',
    } as express.CookieOptions);
    res.json({ ok: true });
  });

  // Protected Admin Overview (includes Movies, Series, Admin Trailers, Feedback, Requests, Ads)
  app.get('/api/admin/overview', requireAdminAuth, (_req, res) => {
    res.json({
      stats: computeAdminStats(store),
      movies: store.movies,
      series: store.series,
      trailers: store.trailers,
      feedback: store.feedback,
      requests: store.requests,
      channels: store.channels,
      localAds: store.localAds,
      adConfig: store.adConfig,
      youtubeApiConfigured: Boolean(process.env.YOUTUBE_API_KEY),
      tmdbApiConfigured: Boolean(process.env.TMDB_API_KEY),
    });
  });

  // Protected: Import YouTube Channel via YouTube Data API v3 + TMDB Auto-Cast
  app.post('/api/admin/import-channel', requireAdminAuth, async (req, res) => {
    const channelInput = String(req.body?.channelInput || '').trim();
    const category: Exclude<CategoryKey, 'All'> = isValidCategory(req.body?.category)
      ? req.body.category
      : 'Hollywood Action';

    const identifier = extractYouTubeChannelIdentifier(channelInput);
    if (!identifier) {
      res.status(400).json({ error: 'Enter a valid YouTube Channel ID (UC...) or @handle URL.' });
      return;
    }

    const apiKey = (process.env.YOUTUBE_API_KEY || '').trim();
    if (!apiKey) {
      res.status(400).json({
        error:
          'YOUTUBE_API_KEY is not configured in server Secrets. Add YOUTUBE_API_KEY in AI Studio Secrets to auto-import channels.',
      });
      return;
    }

    try {
      const chUrl = new URL('https://www.googleapis.com/youtube/v3/channels');
      chUrl.searchParams.set('part', 'snippet,contentDetails');
      if (identifier.type === 'id') {
        chUrl.searchParams.set('id', identifier.value);
      } else {
        chUrl.searchParams.set('forHandle', identifier.value);
      }
      chUrl.searchParams.set('key', apiKey);

      const chResp = await fetch(chUrl.toString(), { signal: AbortSignal.timeout(6000) });
      if (!chResp.ok) {
        const text = await chResp.text();
        res.status(502).json({ error: `YouTube channels API failed: ${text}` });
        return;
      }

      const chJson = (await chResp.json()) as {
        items?: Array<{
          id: string;
          snippet: { title: string };
          contentDetails: { relatedPlaylists: { uploads: string } };
        }>;
      };
      const channel = chJson.items?.[0];
      if (!channel) {
        res.status(404).json({ error: 'YouTube channel not found.' });
        return;
      }

      const uploadsPlaylistId = channel.contentDetails.relatedPlaylists.uploads;
      const plUrl = new URL('https://www.googleapis.com/youtube/v3/playlistItems');
      plUrl.searchParams.set('part', 'contentDetails');
      plUrl.searchParams.set('playlistId', uploadsPlaylistId);
      plUrl.searchParams.set('maxResults', '25');
      plUrl.searchParams.set('key', apiKey);

      const plResp = await fetch(plUrl.toString(), { signal: AbortSignal.timeout(6000) });
      if (!plResp.ok) {
        const text = await plResp.text();
        res.status(502).json({ error: `YouTube playlistItems API failed: ${text}` });
        return;
      }

      const plJson = (await plResp.json()) as {
        items?: Array<{ contentDetails?: { videoId?: string } }>;
      };
      const videoIds = (plJson.items || [])
        .map((item) => item.contentDetails?.videoId)
        .filter((id): id is string => Boolean(id));

      const details = await fetchYouTubeVideosDetails(videoIds, apiKey);
      let importedCount = 0;

      for (const video of details) {
        const durationSeconds = parseIso8601Duration(video.contentDetails.duration);
        const check = classifyAndFilterYouTubeVideo({
          title: video.snippet.title,
          description: video.snippet.description,
          durationSeconds,
        });
        if (!check.valid) continue;

        const alreadyExists = store.movies.some((m) => m.youtubeId === video.id);
        if (alreadyExists) continue;

        const cleanTitle =
          video.snippet.title
            .replace(/\s*[-|]\s*full\s+(movie|episode|series).*/i, '')
            .trim() || video.snippet.title;

        const tmdb = await fetchTmdbCastAndDetails(cleanTitle, 'movie');
        const thumb =
          tmdb.posterUrl ||
          video.snippet.thumbnails?.maxres?.url ||
          video.snippet.thumbnails?.high?.url ||
          '/src/assets/images/poster_hollywood_action_1796499196891.jpg';

        store.movies.unshift({
          id: `mov-${crypto.randomUUID().slice(0, 8)}`,
          youtubeId: video.id,
          trailerYoutubeId: tmdb.trailerYoutubeId || undefined,
          tmdbId: tmdb.tmdbId || undefined,
          title: cleanTitle,
          youtubeTitle: video.snippet.title,
          year: tmdb.year || new Date(video.snippet.publishedAt).getFullYear() || 2024,
          durationSeconds,
          durationLabel: formatDuration(durationSeconds),
          rating: 7.5,
          genres: [category.split(' ')[0]],
          category,
          description:
            tmdb.overview ||
            video.snippet.description.slice(0, 260) ||
            'Imported via YouTube Data API v3.',
          posterUrl: thumb,
          backdropUrl: tmdb.backdropUrl || thumb,
          channelTitle: 'StreamWilly',
          channelId: channel.id,
          approved: false,
          frontPage: false,
          trending: false,
          views: Number(video.statistics?.viewCount || 0),
          uploadedAt: 'Just now',
          cast: tmdb.cast,
        });
        importedCount += 1;
      }

      store.channels.unshift({
        id: `ch-${crypto.randomUUID().slice(0, 8)}`,
        channelId: channel.id,
        title: channel.snippet.title,
        importedCount,
        addedAt: new Date().toISOString(),
      });
      saveStore(store);

      res.json({
        channelTitle: channel.snippet.title,
        importedCount,
        scannedCount: details.length,
        movies: store.movies,
        channels: store.channels,
        stats: computeAdminStats(store),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Channel import failed';
      res.status(500).json({ error: message });
    }
  });

  // Protected: Add Movie (Option 1: Uploaded Video OR Option 2: YouTube Link / TMDB ID)
  app.post('/api/admin/movies', requireAdminAuth, async (req, res) => {
    const rawTitle = String(req.body?.title || '').trim();
    const youtubeInput = String(req.body?.youtubeUrl || '').trim();
    const rawTmdbInput = String(req.body?.tmdbId || '').trim();
    const parsedTmdbId = extractTmdbIdFromInput(rawTmdbInput);
    const rawVideoUrl = String(req.body?.videoUrl || req.body?.video_url || '').trim();
    const hasUploadedVideo = isSafeLocalVideoUrl(rawVideoUrl);
    const rawPosterUrl = String(req.body?.posterUrl || req.body?.poster_url || '').trim();
    const hasUploadedPoster = isSafePosterImageUrl(rawPosterUrl);
    const requestedVideoType: VideoSourceType =
      hasUploadedVideo || req.body?.videoType === 'upload' ? 'upload' : 'youtube';

    let youtubeId = youtubeInput ? extractYouTubeVideoId(youtubeInput) || '' : '';

    const rawMovieCat: unknown = req.body?.category;
    const category: Exclude<CategoryKey, 'All'> = isValidCategory(rawMovieCat)
      ? rawMovieCat
      : 'Hollywood Action';
    const rawDurationMins = Number(req.body?.durationMinutes || 0);
    const rawYear = Number(req.body?.year || 0);
    const rawDescription = String(req.body?.description || '').trim();

    if (!rawTitle && !parsedTmdbId) {
      res.status(400).json({ error: 'Movie Title or TMDB ID is required.' });
      return;
    }
    if (!hasUploadedVideo && !youtubeId && !parsedTmdbId) {
      res.status(400).json({
        error: 'Upload a video file OR paste a valid YouTube Link / TMDB ID.',
      });
      return;
    }

    const cleanInputTitle =
      rawTitle.replace(/\s*[-|]\s*full\s+movie.*/i, '').trim() || rawTitle;

    const tmdb = parsedTmdbId
      ? await fetchTmdbById(parsedTmdbId, 'movie')
      : await fetchTmdbCastAndDetails(cleanInputTitle, 'movie');

    const cleanTitle = cleanInputTitle || tmdb.title || 'Untitled Movie';
    if (!hasUploadedVideo && !youtubeId && tmdb.trailerYoutubeId) {
      youtubeId = tmdb.trailerYoutubeId;
    }

    // Optional YouTube API metadata lookup when duration is omitted
    let durationSeconds = rawDurationMins > 0 ? Math.round(rawDurationMins * 60) : 5700;
    let ytThumb: string | null = null;
    let ytDesc: string | null = null;
    const ytKey = (process.env.YOUTUBE_API_KEY || '').trim();
    if (ytKey && youtubeId) {
      try {
        const details = await fetchYouTubeVideosDetails([youtubeId], ytKey);
        const first = details[0];
        if (first) {
          const parsedSec = parseIso8601Duration(first.contentDetails.duration);
          if (parsedSec > 0 && rawDurationMins <= 0) {
            durationSeconds = parsedSec;
          }
          ytThumb =
            first.snippet.thumbnails?.maxres?.url ||
            first.snippet.thumbnails?.high?.url ||
            null;
          ytDesc = first.snippet.description?.slice(0, 260) || null;
        }
      } catch {
        // continue gracefully
      }
    }

    const youtubeTitle = /full\s+movie/i.test(cleanTitle)
      ? cleanTitle
      : `${cleanTitle} - Full Movie`;
    if (rawDurationMins > 0 && !hasUploadedVideo && youtubeId && !parsedTmdbId) {
      const check = classifyAndFilterYouTubeVideo({
        title: youtubeTitle,
        description: rawDescription,
        durationSeconds,
      });
      if (!check.valid || check.kind !== 'movie') {
        res.status(400).json({
          error:
            check.reason ||
            'Movies must exceed 40 minutes and exclude trailers/clips/shorts.',
        });
        return;
      }
    }

    const posterByCategory: Record<Exclude<CategoryKey, 'All'>, string> = {
      'Hollywood Action': '/src/assets/images/poster_hollywood_action_1796499196891.jpg',
      Nollywood: '/src/assets/images/poster_nollywood_drama_1796499197675.jpg',
      Bollywood: '/src/assets/images/poster_bollywood_action_1796499197998.jpg',
      'Kenyan Movies': '/src/assets/images/poster_kenyan_thriller_1796499198424.jpg',
    };

    const resolvedYear =
      rawYear >= 1950 && rawYear <= 2035 ? rawYear : tmdb.year || 2025;

    const newMovie: MovieItem = {
      id: `mov-${crypto.randomUUID().slice(0, 8)}`,
      youtubeId,
      trailerYoutubeId: tmdb.trailerYoutubeId || undefined,
      videoType: hasUploadedVideo ? requestedVideoType : 'youtube',
      videoUrl: hasUploadedVideo ? rawVideoUrl : undefined,
      tmdbId: tmdb.tmdbId || parsedTmdbId || undefined,
      title: cleanTitle,
      youtubeTitle,
      year: resolvedYear,
      durationSeconds,
      durationLabel: formatDuration(durationSeconds),
      rating: tmdb.rating || 7.8,
      genres: tmdb.genres.length > 0 ? tmdb.genres : [category.split(' ')[0]],
      category,
      description:
        rawDescription ||
        tmdb.overview ||
        ytDesc ||
        'Full-length feature presentation.',
      posterUrl:
        (hasUploadedPoster ? rawPosterUrl : '') ||
        tmdb.posterUrl ||
        ytThumb ||
        posterByCategory[category],
      backdropUrl:
        tmdb.backdropUrl ||
        (hasUploadedPoster ? rawPosterUrl : '') ||
        tmdb.posterUrl ||
        ytThumb ||
        posterByCategory[category],
      channelTitle: 'StreamWilly',
      approved: true,
      frontPage: req.body?.frontPage !== false,
      trending: true,
      views: 0,
      uploadedAt: 'Just now',
      cast: tmdb.cast,
    };

    store.movies.unshift(newMovie);
    saveStore(store);
    res.status(201).json({ movie: newMovie, stats: computeAdminStats(store) });
  });

  // Protected: Approve, toggle Front Page
  app.patch('/api/admin/movies/:id', requireAdminAuth, (req, res) => {
    const movie = store.movies.find((m) => m.id === req.params.id);
    if (!movie) {
      res.status(404).json({ error: 'Movie not found' });
      return;
    }
    if (typeof req.body?.approved === 'boolean') {
      movie.approved = req.body.approved;
    }
    if (typeof req.body?.frontPage === 'boolean') {
      movie.frontPage = req.body.frontPage;
    }
    saveStore(store);
    res.json({ movie, stats: computeAdminStats(store) });
  });

  app.delete('/api/admin/movies/:id', requireAdminAuth, (req, res) => {
    const before = store.movies.length;
    store.movies = store.movies.filter((m) => m.id !== req.params.id);
    if (store.movies.length === before) {
      res.status(404).json({ error: 'Movie not found' });
      return;
    }
    saveStore(store);
    res.json({ deletedId: req.params.id, stats: computeAdminStats(store) });
  });

  // Protected: Create Series (Option 1: Uploaded Ep 1 OR Option 2: YouTube Link / TMDB ID)
  app.post('/api/admin/series', requireAdminAuth, async (req, res) => {
    const rawTitle = String(req.body?.title || '').trim();
    const youtubeInput = String(req.body?.youtubeUrl || '').trim();
    const rawTmdbInput = String(req.body?.tmdbId || '').trim();
    const parsedTmdbId = extractTmdbIdFromInput(rawTmdbInput);
    const rawVideoUrl = String(req.body?.videoUrl || '').trim();
    const hasUploadedVideo = isSafeLocalVideoUrl(rawVideoUrl);
    let youtubeId = youtubeInput ? extractYouTubeVideoId(youtubeInput) : null;
    const rawYear = Number(req.body?.year || 0);
    const rawSeriesCat: unknown = req.body?.category;
    const category: Exclude<CategoryKey, 'All'> = isValidCategory(rawSeriesCat)
      ? rawSeriesCat
      : 'Hollywood Action';
    const rawDescription = String(req.body?.description || '').trim();
    const genresInput = String(req.body?.genres || '');

    if (!rawTitle && !parsedTmdbId) {
      res.status(400).json({ error: 'Series Title or TMDB ID is required.' });
      return;
    }
    if (youtubeInput && !youtubeId) {
      res.status(400).json({ error: 'Enter a valid YouTube Link or Video ID.' });
      return;
    }

    const tmdb = parsedTmdbId
      ? await fetchTmdbById(parsedTmdbId, 'tv')
      : await fetchTmdbCastAndDetails(rawTitle, 'tv');

    const resolvedTitle = rawTitle || tmdb.title || 'Untitled Series';
    if (!hasUploadedVideo && !youtubeId && tmdb.trailerYoutubeId) {
      youtubeId = tmdb.trailerYoutubeId;
    }

    const posterByCategory: Record<Exclude<CategoryKey, 'All'>, string> = {
      'Hollywood Action': '/src/assets/images/series_nightbound_1796499196494.jpg',
      Nollywood: '/src/assets/images/poster_nollywood_drama_1796499197675.jpg',
      Bollywood: '/src/assets/images/poster_bollywood_action_1796499197998.jpg',
      'Kenyan Movies': '/src/assets/images/poster_kenyan_thriller_1796499198424.jpg',
    };

    const rawPosterUrl = String(req.body?.posterUrl || req.body?.poster_url || '').trim();
    const hasUploadedPoster = isSafePosterImageUrl(rawPosterUrl);
    const backdrop =
      tmdb.backdropUrl ||
      (hasUploadedPoster ? rawPosterUrl : '') ||
      tmdb.posterUrl ||
      posterByCategory[category];
    const poster =
      (hasUploadedPoster ? rawPosterUrl : '') ||
      tmdb.posterUrl ||
      posterByCategory[category];
    const resolvedYear =
      rawYear >= 1950 && rawYear <= 2035 ? rawYear : tmdb.year || 2025;

    const initialEpisodes: Episode[] =
      hasUploadedVideo || youtubeId
        ? [
            {
              id: `ep-${crypto.randomUUID().slice(0, 8)}`,
              episodeNumber: 1,
              title: 'Episode 1',
              youtubeId: youtubeId || '',
              videoType: hasUploadedVideo ? 'upload' : 'youtube',
              videoUrl: hasUploadedVideo ? rawVideoUrl : undefined,
              durationSeconds: 2700,
              durationLabel: '45m',
              description:
                rawDescription || tmdb.overview || 'Season 1 premiere episode.',
              thumbnailUrl: backdrop,
            },
          ]
        : [];

    const parsedGenres = genresInput
      ? genresInput
          .split(',')
          .map((g) => g.trim())
          .filter(Boolean)
      : tmdb.genres.length > 0
        ? tmdb.genres
        : ['Thriller', 'Drama'];

    const newSeries: SeriesItem = {
      id: `ser-${crypto.randomUUID().slice(0, 8)}`,
      tmdbId: tmdb.tmdbId || parsedTmdbId || undefined,
      trailerYoutubeId: tmdb.trailerYoutubeId || undefined,
      title: resolvedTitle.toUpperCase(),
      year: resolvedYear,
      rating: tmdb.rating || 8.0,
      maturityRating: '16+',
      genres: parsedGenres,
      category,
      description: rawDescription || tmdb.overview || 'Full-length episodic series.',
      posterUrl: poster,
      backdropUrl: backdrop,
      approved: true,
      frontPage: true,
      views: 0,
      cast: tmdb.cast,
      seasons: [{ seasonNumber: 1, episodes: initialEpisodes }],
    };

    store.series.unshift(newSeries);
    saveStore(store);
    res.status(201).json({ series: newSeries, stats: computeAdminStats(store) });
  });

  app.post('/api/admin/series/:id/episodes', requireAdminAuth, (req, res) => {
    const target = store.series.find((s) => s.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Series not found' });
      return;
    }

    const seasonNumber = Math.max(1, Number(req.body?.seasonNumber || 1));
    const episodeNumber = Math.max(1, Number(req.body?.episodeNumber || 1));
    const title = String(req.body?.title || '').trim() || `Episode ${episodeNumber}`;
    const youtubeId = extractYouTubeVideoId(String(req.body?.youtubeUrl || '')) || '';
    const rawVideoUrl = String(req.body?.videoUrl || '').trim();
    const hasUploadedVideo = isSafeLocalVideoUrl(rawVideoUrl);
    const rawDurationMins = Number(req.body?.durationMinutes || 0);
    const durationMinutes = rawDurationMins > 0 ? rawDurationMins : 45;
    const description = String(req.body?.description || '').trim();

    if (!hasUploadedVideo && !youtubeId) {
      res.status(400).json({ error: 'Upload a video file or provide a valid YouTube link.' });
      return;
    }

    const durationSeconds = Math.round(durationMinutes * 60);
    if (rawDurationMins > 0 && !hasUploadedVideo && youtubeId) {
      const check = classifyAndFilterYouTubeVideo({
        title: /full\s+(episode|series)/i.test(title) ? title : `${title} Full Episode`,
        description,
        durationSeconds,
      });
      if (!check.valid) {
        res.status(400).json({
          error:
            check.reason ||
            'Series episodes must exceed 20 minutes and exclude trailers/clips/shorts.',
        });
        return;
      }
    }

    let season = target.seasons.find((s) => s.seasonNumber === seasonNumber);
    if (!season) {
      season = { seasonNumber, episodes: [] };
      target.seasons.push(season);
      target.seasons.sort((a, b) => a.seasonNumber - b.seasonNumber);
    }

    const episode: Episode = {
      id: `ep-${crypto.randomUUID().slice(0, 8)}`,
      episodeNumber,
      title,
      youtubeId,
      videoType: hasUploadedVideo ? 'upload' : 'youtube',
      videoUrl: hasUploadedVideo ? rawVideoUrl : undefined,
      durationSeconds,
      durationLabel: formatDuration(durationSeconds),
      description: description || 'Full episode presentation.',
      thumbnailUrl: target.backdropUrl,
    };

    season.episodes.push(episode);
    season.episodes.sort((a, b) => a.episodeNumber - b.episodeNumber);
    saveStore(store);

    res.status(201).json({ series: target });
  });

  app.delete('/api/admin/series/:id', requireAdminAuth, (req, res) => {
    const before = store.series.length;
    store.series = store.series.filter((s) => s.id !== req.params.id);
    if (store.series.length === before) {
      res.status(404).json({ error: 'Series not found' });
      return;
    }
    saveStore(store);
    res.json({ deletedId: req.params.id, stats: computeAdminStats(store) });
  });

  // ============================================================================
  // ADMIN-ONLY FUNZONE TRAILERS MANAGEMENT (Upload OR YouTube / TMDB)
  // ============================================================================

  app.post('/api/admin/trailers', requireAdminAuth, async (req, res) => {
    const rawTitle = String(req.body?.title || '').trim();
    const youtubeInput = String(req.body?.youtubeUrl || '').trim();
    const rawTmdbInput = String(req.body?.tmdbId || '').trim();
    const parsedTmdbId = extractTmdbIdFromInput(rawTmdbInput);
    const rawVideoUrl = String(req.body?.videoUrl || '').trim();
    const hasUploadedVideo = isSafeLocalVideoUrl(rawVideoUrl);

    let youtubeId = youtubeInput ? extractYouTubeVideoId(youtubeInput) || '' : '';
    const rawCat: unknown = req.body?.category;
    const category: Exclude<CategoryKey, 'All'> = isValidCategory(rawCat)
      ? rawCat
      : 'Hollywood Action';
    const year = Number(req.body?.year || 2025);
    const description = String(req.body?.description || '').trim();

    if (!rawTitle && !parsedTmdbId) {
      res.status(400).json({ error: 'Trailer Title or TMDB ID is required.' });
      return;
    }

    const tmdb = parsedTmdbId ? await fetchTmdbById(parsedTmdbId, 'movie') : null;
    if (!hasUploadedVideo && !youtubeId && tmdb?.trailerYoutubeId) {
      youtubeId = tmdb.trailerYoutubeId;
    }

    if (!hasUploadedVideo && !youtubeId) {
      res.status(400).json({
        error: 'Upload a trailer video OR paste a valid YouTube Link / TMDB ID.',
      });
      return;
    }

    const posterByCategory: Record<Exclude<CategoryKey, 'All'>, string> = {
      'Hollywood Action': '/src/assets/images/hero_black_ops_1796499196128.jpg',
      Nollywood: '/src/assets/images/poster_nollywood_drama_1796499197675.jpg',
      Bollywood: '/src/assets/images/poster_bollywood_action_1796499197998.jpg',
      'Kenyan Movies': '/src/assets/images/poster_kenyan_thriller_1796499198424.jpg',
    };

    const rawPosterUrl = String(req.body?.posterUrl || req.body?.poster_url || '').trim();
    const hasUploadedPoster = isSafePosterImageUrl(rawPosterUrl);
    const trailer: AdminTrailer = {
      id: `trl-${crypto.randomUUID().slice(0, 8)}`,
      title: rawTitle || `${tmdb?.title || 'Spotlight'} — Official Trailer`,
      youtubeId,
      videoType: hasUploadedVideo ? 'upload' : 'youtube',
      videoUrl: hasUploadedVideo ? rawVideoUrl : undefined,
      category,
      year: year >= 1950 && year <= 2035 ? year : tmdb?.year || 2025,
      description:
        description || tmdb?.overview || 'Official trailer spotlight on StreamWilly FunZone.',
      posterUrl:
        (hasUploadedPoster ? rawPosterUrl : '') ||
        tmdb?.backdropUrl ||
        tmdb?.posterUrl ||
        (youtubeId
          ? `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`
          : posterByCategory[category]),
      createdAt: new Date().toISOString(),
    };

    store.trailers.unshift(trailer);
    saveStore(store);
    res.status(201).json({
      trailer,
      trailers: store.trailers,
      stats: computeAdminStats(store),
    });
  });

  app.delete('/api/admin/trailers/:id', requireAdminAuth, (req, res) => {
    const before = store.trailers.length;
    store.trailers = store.trailers.filter((t) => t.id !== req.params.id);
    if (store.trailers.length === before) {
      res.status(404).json({ error: 'Trailer not found' });
      return;
    }
    saveStore(store);
    res.json({
      deletedId: req.params.id,
      trailers: store.trailers,
      stats: computeAdminStats(store),
    });
  });

  // ============================================================================
  // ADMIN REQUESTS & FEEDBACK MANAGEMENT
  // ============================================================================

  app.patch('/api/admin/requests/:id', requireAdminAuth, (req, res) => {
    const item = store.requests.find((r) => r.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Request not found' });
      return;
    }
    item.status = req.body?.status === 'fulfilled' ? 'fulfilled' : 'pending';
    saveStore(store);
    res.json({ request: item, requests: store.requests, stats: computeAdminStats(store) });
  });

  app.delete('/api/admin/requests/:id', requireAdminAuth, (req, res) => {
    store.requests = store.requests.filter((r) => r.id !== req.params.id);
    saveStore(store);
    res.json({ requests: store.requests, stats: computeAdminStats(store) });
  });

  app.patch('/api/admin/feedback/:id', requireAdminAuth, (req, res) => {
    const item = store.feedback.find((f) => f.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Feedback not found' });
      return;
    }
    item.status = req.body?.status === 'reviewed' ? 'reviewed' : 'open';
    saveStore(store);
    res.json({ item, feedback: store.feedback, stats: computeAdminStats(store) });
  });

  app.delete('/api/admin/feedback/:id', requireAdminAuth, (req, res) => {
    store.feedback = store.feedback.filter((f) => f.id !== req.params.id);
    saveStore(store);
    res.json({ feedback: store.feedback, stats: computeAdminStats(store) });
  });

  // Protected: Manage Local Business Ads
  app.post('/api/admin/local-ads', requireAdminAuth, (req, res) => {
    const businessName = String(req.body?.businessName || '').trim();
    const tagline = String(req.body?.tagline || '').trim();
    const linkUrl = String(req.body?.linkUrl || '').trim();
    const position = req.body?.position === 'in_feed' ? 'in_feed' : 'top_home';
    const imageInput = String(req.body?.imageData || req.body?.imageUrl || '').trim();

    if (!businessName || !linkUrl || !imageInput) {
      res
        .status(400)
        .json({ error: 'Business name, destination link, and banner image are required.' });
      return;
    }
    if (!isSafeHttpUrl(linkUrl)) {
      res.status(400).json({ error: 'Destination link must start with https:// or http://' });
      return;
    }

    let finalImageUrl: string | null = null;
    if (imageInput.startsWith('data:image/')) {
      finalImageUrl = saveBase64Upload(imageInput);
    } else if (isSafeHttpUrl(imageInput) || imageInput.startsWith('/src/assets/images/')) {
      finalImageUrl = imageInput;
    }

    if (!finalImageUrl) {
      res.status(400).json({
        error: 'Provide a valid PNG/JPG/WebP image upload (max 2MB) or https:// image URL.',
      });
      return;
    }

    const newAd: LocalAd = {
      id: `ad-${crypto.randomUUID().slice(0, 8)}`,
      businessName,
      tagline: tagline || 'Local Partner Spotlight',
      imageUrl: finalImageUrl,
      linkUrl,
      position,
      active: true,
      createdAt: new Date().toISOString(),
    };

    store.localAds.unshift(newAd);
    saveStore(store);
    res.status(201).json({ localAd: newAd, localAds: store.localAds });
  });

  app.patch('/api/admin/local-ads/:id', requireAdminAuth, (req, res) => {
    const ad = store.localAds.find((item) => item.id === req.params.id);
    if (!ad) {
      res.status(404).json({ error: 'Local ad not found' });
      return;
    }
    if (typeof req.body?.active === 'boolean') {
      ad.active = req.body.active;
    }
    saveStore(store);
    res.json({ localAd: ad, localAds: store.localAds });
  });

  app.delete('/api/admin/local-ads/:id', requireAdminAuth, (req, res) => {
    store.localAds = store.localAds.filter((item) => item.id !== req.params.id);
    saveStore(store);
    res.json({ deletedId: req.params.id, localAds: store.localAds });
  });

  // Protected: Toggle Ads ON/OFF and update AdMob IDs
  app.patch('/api/admin/ad-config', requireAdminAuth, (req, res) => {
    if (typeof req.body?.adsEnabled === 'boolean') {
      store.adConfig.adsEnabled = req.body.adsEnabled;
    }
    if (typeof req.body?.bannerUnitId === 'string' && req.body.bannerUnitId.trim()) {
      store.adConfig.bannerUnitId = req.body.bannerUnitId.trim();
    }
    if (
      typeof req.body?.interstitialUnitId === 'string' &&
      req.body.interstitialUnitId.trim()
    ) {
      store.adConfig.interstitialUnitId = req.body.interstitialUnitId.trim();
    }
    if (typeof req.body?.nativeUnitId === 'string' && req.body.nativeUnitId.trim()) {
      store.adConfig.nativeUnitId = req.body.nativeUnitId.trim();
    }
    saveStore(store);
    res.json({ adConfig: store.adConfig });
  });

  // ADMIN ONLY: Download full source code archive (.zip) excluding secrets and runtime build artifacts
  app.get('/api/download-zip', requireAdminAuth, async (_req, res) => {
    try {
      const rootDir = path.resolve(process.cwd());
      const zip = new JSZip();
      const excludedDirs = new Set([
        'node_modules',
        'dist',
        '.git',
        '.playwright-cli',
        'data',
        'uploads',
      ]);
      const excludedFiles = new Set(['.env', '.DS_Store']);

      const walkAndAdd = (currentDir: string) => {
        const entries = fs.readdirSync(currentDir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.resolve(currentDir, entry.name);
          if (!fullPath.startsWith(rootDir + path.sep)) continue;

          if (entry.isDirectory()) {
            if (excludedDirs.has(entry.name)) continue;
            walkAndAdd(fullPath);
          } else if (entry.isFile()) {
            if (excludedFiles.has(entry.name)) continue;
            const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');
            zip.file(relPath, fs.readFileSync(fullPath));
          }
        }
      };

      walkAndAdd(rootDir);
      const buffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="streamwilly-app.zip"'
      );
      res.send(buffer);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to build ZIP archive';
      res.status(500).json({ error: msg });
    }
  });

  // Vite dev middleware or static production build
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`StreamWilly server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
