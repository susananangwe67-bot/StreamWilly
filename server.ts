import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import JSZip from 'jszip';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  computeAdminDashboardV2,
  computeAdminStats,
  loadStore,
  saveStore,
  syncVaultToRuntimeEnv,
  type PersistentStore,
} from './src/server/store';
import {
  buildLiveVisitorsPayload,
  performAutoCleanNow,
  recordVisitEnter,
  recordVisitHeartbeat,
  recordVisitLeave,
  startVisitorCleanupScheduler,
} from './src/server/liveVisitors';
import { sanitizeRetentionDays } from './src/utils/liveVisitors';
import {
  generateSixDigitCode,
  hashUserPassword,
  isCodeValid,
  isValidEmail,
  issueUserToken,
  normalizeEmail,
  OTP_EXPIRY_MS,
  toPublicUser,
  USER_COOKIE_NAME,
  USER_SESSION_TTL_MS,
  verifyUserPassword,
  verifyUserToken,
  type StoredUserAccount,
} from './src/server/userAuth';
import {
  clearTmdbCaches,
  enrichMoviesWithUniqueTmdbPosters,
  extractTmdbIdFromInput,
  fetchTmdbById,
  fetchTmdbCastAndDetails,
  fetchTmdbCuratedFunZoneTrailers,
  fetchTmdbFunZoneTrailers,
  fetchTmdbTrendingCatalog,
  lookupTmdbWithDiagnostics,
  searchTmdbTitles,
  testTmdbConnection,
} from './src/server/tmdb';
import type {
  AdminTrailer,
  AgeRating,
  CategoryKey,
  EngagementTargetType,
  Episode,
  FeedbackCategory,
  FeedbackEntry,
  LiveChatMessage,
  LiveGiftEvent,
  LiveGiftKey,
  LiveGuestSlot,
  LiveRoomItem,
  LocalAd,
  MovieItem,
  MovieRequestEntry,
  ReportReason,
  SeriesItem,
  TitleComment,
  UserLiveStats,
  VideoSourceType,
  ViewRecord,
  ViewerProfile,
  WatchProgressItem,
} from './src/types/streamwilly';
import {
  buildJitsiEmbedUrl,
  canUserGoLive,
  clampLiveGuests,
  createJitsiRoomName,
  getLiveGiftMeta,
  MAX_LIVE_GUESTS,
  sanitizeLiveUsername,
} from './src/utils/liveStream';
import {
  buildAdClickHref,
  isLocalAdExpired,
} from './src/utils/adsEngine';
import { EMPTY_ADMIN_VAULT, normalizeAdminVault } from './src/utils/adminVault';
import {
  DEFAULT_HERO_BANNER_CONFIG,
  sanitizeHeroBannerConfig,
} from './src/utils/frontPageSelection';
import { mapTmdbGenresToCategory } from './src/utils/tmdbLookup';
import {
  SUPABASE_ANALYTICS_SQL,
  buildAdminAnalyticsPayload,
  type AnalyticsProfileRow,
} from './src/utils/adminAnalytics';
import { sendResetCode, sendVerificationCode } from './src/utils/email';
import { checkContentSafety } from './src/utils/safetyFilter';
import { sanitizeStreamWillySettings } from './src/utils/settings';
import {
  inferLegalSourceFromMetadata,
  isLegalFunZoneCandidate,
  normalizeLegalMatchTitle,
} from './src/utils/legalFunZone';
import { partitionFunZoneTrailers } from './src/utils/trailerPartition';
import { resolvePosterUrl } from './src/utils/posterFallback';
import {
  deleteMovieFromSupabase,
  fetchVaultKeyFromSupabase,
  upsertVaultKeyToSupabase,
  fetchAdminAnalyticsFromSupabase,
  fetchMoviesFromSupabase,
  insertMovieToSupabase,
  recordViewToSupabase,
  syncCuratedFunZoneToSupabase,
  upsertProfileToSupabase,
} from './src/utils/supabaseClient';
import {
  buildYouTubeWatchUrl,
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
const UPLOADS_ADS_DIR = path.join(UPLOADS_DIR, 'ads');
const MAX_VIDEO_UPLOAD_BYTES = 250 * 1024 * 1024;

for (const dir of [UPLOADS_DIR, UPLOADS_MOVIES_DIR, UPLOADS_FUNZONE_DIR, UPLOADS_ADS_DIR]) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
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
  next();
}

function extractUserTokenFromRequest(req: Request): string {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token && verifyUserToken(token, SESSION_SECRET)) {
      return token;
    }
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[USER_COOKIE_NAME] || '';
}

function getAuthenticatedUser(req: Request): StoredUserAccount | null {
  const token = extractUserTokenFromRequest(req);
  if (!token) return null;
  const userId = verifyUserToken(token, SESSION_SECRET);
  if (!userId) return null;
  return store.users.find((u) => u.id === userId) || null;
}

function requireUserAuth(req: Request, res: Response, next: NextFunction): void {
  if (
    req.method !== 'GET' &&
    req.method !== 'HEAD' &&
    !req.headers.authorization &&
    !isSameOriginMutation(req)
  ) {
    res.status(403).json({ error: 'Cross-origin request rejected.' });
    return;
  }
  const user = getAuthenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  (req as Request & { authUser?: StoredUserAccount }).authUser = user;
  next();
}

function setUserSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = isHttpsRequest(req);
  res.cookie(USER_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    ...(isHttps ? { partitioned: true } : {}),
    maxAge: USER_SESSION_TTL_MS,
    path: '/',
  } as express.CookieOptions);
}

function clearUserSessionCookie(req: Request, res: Response): void {
  const isHttps = isHttpsRequest(req);
  res.clearCookie(USER_COOKIE_NAME, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    ...(isHttps ? { partitioned: true } : {}),
    path: '/',
  } as express.CookieOptions);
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

function normalizeAgeRating(raw: unknown): AgeRating {
  if (raw === 'All Ages' || raw === 'PG' || raw === '13+' || raw === '18+') {
    return raw;
  }
  return '13+';
}

function normalizeGenresInput(raw: unknown, fallback: string[]): string[] {
  if (Array.isArray(raw)) {
    const clean = raw
      .map((g) => String(g || '').trim())
      .filter(Boolean)
      .slice(0, 6);
    return clean.length > 0 ? clean : fallback;
  }
  if (typeof raw === 'string' && raw.trim()) {
    const clean = raw
      .split(',')
      .map((g) => g.trim())
      .filter(Boolean)
      .slice(0, 6);
    return clean.length > 0 ? clean : fallback;
  }
  return fallback;
}

function normalizeEngagementTargetType(raw: unknown): EngagementTargetType {
  if (raw === 'series') return 'series';
  if (raw === 'trailer') return 'trailer';
  return 'movie';
}

function mergeMoviesWithSupabase(
  localMovies: MovieItem[],
  supabaseMovies: MovieItem[],
  frontPageOverrides: Record<string, boolean> = {}
): MovieItem[] {
  const byKey = new Map<string, MovieItem>();
  const normalizedLocal = localMovies.map((m) => ({
    ...m,
    posterUrl: resolvePosterUrl(m.posterUrl, m.category),
    backdropUrl: resolvePosterUrl(m.backdropUrl || m.posterUrl, m.category),
  }));

  const applyFrontPageOverride = (
    item: MovieItem,
    localMatch?: MovieItem
  ): MovieItem => {
    const override =
      frontPageOverrides[item.id] ??
      (localMatch ? frontPageOverrides[localMatch.id] : undefined);
    const resolvedFrontPage =
      typeof override === 'boolean'
        ? override
        : typeof localMatch?.frontPage === 'boolean'
          ? localMatch.frontPage
          : item.frontPage;
    return {
      ...item,
      frontPage: resolvedFrontPage,
    };
  };

  for (const sm of supabaseMovies) {
    const key = sm.title.trim().toLowerCase() || sm.id;
    const localMatch = normalizedLocal.find(
      (lm) => lm.id === sm.id || lm.title.trim().toLowerCase() === key
    );
    byKey.set(
      key,
      applyFrontPageOverride(
        {
          ...sm,
          tmdbId: sm.tmdbId || localMatch?.tmdbId,
          trailerYoutubeId: localMatch?.trailerYoutubeId || sm.trailerYoutubeId,
          cast: localMatch?.cast?.length ? localMatch.cast : sm.cast,
          views: Math.max(sm.views || 0, localMatch?.views || 0),
          youtubeId: sm.youtubeId || localMatch?.youtubeId || '',
          youtubeUrl: sm.youtubeUrl || localMatch?.youtubeUrl,
          videoUrl: sm.videoUrl || localMatch?.videoUrl,
          videoType:
            sm.videoUrl || localMatch?.videoUrl
              ? sm.youtubeId || localMatch?.youtubeId
                ? sm.videoType
                : 'upload'
              : 'youtube',
        },
        localMatch
      )
    );
  }

  for (const lm of normalizedLocal) {
    const key = lm.title.trim().toLowerCase() || lm.id;
    if (!byKey.has(key)) {
      byKey.set(key, applyFrontPageOverride(lm));
    }
  }

  return Array.from(byKey.values());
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
    /^\/uploads\/(movies|funzone|ads)\/[a-zA-Z0-9._-]+\.(mp4|webm|mov|m4v)$/i.test(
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
    const bucket: 'movies' | 'funzone' | 'ads' =
      rawBucket === 'funzone' ? 'funzone' : rawBucket === 'ads' ? 'ads' : 'movies';
    const targetDir =
      bucket === 'funzone'
        ? UPLOADS_FUNZONE_DIR
        : bucket === 'ads'
          ? UPLOADS_ADS_DIR
          : UPLOADS_MOVIES_DIR;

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

  let funZoneSupabaseSyncPromise: Promise<void> | null = null;

  // Public catalog endpoint (approved movies/series + exclusive unreleased FunZone trailers + TMDB trending)
  app.get('/api/catalog', async (req, res) => {
    const viewerId = String(req.query.viewerId || '').trim();
    const subscribersCount = store.stats.baseSubscribers + store.subscriptions.length;
    const subscribedByMe = viewerId
      ? store.subscriptions.some((s) => s.userId === viewerId)
      : false;

    let vaultTmdbKey = (store.vault?.tmdbApiKey || '').trim();
    if (!vaultTmdbKey) {
      const sbVault = await fetchVaultKeyFromSupabase('tmdb_api_key').catch(() => null);
      if (sbVault?.ok && sbVault.value) {
        vaultTmdbKey = sbVault.value;
        store.vault = normalizeAdminVault({
          ...(store.vault || EMPTY_ADMIN_VAULT),
          tmdbApiKey: vaultTmdbKey,
        });
        syncVaultToRuntimeEnv(store.vault);
      }
    }
    const envTmdbKey = (process.env.TMDB_API_KEY || '').trim();
    const effectiveTmdbKey = vaultTmdbKey || envTmdbKey;
    const tmdbKeySource: 'Vault' | 'Env' | 'Missing' = vaultTmdbKey
      ? 'Vault'
      : envTmdbKey
        ? 'Env'
        : 'Missing';
    const effectiveYtKey =
      store.vault?.youtubeApiKey || process.env.YOUTUBE_API_KEY || '';

    const localApprovedMovies = store.movies.filter((m) => m.approved);
    const sbMoviesRes = await fetchMoviesFromSupabase().catch(() => ({
      ok: false,
      movies: [] as MovieItem[],
      funZoneTrailers: [] as AdminTrailer[],
    }));
    const frontPageOverrides = store.frontPageOverrides || {};
    const mergedApprovedMovies = mergeMoviesWithSupabase(
      localApprovedMovies,
      sbMoviesRes.ok ? sbMoviesRes.movies : [],
      frontPageOverrides
    );
    const approvedMovies = await enrichMoviesWithUniqueTmdbPosters(
      mergedApprovedMovies,
      effectiveTmdbKey
    );
    const approvedSeries = store.series
      .filter((s) => s.approved)
      .map((s) =>
        typeof frontPageOverrides[s.id] === 'boolean'
          ? { ...s, frontPage: frontPageOverrides[s.id] }
          : s
      );
    const tmdbTrending = await fetchTmdbTrendingCatalog(effectiveTmdbKey);

    const inAppMovies = [...approvedMovies, ...tmdbTrending.movies];
    const inAppSeries = [...approvedSeries, ...tmdbTrending.series];
    const [tmdbFunZonePool, curatedFunZonePool] = await Promise.all([
      fetchTmdbFunZoneTrailers(inAppMovies, inAppSeries),
      fetchTmdbCuratedFunZoneTrailers(),
    ]);

    if (!funZoneSupabaseSyncPromise && curatedFunZonePool.length > 0 && effectiveTmdbKey) {
      funZoneSupabaseSyncPromise = syncCuratedFunZoneToSupabase(curatedFunZonePool)
        .then(() => {})
        .catch(() => {});
    }

    const mergedCuratedPool =
      curatedFunZonePool.length > 0
        ? curatedFunZonePool
        : sbMoviesRes.funZoneTrailers || [];

    const kidsMoviesList = approvedMovies.filter((m) => {
      const genres = Array.isArray(m.genres)
        ? m.genres.map((g) => String(g || '').trim().toLowerCase())
        : [];
      return genres.includes('kids') || String(m.category || '').trim().toLowerCase() === 'kids';
    });
    const kidsMovieIds = new Set(kidsMoviesList.map((m) => m.id));
    const kidsTmdbIds = new Set(
      kidsMoviesList.filter((m) => m.tmdbId).map((m) => Number(m.tmdbId))
    );
    const kidsTitleNorms = new Set(
      kidsMoviesList.map((m) => normalizeLegalMatchTitle(m.title)).filter(Boolean)
    );

    const funzoneTrailers = partitionFunZoneTrailers({
      tmdbFunZoneTrailers: tmdbFunZonePool,
      curatedFunZoneTrailers: mergedCuratedPool,
      adminTrailers: store.trailers,
      inAppMovies: inAppMovies.filter((m) => !kidsMovieIds.has(m.id)),
      inAppSeries,
    }).filter((trl) => {
      if (String(trl.category || '').trim().toLowerCase() === 'kids') return false;
      if (String(trl.funZoneCategory || '').trim().toLowerCase() === 'kids') return false;
      if (trl.linkedMovieId && kidsMovieIds.has(trl.linkedMovieId)) return false;
      if (trl.tmdbId && kidsTmdbIds.has(Number(trl.tmdbId))) return false;
      const trlNorm = normalizeLegalMatchTitle(
        String(trl.title || '').replace(/\s*[—\-–:]\s*(official\s*)?trailer.*$/i, '')
      );
      if (trlNorm && kidsTitleNorms.has(trlNorm)) return false;
      return true;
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

    const nowMs = Date.now();
    const activeLocalAds = store.localAds.filter(
      (ad) => ad.active && !isLocalAdExpired(ad, nowMs)
    );
    const heroBanner = store.heroBanner
      ? sanitizeHeroBannerConfig(store.heroBanner)
      : { ...DEFAULT_HERO_BANNER_CONFIG };

    res.json({
      movies: approvedMovies,
      series: approvedSeries,
      trailers: funzoneTrailers,
      tmdbTrending,
      trailerEngagement,
      localAds: activeLocalAds,
      adConfig: store.adConfig,
      heroBanner,
      frontPageBannerText:
        store.frontPageBannerText || heroBanner.bannerText || '',
      frontPagePinnedIds: heroBanner.pinnedId
        ? [heroBanner.pinnedId]
        : store.frontPagePinnedIds || [],
      frontPageIds: store.frontPageIds || [],
      frontPageOverrides: store.frontPageOverrides || {},
      youtubeApiConfigured: Boolean(effectiveYtKey),
      tmdbApiConfigured: Boolean(effectiveTmdbKey),
      tmdbKeySource,
      tmdbError: tmdbTrending.error || null,
      tmdbStatusCode: tmdbTrending.statusCode ?? null,
      subscribersCount,
      subscribedByMe,
    });
  });

  // TMDB Trending & On-Demand Playable Trailer / Cast Resolution
  app.get('/api/tmdb/trending', async (_req, res) => {
    const effectiveTmdbKey =
      store.vault?.tmdbApiKey || process.env.TMDB_API_KEY || '';
    const trending = await fetchTmdbTrendingCatalog(effectiveTmdbKey);
    res.json({
      configured: Boolean(effectiveTmdbKey),
      movies: trending.movies,
      series: trending.series,
      popular: trending.popular || [],
      topRated: trending.topRated || [],
      action: trending.action || [],
      comedy: trending.comedy || [],
      error: trending.error || null,
      statusCode: trending.statusCode ?? null,
    });
  });

  app.get('/api/tmdb/play-info', async (req, res) => {
    const kind = req.query.kind === 'tv' ? 'tv' : 'movie';
    const rawTmdbId = Number(req.query.tmdbId || 0);
    const title = String(req.query.title || '').trim();
    const apiKey =
      store.vault?.tmdbApiKey || process.env.TMDB_API_KEY || '';

    const details =
      rawTmdbId > 0
        ? await fetchTmdbById(rawTmdbId, kind, apiKey)
        : title
          ? await fetchTmdbCastAndDetails(title, kind, apiKey)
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

  const handleTmdbLookupRequest = async (req: Request, res: Response) => {
    const mode = String(req.query.mode || '').trim().toLowerCase();
    const kind = req.query.kind === 'tv' ? 'tv' : 'movie';
    const rawTmdbInput = String(req.query.tmdbId || req.query.id || '').trim();
    const parsedTmdbId = extractTmdbIdFromInput(rawTmdbInput);
    const title = String(req.query.title || req.query.q || '').trim();
    const headerKey = String(req.headers['x-tmdb-key'] || '').trim();
    const queryKey = String(req.query.key || '').trim();
    let apiKey = (
      headerKey ||
      queryKey ||
      store.vault?.tmdbApiKey ||
      ''
    ).trim();
    if (!apiKey) {
      const sbVault = await fetchVaultKeyFromSupabase('tmdb_api_key').catch(() => null);
      if (sbVault?.ok && sbVault.value) {
        apiKey = sbVault.value;
      } else {
        apiKey = (process.env.TMDB_API_KEY || '').trim();
      }
    }

    if (mode === 'search') {
      const searchRes = await searchTmdbTitles(title, apiKey, 5);
      res.status(searchRes.ok ? 200 : searchRes.statusCode || 400).json({
        configured: Boolean(apiKey),
        ok: searchRes.ok,
        results: searchRes.results,
        error: searchRes.error,
      });
      return;
    }

    if (!parsedTmdbId && !title && apiKey) {
      res.status(400).json({
        configured: true,
        found: false,
        error: 'Enter a Movie Title or TMDB ID to look up.',
      });
      return;
    }

    const lookup = await lookupTmdbWithDiagnostics({
      tmdbId: parsedTmdbId,
      title,
      kind,
      apiKeyOverride: apiKey,
    });

    if (lookup.error && !lookup.found) {
      res.status(lookup.statusCode || 400).json({
        configured: !lookup.missingKey,
        found: false,
        error: lookup.error,
      });
      return;
    }

    const details = lookup.result;
    const runtimeMinutes = details.runtimeMinutes || null;
    const durationSeconds = runtimeMinutes ? runtimeMinutes * 60 : 0;

    res.json({
      configured: true,
      found: lookup.found,
      resolvedKind: lookup.resolvedKind || kind,
      tmdbId: details.tmdbId,
      title: details.title,
      posterUrl: details.posterUrl,
      backdropUrl: details.backdropUrl,
      overview: details.overview,
      year: details.year,
      rating: details.rating,
      runtimeMinutes,
      durationSeconds,
      durationLabel: formatDuration(durationSeconds),
      genres: details.genres,
      suggestedCategory: mapTmdbGenresToCategory(
        details.genres,
        details.originCountries
      ),
      trailerYoutubeId: details.trailerYoutubeId,
      cast: details.cast,
    });
  };

  // Live TMDB Metadata Lookup (/api/tmdb and /api/tmdb/lookup)
  app.get('/api/tmdb', handleTmdbLookupRequest);
  app.get('/api/tmdb/lookup', handleTmdbLookupRequest);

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

  function appendViewRecord(params: {
    movieId: string;
    userId?: string | null;
    title?: string;
    category?: string;
    posterUrl?: string;
    itemType?: 'movie' | 'series' | 'trailer';
  }): ViewRecord {
    const record: ViewRecord = {
      id: `vw-${crypto.randomUUID()}`,
      movie_id: params.movieId,
      user_id: params.userId || null,
      created_at: new Date().toISOString(),
      title: params.title,
      category: params.category,
      poster_url: params.posterUrl,
      item_type: params.itemType,
    };
    store.views.unshift(record);
    if (store.views.length > 10000) {
      store.views = store.views.slice(0, 10000);
    }
    return record;
  }

  // Track any Play view across Home, Movies, Series, and FunZone
  app.post('/api/views', (req, res) => {
    const authUser = getAuthenticatedUser(req);
    const movieId = String(req.body?.movie_id || req.body?.movieId || '').trim();
    const userId =
      authUser?.id ||
      (typeof req.body?.user_id === 'string' ? req.body.user_id.trim() : '') ||
      (typeof req.body?.userId === 'string' ? req.body.userId.trim() : '') ||
      null;

    if (!movieId) {
      res.status(400).json({ error: 'movie_id is required.' });
      return;
    }

    const rawItemType = String(req.body?.item_type || req.body?.itemType || '').trim();
    const itemType: 'movie' | 'series' | 'trailer' =
      rawItemType === 'series'
        ? 'series'
        : rawItemType === 'trailer'
          ? 'trailer'
          : 'movie';

    const matchedMovie = store.movies.find((m) => m.id === movieId);
    if (matchedMovie) {
      matchedMovie.views = (matchedMovie.views || 0) + 1;
    }
    const matchedSeries = store.series.find((s) => s.id === movieId);
    if (matchedSeries) {
      matchedSeries.views = (matchedSeries.views || 0) + 1;
    }

    const record = appendViewRecord({
      movieId,
      userId,
      title:
        typeof req.body?.title === 'string' && req.body.title.trim()
          ? req.body.title.trim().slice(0, 160)
          : matchedMovie?.title || matchedSeries?.title,
      category:
        typeof req.body?.category === 'string' && req.body.category.trim()
          ? req.body.category.trim().slice(0, 80)
          : matchedMovie?.category || matchedSeries?.category,
      posterUrl:
        typeof req.body?.poster_url === 'string' && req.body.poster_url.trim()
          ? req.body.poster_url.trim()
          : matchedMovie?.posterUrl || matchedSeries?.posterUrl,
      itemType,
    });
    saveStore(store);

    void recordViewToSupabase({
      movie_id: movieId,
      user_id: userId,
      created_at: record.created_at,
    }).catch(() => {});

    res.status(201).json({ ok: true, view: record });
  });

  // Track movie view
  app.post('/api/movies/:id/view', (req, res) => {
    const authUser = getAuthenticatedUser(req);
    const movie = store.movies.find((m) => m.id === req.params.id);
    const viewRecord = appendViewRecord({
      movieId: req.params.id,
      userId: authUser?.id || null,
      title: movie?.title,
      category: movie?.category,
      posterUrl: movie?.posterUrl,
      itemType: 'movie',
    });
    if (movie) {
      movie.views += 1;
    }
    saveStore(store);
    void recordViewToSupabase({
      movie_id: req.params.id,
      user_id: authUser?.id || null,
      created_at: viewRecord.created_at,
    }).catch(() => {});
    res.json({ views: movie ? movie.views : 1 });
  });

  // Track series view
  app.post('/api/series/:id/view', (req, res) => {
    const authUser = getAuthenticatedUser(req);
    const ser = store.series.find((s) => s.id === req.params.id);
    const viewRecord = appendViewRecord({
      movieId: req.params.id,
      userId: authUser?.id || null,
      title: ser?.title,
      category: ser?.category,
      posterUrl: ser?.posterUrl,
      itemType: 'series',
    });
    if (ser) {
      ser.views = (ser.views || 0) + 1;
    }
    saveStore(store);
    void recordViewToSupabase({
      movie_id: req.params.id,
      user_id: authUser?.id || null,
      created_at: viewRecord.created_at,
    }).catch(() => {});
    res.json({ views: ser ? ser.views : 1 });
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

  // StreamWilly Own Subtitles (.srt / .vtt)
  app.get('/api/subtitles', (req, res) => {
    const movieId = String(req.query.movieId || '').trim();
    const all = Array.isArray(store.subtitles) ? store.subtitles : [];
    const filtered = movieId ? all.filter((s) => s.movieId === movieId) : all;
    res.json({ subtitles: filtered });
  });

  app.get('/api/subtitles/:movieId', (req, res) => {
    const movieId = String(req.params.movieId || '').trim();
    const all = Array.isArray(store.subtitles) ? store.subtitles : [];
    res.json({ subtitles: all.filter((s) => s.movieId === movieId) });
  });

  app.post('/api/admin/subtitles', requireAdminAuth, (req, res) => {
    const movieId = String(req.body?.movieId || '').trim();
    const language = String(req.body?.language || 'English').trim();
    const fileName = String(req.body?.fileName || `${language}.srt`).trim();
    const srtContent = String(req.body?.srtContent || '').trim();
    const fileUrl = req.body?.fileUrl ? String(req.body.fileUrl).trim() : undefined;

    if (!movieId || !srtContent) {
      res.status(400).json({ error: 'movieId and srtContent are required.' });
      return;
    }

    if (!Array.isArray(store.subtitles)) store.subtitles = [];

    // Replace existing track for same movie + language
    store.subtitles = store.subtitles.filter(
      (s) => !(s.movieId === movieId && s.language.toLowerCase() === language.toLowerCase())
    );

    const track = {
      id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      movieId,
      language,
      fileName,
      fileUrl,
      srtContent,
      createdAt: new Date().toISOString(),
    };
    store.subtitles.unshift(track);
    saveStore(store);
    res.status(201).json({ subtitle: track });
  });

  app.delete('/api/admin/subtitles/:id', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!Array.isArray(store.subtitles)) store.subtitles = [];
    const before = store.subtitles.length;
    store.subtitles = store.subtitles.filter((s) => s.id !== id);
    if (store.subtitles.length === before) {
      res.status(404).json({ error: 'Subtitle track not found.' });
      return;
    }
    saveStore(store);
    res.json({ ok: true, id });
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

    const rated = targetComments.filter(
      (c) => typeof c.rating === 'number' && c.rating >= 1 && c.rating <= 5
    );
    const averageRating =
      rated.length > 0
        ? Number(
            (rated.reduce((sum, c) => sum + (c.rating || 0), 0) / rated.length).toFixed(1)
          )
        : null;

    res.json({
      likesCount: targetLikes.length,
      likedByMe: viewerId ? targetLikes.some((l) => l.userId === viewerId) : false,
      comments: targetComments,
      averageRating,
      ratingsCount: rated.length,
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
    const authUser = getAuthenticatedUser(req);
    const targetId = String(req.body?.targetId || '').trim();
    const targetType = normalizeEngagementTargetType(req.body?.targetType);
    const viewerId = authUser?.id || String(req.body?.viewerId || '').trim() || 'guest';
    const authorName =
      authUser?.name ||
      String(req.body?.authorName || 'StreamWilly Viewer').trim().slice(0, 60);
    const text = String(req.body?.text || '').trim().slice(0, 500);
    const rawRating = Number(req.body?.rating || 0);
    const rating =
      Number.isInteger(rawRating) && rawRating >= 1 && rawRating <= 5 ? rawRating : undefined;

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
      rating,
      createdAt: new Date().toISOString(),
    };

    store.comments.unshift(newComment);
    saveStore(store);

    const comments = store.comments
      .filter((c) => c.targetId === targetId && c.targetType === targetType)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const rated = comments.filter(
      (c) => typeof c.rating === 'number' && c.rating >= 1 && c.rating <= 5
    );
    const averageRating =
      rated.length > 0
        ? Number(
            (rated.reduce((sum, c) => sum + (c.rating || 0), 0) / rated.length).toFixed(1)
          )
        : null;

    res.status(201).json({
      comment: newComment,
      comments,
      averageRating,
      ratingsCount: rated.length,
    });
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
    const rawType = String(req.body?.type || '').trim().toLowerCase();
    const requestType: 'movie' | 'series' =
      rawType === 'series' ||
      rawType === 'tv' ||
      /\bseries|season|episode\b/i.test(title)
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

  // ============================================================================
  // FUNZONE LIVE (100% TikTok-Style Live via Jitsi IFrame + StreamWilly DB Chat/Gifts/Coins)
  // ============================================================================

  const getOrCreateLiveStats = (
    userId: string,
    displayName?: string
  ): UserLiveStats => {
    if (!store.liveUserStats) store.liveUserStats = {};
    const cleanId = String(userId || '').trim() || 'guest';
    const existing = store.liveUserStats[cleanId];
    if (existing) {
      if (displayName && displayName.trim() && existing.displayName === 'Viewer') {
        existing.displayName = displayName.trim().slice(0, 40);
      }
      return existing;
    }
    const safeName =
      String(displayName || '').trim().slice(0, 40) || 'StreamWilly Viewer';
    const created: UserLiveStats = {
      userId: cleanId,
      username: sanitizeLiveUsername(safeName),
      displayName: safeName,
      avatarUrl: '/icon-192.png',
      followersCount: 0,
      level: 1,
      coins: 250,
      followingHostIds: [],
    };
    store.liveUserStats[cleanId] = created;
    return created;
  };

  app.get('/api/live/rooms', (req, res) => {
    const viewerId = String(req.query.viewerId || 'guest').trim() || 'guest';
    const viewerName = String(req.query.viewerName || '').trim();
    const stats = getOrCreateLiveStats(viewerId, viewerName);
    const activeRooms = (store.liveRooms || [])
      .filter((r) => r.status === 'live')
      .sort((a, b) => b.viewersCount - a.viewersCount);
    const eligibility = canUserGoLive({
      followersCount: stats.followersCount,
      level: stats.level,
    });
    res.json({
      rooms: activeRooms,
      userStats: stats,
      eligibility,
    });
  });

  app.get('/api/live/rooms/:id', (req, res) => {
    const roomId = String(req.params.id || '').trim();
    const viewerId = String(req.query.viewerId || 'guest').trim() || 'guest';
    const viewerName = String(req.query.viewerName || '').trim();
    const room = (store.liveRooms || []).find((r) => r.id === roomId);
    if (!room) {
      res.status(404).json({ error: 'Live room not found.' });
      return;
    }
    const stats = getOrCreateLiveStats(viewerId, viewerName);
    const messages = (store.liveChat || [])
      .filter((m) => m.roomId === roomId)
      .slice(-40);
    const recentGifts = (store.liveGifts || [])
      .filter((g) => g.roomId === roomId)
      .slice(-15);
    res.json({
      room,
      messages,
      recentGifts,
      userStats: stats,
      isFollowingHost: stats.followingHostIds.includes(room.hostId),
    });
  });

  app.post('/api/live/go-live', (req, res) => {
    const userId = String(req.body?.userId || 'guest').trim() || 'guest';
    const displayName =
      String(req.body?.displayName || 'Creator').trim().slice(0, 40) || 'Creator';
    const rawUsername = String(req.body?.username || displayName).trim();
    const title =
      String(req.body?.title || `${displayName} is Live!`).trim().slice(0, 120) ||
      `${displayName} is Live!`;

    const stats = getOrCreateLiveStats(userId, displayName);
    // TODO: Rudisha limit ya 20 Followers na Level 2 baadae
    // const eligibility = canUserGoLive({
    //   followersCount: stats.followersCount,
    //   level: stats.level,
    // });
    //
    // if (!eligibility.eligible) {
    //   res.status(403).json({
    //     error: eligibility.lockedMessage,
    //     eligibility,
    //     userStats: stats,
    //   });
    //   return;
    // }

    const requestedId = String(req.body?.id || '').trim();
    const safeId = /^live-[a-zA-Z0-9_-]{4,24}$/.test(requestedId)
      ? requestedId
      : `live-${crypto.randomUUID().slice(0, 8)}`;

    const existingRoom = (store.liveRooms || []).find((r) => r.id === safeId);
    if (existingRoom) {
      res.status(200).json({
        room: existingRoom,
        jitsiUrl: existingRoom.jitsiUrl,
        userStats: stats,
      });
      return;
    }

    const requestedRoomName = String(req.body?.roomName || '').trim();
    const roomName = /^StreamWilly-[a-zA-Z0-9_-]+-\d{4}$/.test(requestedRoomName)
      ? requestedRoomName
      : createJitsiRoomName(rawUsername);
    const requestedDomain = String(req.body?.domain || '').trim();
    const jitsiUrl = buildJitsiEmbedUrl({
      roomName,
      displayName,
      startWithAudioMuted: false,
      startWithVideoMuted: false,
      domain: requestedDomain || undefined,
    });

    const newRoom: LiveRoomItem = {
      id: safeId,
      roomName,
      jitsiUrl,
      hostId: userId,
      hostUsername: sanitizeLiveUsername(rawUsername),
      hostName: displayName,
      hostAvatar: String(req.body?.avatarUrl || '').trim() || '/src/assets/images/live_host_amina_1797605931500.jpg',
      hostPosterUrl:
        String(req.body?.avatarUrl || '').trim() ||
        '/src/assets/images/live_host_amina_1797605931500.jpg',
      title,
      viewersCount: 1,
      likesCount: 0,
      hostFollowersCount: stats.followersCount,
      status: 'live',
      guests: [],
      startedAt: new Date().toISOString(),
    };

    if (!store.liveRooms) store.liveRooms = [];
    store.liveRooms.unshift(newRoom);
    if (!store.liveChat) store.liveChat = [];
    store.liveChat.push({
      id: `lchat-${crypto.randomUUID().slice(0, 8)}`,
      roomId: newRoom.id,
      userId: 'system',
      authorName: 'StreamWilly',
      text: `${displayName} started a Live! Welcome!`,
      createdAt: new Date().toISOString(),
    });
    saveStore(store);

    res.status(201).json({
      room: newRoom,
      jitsiUrl,
      userStats: stats,
    });
  });

  app.post('/api/live/rooms/:id/join', (req, res) => {
    const roomId = String(req.params.id || '').trim();
    const viewerId = String(req.body?.viewerId || 'guest').trim() || 'guest';
    const viewerName = String(req.body?.viewerName || 'Viewer').trim();
    const room = (store.liveRooms || []).find((r) => r.id === roomId && r.status === 'live');
    if (!room) {
      res.status(404).json({ error: 'Live stream has ended.' });
      return;
    }

    const isHost = room.hostId === viewerId;
    if (!isHost) {
      room.viewersCount = Math.max(1, (room.viewersCount || 0) + 1);
      saveStore(store);
    }

    const stats = getOrCreateLiveStats(viewerId, viewerName);
    const jitsiUrl = buildJitsiEmbedUrl({
      roomName: room.roomName,
      displayName: viewerName || stats.displayName,
      startWithAudioMuted: !isHost,
      startWithVideoMuted: !isHost,
    });

    res.json({
      room,
      jitsiUrl,
      userStats: stats,
      isHost,
      isFollowingHost: stats.followingHostIds.includes(room.hostId),
    });
  });

  app.post('/api/live/rooms/:id/end', (req, res) => {
    const roomId = String(req.params.id || '').trim();
    const room = (store.liveRooms || []).find((r) => r.id === roomId);
    if (!room) {
      res.status(404).json({ error: 'Live room not found.' });
      return;
    }
    room.status = 'ended';
    saveStore(store);
    res.json({ ok: true, room });
  });

  app.post('/api/live/rooms/:id/guests', (req, res) => {
    const roomId = String(req.params.id || '').trim();
    const room = (store.liveRooms || []).find((r) => r.id === roomId && r.status === 'live');
    if (!room) {
      res.status(404).json({ error: 'Live room not found.' });
      return;
    }

    const action = String(req.body?.action || 'invite');
    if (action === 'toggle_camera' || action === 'toggle_mic') {
      const guestId = String(req.body?.guestId || '').trim();
      room.guests = room.guests.map((g) => {
        if (g.id !== guestId) return g;
        return action === 'toggle_camera'
          ? { ...g, cameraOn: !g.cameraOn }
          : { ...g, micMuted: !g.micMuted };
      });
      saveStore(store);
      res.json({ room, guests: room.guests });
      return;
    }

    if (action === 'remove') {
      const guestId = String(req.body?.guestId || '').trim();
      room.guests = room.guests.filter((g) => g.id !== guestId);
      saveStore(store);
      res.json({ room, guests: room.guests });
      return;
    }

    if (room.guests.length >= MAX_LIVE_GUESTS) {
      res.status(400).json({
        error: `Maximum ${MAX_LIVE_GUESTS} guests reached.`,
        guests: room.guests,
      });
      return;
    }

    const displayName =
      String(req.body?.displayName || '').trim().slice(0, 28) ||
      `Guest ${room.guests.length + 1}`;
    const guestId =
      String(req.body?.guestId || '').trim() || `guest-${crypto.randomUUID().slice(0, 6)}`;
    if (!room.guests.some((g) => g.id === guestId)) {
      const guestSlot: LiveGuestSlot = {
        id: guestId,
        username: sanitizeLiveUsername(displayName),
        displayName,
        avatarUrl:
          room.guests.length % 2 === 0
            ? '/src/assets/images/live_guest_zainab_1797605931231.jpg'
            : '/src/assets/images/live_guest_baraka_1797605930793.jpg',
        cameraOn: Boolean(req.body?.cameraOn),
        micMuted: false,
      };
      room.guests = clampLiveGuests([...room.guests, guestSlot]);
      saveStore(store);
    }

    res.json({ room, guests: room.guests });
  });

  app.post('/api/live/rooms/:id/chat', (req, res) => {
    const roomId = String(req.params.id || '').trim();
    const room = (store.liveRooms || []).find((r) => r.id === roomId && r.status === 'live');
    if (!room) {
      res.status(404).json({ error: 'Live room not found.' });
      return;
    }
    const userId = String(req.body?.userId || 'guest').trim() || 'guest';
    const authorName =
      String(req.body?.authorName || 'Viewer').trim().slice(0, 50) || 'Viewer';
    const text = String(req.body?.text || '').trim().slice(0, 300);
    if (!text) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }

    const msg: LiveChatMessage = {
      id: `lchat-${crypto.randomUUID().slice(0, 8)}`,
      roomId,
      userId,
      authorName,
      text,
      createdAt: new Date().toISOString(),
    };
    if (!store.liveChat) store.liveChat = [];
    store.liveChat.push(msg);
    if (store.liveChat.length > 500) {
      store.liveChat = store.liveChat.slice(-500);
    }
    saveStore(store);

    const messages = store.liveChat.filter((m) => m.roomId === roomId).slice(-40);
    res.status(201).json({ message: msg, messages });
  });

  app.post('/api/live/rooms/:id/gift', (req, res) => {
    const roomId = String(req.params.id || '').trim();
    const room = (store.liveRooms || []).find((r) => r.id === roomId && r.status === 'live');
    if (!room) {
      res.status(404).json({ error: 'Live room not found.' });
      return;
    }
    const senderId = String(req.body?.senderId || 'guest').trim() || 'guest';
    const senderName =
      String(req.body?.senderName || 'Viewer').trim().slice(0, 50) || 'Viewer';
    const rawGift = String(req.body?.giftKey || 'rose').trim() as LiveGiftKey;
    const giftMeta = getLiveGiftMeta(rawGift);

    const stats = getOrCreateLiveStats(senderId, senderName);
    if (stats.coins < giftMeta.coins) {
      res.status(400).json({
        error: `Not enough coins for ${giftMeta.label} (${giftMeta.coins} coins).`,
        userStats: stats,
      });
      return;
    }

    stats.coins -= giftMeta.coins;
    const hostStats = store.liveUserStats?.[room.hostId];
    if (hostStats) {
      hostStats.coins += giftMeta.coins;
    }

    const giftEvent: LiveGiftEvent = {
      id: `lgift-${crypto.randomUUID().slice(0, 8)}`,
      roomId,
      senderId,
      senderName,
      giftKey: giftMeta.key,
      coins: giftMeta.coins,
      createdAt: new Date().toISOString(),
    };

    const msg: LiveChatMessage = {
      id: `lchat-${crypto.randomUUID().slice(0, 8)}`,
      roomId,
      userId: senderId,
      authorName: senderName,
      text: `Sent ${giftMeta.label} ${giftMeta.emoji}`,
      giftKey: giftMeta.key,
      createdAt: new Date().toISOString(),
    };

    if (!store.liveGifts) store.liveGifts = [];
    store.liveGifts.push(giftEvent);
    if (store.liveGifts.length > 300) {
      store.liveGifts = store.liveGifts.slice(-300);
    }

    if (!store.liveChat) store.liveChat = [];
    store.liveChat.push(msg);
    saveStore(store);

    const messages = store.liveChat.filter((m) => m.roomId === roomId).slice(-40);
    res.status(201).json({
      giftEvent,
      message: msg,
      messages,
      userStats: stats,
    });
  });

  app.post('/api/live/rooms/:id/like', (req, res) => {
    const roomId = String(req.params.id || '').trim();
    const room = (store.liveRooms || []).find((r) => r.id === roomId && r.status === 'live');
    if (!room) {
      res.status(404).json({ error: 'Live room not found.' });
      return;
    }
    const delta = Math.max(1, Math.min(10, Number(req.body?.count) || 1));
    room.likesCount = (room.likesCount || 0) + delta;
    saveStore(store);
    res.json({ likesCount: room.likesCount });
  });

  app.post('/api/live/follow', (req, res) => {
    const viewerId = String(req.body?.viewerId || 'guest').trim() || 'guest';
    const hostId = String(req.body?.hostId || '').trim();
    if (!hostId) {
      res.status(400).json({ error: 'hostId is required.' });
      return;
    }
    const stats = getOrCreateLiveStats(viewerId);
    const already = stats.followingHostIds.includes(hostId);
    const following = !already;
    stats.followingHostIds = following
      ? [...stats.followingHostIds, hostId]
      : stats.followingHostIds.filter((id) => id !== hostId);

    let updatedFollowers = 0;
    for (const room of store.liveRooms || []) {
      if (room.hostId === hostId) {
        room.hostFollowersCount = Math.max(
          0,
          (room.hostFollowersCount || 0) + (following ? 1 : -1)
        );
        updatedFollowers = room.hostFollowersCount;
      }
    }
    if (store.liveUserStats?.[hostId]) {
      const target = store.liveUserStats[hostId];
      target.followersCount = Math.max(
        0,
        target.followersCount + (following ? 1 : -1)
      );
      if (target.followersCount >= 20 && target.level < 2) {
        target.level = 2;
      }
      updatedFollowers = target.followersCount;
    }

    saveStore(store);
    res.json({
      following,
      hostFollowersCount: updatedFollowers,
      userStats: stats,
    });
  });

  app.post('/api/live/coins/topup', (req, res) => {
    const userId = String(req.body?.userId || 'guest').trim() || 'guest';
    const amount = Math.max(10, Math.min(2000, Math.floor(Number(req.body?.amount) || 100)));
    const stats = getOrCreateLiveStats(userId);
    stats.coins += amount;
    saveStore(store);
    res.json({ userStats: stats });
  });

  // ============================================================================
  // USER ACCOUNTS AUTHENTICATION (Immediate active session — no email verification)
  // Go to Supabase Dashboard > Authentication > Providers > Email > Turn OFF "Confirm email"
  // ============================================================================

  app.post('/api/auth/signup', async (req, res) => {
    try {
      const name = String(req.body?.name || '').trim().slice(0, 80);
      const email = normalizeEmail(String(req.body?.email || ''));
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const requestedId =
        typeof req.body?.id === 'string' && req.body.id.trim()
          ? req.body.id.trim()
          : '';

      if (name.length < 2) {
        res.status(400).json({ error: 'Please enter your name (at least 2 characters).' });
        return;
      }
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (password.length < 6 || password.length > 100) {
        res.status(400).json({ error: 'Password must be between 6 and 100 characters.' });
        return;
      }

      const safety = checkContentSafety([name]);
      if (!safety.safe) {
        res.status(400).json({ error: 'Name violates community guidelines.' });
        return;
      }

      const existing = store.users.find((u) => u.email === email);
      if (existing && existing.isVerified) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const passwordHash = hashUserPassword(password);
      let account: StoredUserAccount;

      if (existing) {
        existing.name = name;
        existing.passwordHash = passwordHash;
        existing.isVerified = true;
        existing.verificationCode = undefined;
        existing.verificationCodeExpiry = undefined;
        account = existing;
      } else {
        account = {
          id: requestedId || crypto.randomUUID(),
          name,
          email,
          passwordHash,
          isVerified: true,
          createdAt: new Date().toISOString(),
        };
        store.users.unshift(account);
      }

      saveStore(store);

      // Best-effort sync to Supabase profiles table without blocking signup success
      void upsertProfileToSupabase({
        id: account.id,
        email: account.email,
        name: account.name,
        created_at: account.createdAt,
      }).catch(() => {});

      const token = issueUserToken(account.id, SESSION_SECRET);
      setUserSessionCookie(req, res, token);
      res.status(201).json({
        ok: true,
        user: toPublicUser(account),
        token,
        settings: store.userSettings[account.id] || null,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create account right now.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/auth/verify', (req, res) => {
    const email = normalizeEmail(String(req.body?.email || ''));
    const code = String(req.body?.code || '').trim();
    const user = store.users.find((u) => u.email === email);

    if (!user || !isCodeValid(user.verificationCode, user.verificationCodeExpiry, code)) {
      res.status(400).json({ error: 'Invalid or expired verification code.' });
      return;
    }

    user.isVerified = true;
    user.verificationCode = undefined;
    user.verificationCodeExpiry = undefined;
    saveStore(store);

    const token = issueUserToken(user.id, SESSION_SECRET);
    setUserSessionCookie(req, res, token);
    res.json({
      user: toPublicUser(user),
      token,
      settings: store.userSettings[user.id] || null,
    });
  });

  app.post('/api/auth/resend-code', async (req, res) => {
    const email = normalizeEmail(String(req.body?.email || ''));
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Valid email is required.' });
      return;
    }
    const user = store.users.find((u) => u.email === email);
    if (!user) {
      res.json({ ok: true, message: 'If that email exists, a new code has been sent.' });
      return;
    }
    const code = generateSixDigitCode();
    user.verificationCode = code;
    user.verificationCodeExpiry = Date.now() + OTP_EXPIRY_MS;
    saveStore(store);

    try {
      await sendVerificationCode(email, code);
      res.json({ ok: true, message: 'A new 6-digit code has been sent to your email.' });
    } catch {
      res.json({ ok: true, message: 'Please continue signing in.' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    const email = normalizeEmail(String(req.body?.email || ''));
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    const user = store.users.find((u) => u.email === email);
    if (!user || !verifyUserPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (!user.isVerified) {
      user.isVerified = true;
      user.verificationCode = undefined;
      user.verificationCodeExpiry = undefined;
      saveStore(store);
    }

    const token = issueUserToken(user.id, SESSION_SECRET);
    setUserSessionCookie(req, res, token);
    res.json({
      user: toPublicUser(user),
      token,
      settings: store.userSettings[user.id] || null,
    });
  });

  app.post('/api/auth/forgot-password', async (req, res) => {
    const email = normalizeEmail(String(req.body?.email || ''));
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const user = store.users.find((u) => u.email === email);
    if (user) {
      const code = generateSixDigitCode();
      user.resetCode = code;
      user.resetCodeExpiry = Date.now() + OTP_EXPIRY_MS;
      saveStore(store);
      try {
        await sendResetCode(user.email, code);
      } catch {
        // fail silently to avoid enumeration
      }
    }
    res.json({
      ok: true,
      message: 'If an account exists for that email, a 6-digit reset code has been sent.',
    });
  });

  app.post('/api/auth/reset-password', (req, res) => {
    const email = normalizeEmail(String(req.body?.email || ''));
    const code = String(req.body?.code || '').trim();
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (newPassword.length < 6 || newPassword.length > 100) {
      res.status(400).json({ error: 'New password must be 6 to 100 characters.' });
      return;
    }
    const user = store.users.find((u) => u.email === email);
    if (!user || !isCodeValid(user.resetCode, user.resetCodeExpiry, code)) {
      res.status(400).json({ error: 'Invalid or expired reset code.' });
      return;
    }

    user.passwordHash = hashUserPassword(newPassword);
    user.resetCode = undefined;
    user.resetCodeExpiry = undefined;
    user.isVerified = true;
    saveStore(store);
    res.json({ ok: true, message: 'Password updated! You can now log in.' });
  });

  app.post('/api/auth/logout', (req, res) => {
    clearUserSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.json({ user: null });
      return;
    }
    const token = issueUserToken(user.id, SESSION_SECRET);
    res.json({
      user: toPublicUser(user),
      token,
      settings: store.userSettings[user.id] || null,
    });
  });

  app.delete('/api/auth/account', requireUserAuth, (req, res) => {
    const authUser = (req as Request & { authUser?: StoredUserAccount }).authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }
    if (String(req.body?.confirmation || '').trim() !== 'DELETE') {
      res.status(400).json({ error: 'Type DELETE to permanently delete your account.' });
      return;
    }

    const uid = authUser.id;
    store.users = store.users.filter((u) => u.id !== uid);
    store.myList = store.myList.filter((item) => item.userId !== uid);
    store.downloadHistory = store.downloadHistory.filter((item) => item.userId !== uid);
    store.follows = store.follows.filter((item) => item.userId !== uid);
    store.notifications = store.notifications.filter((item) => item.userId !== uid);
    store.watchProgress = store.watchProgress.filter(
      (item) => item.viewerId !== uid && item.viewerId !== `user:${uid}`
    );
    store.likes = store.likes.filter((item) => item.userId !== uid);
    store.comments = store.comments.filter((item) => item.userId !== uid);
    delete store.userSettings[uid];

    saveStore(store);
    clearUserSessionCookie(req, res);
    res.json({ ok: true });
  });

  // ============================================================================
  // USER BENEFITS: MY LIST, DOWNLOAD HISTORY, SERIES FOLLOWS, NOTIFICATIONS, SETTINGS
  // ============================================================================

  app.get('/api/my-list', requireUserAuth, (req, res) => {
    const authUser = (req as Request & { authUser: StoredUserAccount }).authUser;
    const items = store.myList
      .filter((item) => item.userId === authUser.id)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    res.json({ items });
  });

  app.post('/api/my-list/toggle', requireUserAuth, (req, res) => {
    const authUser = (req as Request & { authUser: StoredUserAccount }).authUser;
    const contentId = String(req.body?.contentId || '').trim();
    const contentType = req.body?.contentType === 'series' ? 'series' : 'movie';
    if (!contentId) {
      res.status(400).json({ error: 'contentId is required.' });
      return;
    }

    const existingIdx = store.myList.findIndex(
      (item) =>
        item.userId === authUser.id &&
        item.contentId === contentId &&
        item.contentType === contentType
    );

    let saved = false;
    if (existingIdx >= 0) {
      store.myList.splice(existingIdx, 1);
      saved = false;
    } else {
      store.myList.unshift({
        id: `ml-${crypto.randomUUID().slice(0, 8)}`,
        userId: authUser.id,
        contentId,
        contentType,
        createdAt: new Date().toISOString(),
      });
      saved = true;
    }
    saveStore(store);
    const items = store.myList.filter((item) => item.userId === authUser.id);
    res.json({ saved, items });
  });

  app.get('/api/download-history', requireUserAuth, (req, res) => {
    const authUser = (req as Request & { authUser: StoredUserAccount }).authUser;
    const items = store.downloadHistory
      .filter((item) => item.userId === authUser.id)
      .sort((a, b) => Date.parse(b.downloadedAt) - Date.parse(a.downloadedAt));
    res.json({ items });
  });

  app.post('/api/download-history', (req, res) => {
    const authUser = getAuthenticatedUser(req);
    const contentId = String(req.body?.contentId || '').trim();
    const contentType: 'movie' | 'episode' =
      req.body?.contentType === 'episode' ? 'episode' : 'movie';
    const title = String(req.body?.title || '').trim().slice(0, 160);
    if (!contentId || !title) {
      res.status(400).json({ error: 'contentId and title are required.' });
      return;
    }

    const entry = {
      id: `dlh-${crypto.randomUUID().slice(0, 8)}`,
      userId: authUser?.id || 'guest',
      contentId,
      contentType,
      title,
      seasonNumber:
        typeof req.body?.seasonNumber === 'number' ? req.body.seasonNumber : undefined,
      episodeNumber:
        typeof req.body?.episodeNumber === 'number' ? req.body.episodeNumber : undefined,
      posterUrl: typeof req.body?.posterUrl === 'string' ? req.body.posterUrl : undefined,
      downloadedAt: new Date().toISOString(),
    };
    store.downloadHistory.unshift(entry);
    if (store.downloadHistory.length > 2000) {
      store.downloadHistory = store.downloadHistory.slice(0, 2000);
    }
    saveStore(store);
    res.status(201).json({ item: entry });
  });

  app.get('/api/follows', requireUserAuth, (req, res) => {
    const authUser = (req as Request & { authUser: StoredUserAccount }).authUser;
    const items = store.follows.filter((f) => f.userId === authUser.id);
    const seriesIds = items.map((f) => f.seriesId);
    res.json({ seriesIds, items });
  });

  app.post('/api/follows/toggle', requireUserAuth, (req, res) => {
    const authUser = (req as Request & { authUser: StoredUserAccount }).authUser;
    const seriesId = String(req.body?.seriesId || '').trim();
    if (!seriesId) {
      res.status(400).json({ error: 'seriesId is required.' });
      return;
    }

    const idx = store.follows.findIndex(
      (f) => f.userId === authUser.id && f.seriesId === seriesId
    );
    let following = false;
    if (idx >= 0) {
      store.follows.splice(idx, 1);
      following = false;
    } else {
      store.follows.unshift({
        id: `flw-${crypto.randomUUID().slice(0, 8)}`,
        userId: authUser.id,
        seriesId,
        createdAt: new Date().toISOString(),
      });
      following = true;
    }
    saveStore(store);
    const items = store.follows.filter((f) => f.userId === authUser.id);
    const seriesIds = items.map((f) => f.seriesId);
    res.json({ following, seriesIds, items });
  });

  app.get('/api/notifications', requireUserAuth, (req, res) => {
    const authUser = (req as Request & { authUser: StoredUserAccount }).authUser;
    const items = store.notifications
      .filter((n) => n.userId === authUser.id)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    const unreadCount = items.filter((n) => !n.read).length;
    res.json({ items, unreadCount });
  });

  app.patch('/api/notifications/read-all', requireUserAuth, (req, res) => {
    const authUser = (req as Request & { authUser: StoredUserAccount }).authUser;
    for (const item of store.notifications) {
      if (item.userId === authUser.id) {
        item.read = true;
      }
    }
    saveStore(store);
    res.json({ ok: true });
  });

  app.patch('/api/notifications/:id/read', requireUserAuth, (req, res) => {
    const authUser = (req as Request & { authUser: StoredUserAccount }).authUser;
    const item = store.notifications.find(
      (n) => n.id === req.params.id && n.userId === authUser.id
    );
    if (item) {
      item.read = true;
      saveStore(store);
    }
    res.json({ ok: true });
  });

  app.get('/api/user-settings', requireUserAuth, (req, res) => {
    const authUser = (req as Request & { authUser: StoredUserAccount }).authUser;
    res.json({ settings: store.userSettings[authUser.id] || null });
  });

  app.put('/api/user-settings', requireUserAuth, (req, res) => {
    const authUser = (req as Request & { authUser: StoredUserAccount }).authUser;
    const clean = sanitizeStreamWillySettings(req.body?.settings || req.body);
    store.userSettings[authUser.id] = clean;
    saveStore(store);
    res.json({ settings: clean });
  });

  // ============================================================================
  // PUBLIC REPORTS & CONTACT SUPPORT
  // ============================================================================

  app.post('/api/reports', (req, res) => {
    const authUser = getAuthenticatedUser(req);
    const contentId = String(req.body?.contentId || '').trim();
    const contentType: 'movie' | 'series' =
      req.body?.contentType === 'series' ? 'series' : 'movie';
    const title = String(req.body?.title || '').trim().slice(0, 160);
    const rawReason = String(req.body?.reason || '').trim();
    const validReasons = new Set<ReportReason>([
      'Video not playing',
      'Wrong movie',
      'Bad quality',
      'Audio problem',
      'Other',
    ]);
    const reason: ReportReason = validReasons.has(rawReason as ReportReason)
      ? (rawReason as ReportReason)
      : 'Other';
    const message = String(req.body?.message || '').trim().slice(0, 600);

    if (!contentId || !title) {
      res.status(400).json({ error: 'Title and contentId are required.' });
      return;
    }

    const report = {
      id: `rep-${crypto.randomUUID().slice(0, 8)}`,
      userId: authUser?.id,
      contentId,
      contentType,
      title,
      reason,
      message: message || undefined,
      status: 'new' as const,
      createdAt: new Date().toISOString(),
    };
    store.reports.unshift(report);
    saveStore(store);
    res.status(201).json({ report });
  });

  app.post('/api/contact', (req, res) => {
    const name = String(req.body?.name || '').trim().slice(0, 80);
    const email = normalizeEmail(String(req.body?.email || ''));
    const message = String(req.body?.message || '').trim().slice(0, 1200);

    if (name.length < 2) {
      res.status(400).json({ error: 'Please enter your name.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (message.length < 5) {
      res.status(400).json({ error: 'Please write a message (at least 5 characters).' });
      return;
    }

    const safety = checkContentSafety([name, message]);
    if (!safety.safe) {
      res.status(400).json({ error: 'Message violates community guidelines.' });
      return;
    }

    const contact = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      name,
      email,
      message,
      read: false,
      createdAt: new Date().toISOString(),
    };
    store.contactMessages.unshift(contact);
    saveStore(store);
    res.status(201).json({ contact });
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
  // ADMIN ACCESS (Direct open access — no password required)
  // ============================================================================

  app.get('/api/admin/auth-status', (_req, res) => {
    res.json({
      authenticated: true,
      requiresSecretValue: false,
      adminPasswordConfigured: true,
      passwordRequired: false,
      locked: false,
      lockedUntil: null,
      remainingSeconds: 0,
      error: null,
    });
  });

  app.get('/api/admin/verify', (_req, res) => {
    res.json({
      ok: true,
      verified: true,
      authenticated: true,
      passwordRequired: false,
    });
  });

  app.post('/api/admin/verify', (_req, res) => {
    res.json({
      ok: true,
      verified: true,
      authenticated: true,
      passwordRequired: false,
    });
  });

  app.post('/api/admin/setup-password', (_req, res) => {
    res.json({ ok: true, passwordRequired: false });
  });

  app.post('/api/admin/login', (_req, res) => {
    res.json({ ok: true, authenticated: true, passwordRequired: false });
  });

  app.post('/api/admin/change-password', requireAdminAuth, (_req, res) => {
    res.json({ ok: true, passwordRequired: false });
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

  // Protected Admin Overview (includes Movies, Series, Admin Trailers, Feedback, Requests, Reports, Messages, Ads, HeroBanner, Vault)
  app.get('/api/admin/overview', requireAdminAuth, async (_req, res) => {
    const effectiveTmdbKey =
      store.vault?.tmdbApiKey || process.env.TMDB_API_KEY || '';
    const effectiveYtKey =
      store.vault?.youtubeApiKey || process.env.YOUTUBE_API_KEY || '';

    const [sbMoviesRes, tmdbTrending] = await Promise.all([
      fetchMoviesFromSupabase().catch(() => ({
        ok: false,
        movies: [] as MovieItem[],
        error: undefined as string | undefined,
      })),
      fetchTmdbTrendingCatalog().catch(() => ({
        movies: [] as MovieItem[],
        series: [] as SeriesItem[],
      })),
    ]);
    const frontPageOverrides = store.frontPageOverrides || {};
    const mergedRawMovies = mergeMoviesWithSupabase(
      store.movies,
      sbMoviesRes.ok ? sbMoviesRes.movies : [],
      frontPageOverrides
    );
    const mergedMovies = await enrichMoviesWithUniqueTmdbPosters(
      mergedRawMovies,
      effectiveTmdbKey
    );
    const syncedSeries = store.series.map((s) =>
      typeof frontPageOverrides[s.id] === 'boolean'
        ? { ...s, frontPage: frontPageOverrides[s.id] }
        : s
    );
    const tempStore = { ...store, movies: mergedMovies, series: syncedSeries };
    const heroBanner = store.heroBanner
      ? sanitizeHeroBannerConfig(store.heroBanner)
      : { ...DEFAULT_HERO_BANNER_CONFIG };
    res.json({
      stats: computeAdminStats(tempStore),
      dashboardV2: computeAdminDashboardV2(tempStore),
      movies: mergedMovies,
      series: syncedSeries,
      tmdbTrending,
      heroBanner,
      frontPageBannerText:
        store.frontPageBannerText || heroBanner.bannerText || '',
      frontPagePinnedIds: heroBanner.pinnedId
        ? [heroBanner.pinnedId]
        : store.frontPagePinnedIds || [],
      frontPageIds: store.frontPageIds || [],
      frontPageOverrides,
      trailers: store.trailers,
      feedback: store.feedback,
      requests: store.requests,
      reports: store.reports,
      messages: store.contactMessages,
      channels: store.channels,
      localAds: store.localAds,
      adConfig: store.adConfig,
      vault: store.vault || { ...EMPTY_ADMIN_VAULT },
      youtubeApiConfigured: Boolean(effectiveYtKey),
      tmdbApiConfigured: Boolean(effectiveTmdbKey),
      supabaseMoviesOk: sbMoviesRes.ok,
      supabaseMoviesError: sbMoviesRes.error || null,
    });
  });

  // Protected: Admin Vault ("MY APP DOCUMENTS / VAULT")
  app.get('/api/admin/vault', requireAdminAuth, async (_req, res) => {
    const current = store.vault || { ...EMPTY_ADMIN_VAULT };
    const sbVault = await fetchVaultKeyFromSupabase('tmdb_api_key').catch(() => null);
    let merged = current;
    if (sbVault?.ok && sbVault.value && !current.tmdbApiKey) {
      merged = normalizeAdminVault({ ...current, tmdbApiKey: sbVault.value });
      store.vault = merged;
      syncVaultToRuntimeEnv(merged);
    }
    const tmdbKeySource: 'Vault' | 'Env' | 'Missing' = merged.tmdbApiKey
      ? 'Vault'
      : (process.env.TMDB_API_KEY || '').trim()
        ? 'Env'
        : 'Missing';
    res.json({
      vault: merged,
      tmdbKeySource,
      supabaseVaultTableMissing: Boolean(sbVault?.tableMissing),
    });
  });

  app.put('/api/admin/vault', requireAdminAuth, async (req, res) => {
    const incoming = req.body?.vault && typeof req.body.vault === 'object'
      ? req.body.vault
      : req.body;
    const prevKey = (store.vault?.tmdbApiKey || '').trim();
    const nextVault = normalizeAdminVault({
      ...(store.vault || EMPTY_ADMIN_VAULT),
      ...(incoming || {}),
    });
    store.vault = nextVault;
    syncVaultToRuntimeEnv(nextVault);
    saveStore(store);

    if (prevKey !== nextVault.tmdbApiKey) {
      clearTmdbCaches();
    }

    let supabaseSynced = false;
    let supabaseTableMissing = false;
    if (typeof incoming?.tmdbApiKey === 'string') {
      const sbRes = await upsertVaultKeyToSupabase(
        'tmdb_api_key',
        nextVault.tmdbApiKey
      ).catch(() => ({ ok: false, tableMissing: false }));
      supabaseSynced = Boolean(sbRes.ok);
      supabaseTableMissing = Boolean(sbRes.tableMissing);
    }

    res.json({
      ok: true,
      vault: nextVault,
      supabaseSynced,
      supabaseTableMissing,
      tmdbKeySource: nextVault.tmdbApiKey
        ? 'Vault'
        : (process.env.TMDB_API_KEY || '').trim()
          ? 'Env'
          : 'Missing',
    });
  });

  app.post('/api/admin/vault/test', requireAdminAuth, async (req, res) => {
    const service = String(req.body?.service || '').trim().toLowerCase();
    const value = String(req.body?.value || '').trim();
    const vault = store.vault || EMPTY_ADMIN_VAULT;

    try {
      if (service === 'tmdb') {
        const key = value || vault.tmdbApiKey || process.env.TMDB_API_KEY || '';
        const testRes = await testTmdbConnection(key);
        res.json({
          ok: testRes.ok,
          statusCode: testRes.statusCode,
          message: testRes.message,
          testMovie: testRes.testMovie || null,
        });
        return;
      }

      if (service === 'youtube') {
        const key = value || vault.youtubeApiKey || process.env.YOUTUBE_API_KEY || '';
        if (!key) {
          res.json({ ok: false, message: 'Missing YouTube API Key' });
          return;
        }
        const url = `https://www.googleapis.com/youtube/v3/videos?part=id&id=aqz-KE-bpKQ&key=${encodeURIComponent(key)}`;
        const resp = await fetch(url, { signal: AbortSignal.timeout(5000) });
        res.json({
          ok: resp.ok,
          message: resp.ok ? 'YouTube API Connected' : `HTTP ${resp.status}`,
        });
        return;
      }

      if (service === 'supabase') {
        const sbUrl = (value || vault.supabaseUrl || process.env.SUPABASE_URL || '').replace(/\/+$/, '');
        const sbKey = (
          String(req.body?.secondaryValue || '').trim() ||
          vault.supabaseAnonKey ||
          process.env.SUPABASE_ANON_KEY ||
          ''
        );
        if (!sbUrl || !sbKey) {
          res.json({ ok: false, message: 'Enter both Supabase URL and Anon/Publishable Key' });
          return;
        }
        const resp = await fetch(`${sbUrl}/rest/v1/`, {
          headers: { apikey: sbKey },
          signal: AbortSignal.timeout(5000),
        });
        res.json({
          ok: resp.ok || resp.status === 404 || resp.status === 401 ? resp.status < 500 : false,
          message: resp.ok ? 'Supabase Connected' : `Supabase reachable (HTTP ${resp.status})`,
        });
        return;
      }

      if (service === 'cloudinary') {
        const cloudName = value || vault.cloudinaryCloudName;
        if (!cloudName || !/^[a-zA-Z0-9_-]+$/.test(cloudName)) {
          res.json({ ok: false, message: 'Enter a valid Cloudinary Cloud Name' });
          return;
        }
        res.json({ ok: true, message: `Cloudinary configured (${cloudName})` });
        return;
      }

      if (service === 'appurl') {
        const u = value || vault.appUrl;
        const ok = /^https?:\/\/.+/.test(u);
        res.json({ ok, message: ok ? 'Live App URL valid' : 'Must start with https://' });
        return;
      }

      res.json({ ok: Boolean(value), message: value ? 'Saved in Vault' : 'Empty value' });
    } catch (err) {
      res.json({
        ok: false,
        message: err instanceof Error ? err.message : 'Connection test failed',
      });
    }
  });

  // Admin Analytics: Total Users (+New Today), Newest 10 Guests, Total Views, Most Watched (Week / Month / All)
  app.get('/api/admin/analytics', requireAdminAuth, async (_req, res) => {
    const [sbMoviesRes, sbAnalytics] = await Promise.all([
      fetchMoviesFromSupabase().catch(() => ({
        ok: false,
        movies: [] as MovieItem[],
        funZoneTrailers: [] as AdminTrailer[],
      })),
      fetchAdminAnalyticsFromSupabase().catch(() => ({
        profiles: [],
        profilesCount: null,
        views: [],
        viewsCount: null,
        profilesTableMissing: true,
        viewsTableMissing: true,
      })),
    ]);

    const mergedMovies = mergeMoviesWithSupabase(
      store.movies,
      sbMoviesRes.ok ? sbMoviesRes.movies : [],
      store.frontPageOverrides || {}
    );

    const mergedProfiles: AnalyticsProfileRow[] = [
      ...sbAnalytics.profiles.map((p) => ({
        id: String(p.id),
        email: String(p.email || ''),
        name: String(p.name || 'Viewer'),
        created_at: String(p.created_at || new Date().toISOString()),
      })),
      ...store.users.map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        created_at: u.createdAt,
      })),
    ];

    const seenViewKeys = new Set<string>();
    const mergedViews: ViewRecord[] = [];
    const registerView = (v: ViewRecord) => {
      const timeSec = String(v.created_at || '').slice(0, 19);
      const dedupeKey = `${v.movie_id}|${v.user_id || ''}|${timeSec}`;
      if (seenViewKeys.has(dedupeKey)) return;
      seenViewKeys.add(dedupeKey);
      mergedViews.push(v);
    };

    for (const sv of sbAnalytics.views) {
      registerView({
        id: sv.id !== undefined ? `sb-${sv.id}` : `sb-${sv.movie_id}-${sv.created_at}`,
        movie_id: String(sv.movie_id),
        user_id: sv.user_id || null,
        created_at: String(sv.created_at || new Date().toISOString()),
      });
    }
    for (const lv of store.views) {
      registerView(lv);
    }

    const allTrailers: AdminTrailer[] = [
      ...store.trailers,
      ...(sbMoviesRes.funZoneTrailers || []),
    ];

    const payload = buildAdminAnalyticsPayload({
      profiles: mergedProfiles,
      views: mergedViews,
      movies: mergedMovies,
      series: store.series,
      trailers: allTrailers,
      supabaseTablesMissing: {
        profiles: sbAnalytics.profilesTableMissing,
        views: sbAnalytics.viewsTableMissing,
      },
    });

    if (
      typeof sbAnalytics.profilesCount === 'number' &&
      sbAnalytics.profilesCount > payload.totalUsers
    ) {
      payload.totalUsers = sbAnalytics.profilesCount;
    }
    if (
      typeof sbAnalytics.viewsCount === 'number' &&
      sbAnalytics.viewsCount > payload.totalViews
    ) {
      payload.totalViews = sbAnalytics.viewsCount;
    }

    res.json({
      ...payload,
      setupSql: SUPABASE_ANALYTICS_SQL,
    });
  });

  // --- Lightweight Anonymous Visitor Tracking (No login required, <200 bytes/visit) ---
  const parseBeaconBody = (raw: unknown): Record<string, unknown> => {
    if (!raw) return {};
    if (typeof raw === 'string') {
      try {
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
      } catch {
        return {};
      }
    }
    if (typeof raw === 'object') return raw as Record<string, unknown>;
    return {};
  };

  app.post('/api/track/enter', (req, res) => {
    const body = parseBeaconBody(req.body);
    const ua = String(req.headers['user-agent'] || '');
    const result = recordVisitEnter(store, body, ua, req.headers);
    res.status(200).json({ ok: true, id: result.visit.id, visitId: result.visit.visitId });
  });

  // IN-MEMORY ONLY heartbeat: does NOT write to database or Supabase
  app.post('/api/track/heartbeat', (req, res) => {
    const body = parseBeaconBody(req.body);
    const ua = String(req.headers['user-agent'] || '');
    recordVisitHeartbeat(store, body, ua, req.headers);
    res.status(200).json({ ok: true });
  });

  // Supports navigator.sendBeacon (text/plain JSON) as well as application/json
  app.post('/api/track/leave', express.text({ type: 'text/*', limit: '2kb' }), (req, res) => {
    const body = parseBeaconBody(req.body);
    const ua = String(req.headers['user-agent'] || '');
    recordVisitLeave(store, body, ua, req.headers);
    res.status(200).json({ ok: true });
  });

  // Admin-only: LIVE VISITORS - WHO IS IN MY APP NOW
  app.get('/api/admin/live-visitors', requireAdminAuth, (_req, res) => {
    res.json(buildLiveVisitorsPayload(store));
  });

  app.patch('/api/admin/live-visitors/settings', requireAdminAuth, (req, res) => {
    if (typeof req.body?.autoCleanEnabled === 'boolean') {
      store.visitorAutoCleanEnabled = req.body.autoCleanEnabled;
    }
    if (req.body?.keepDays !== undefined) {
      store.visitorRetentionDays = sanitizeRetentionDays(req.body.keepDays);
    }
    saveStore(store);
    res.json(buildLiveVisitorsPayload(store));
  });

  app.post('/api/admin/live-visitors/clean', requireAdminAuth, (_req, res) => {
    const cleanRes = performAutoCleanNow(store);
    res.json({
      ok: true,
      deletedCount: cleanRes.deletedCount,
      keepDays: cleanRes.keepDays,
      payload: buildLiveVisitorsPayload(store),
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

    const effectiveTmdbKey =
      store.vault?.tmdbApiKey || process.env.TMDB_API_KEY || '';
    const isSeries = String(req.body?.type || '').toLowerCase() === 'series';
    const tmdbKind: 'movie' | 'tv' = isSeries ? 'tv' : 'movie';
    const tmdb = parsedTmdbId
      ? await fetchTmdbById(parsedTmdbId, tmdbKind, effectiveTmdbKey)
      : await fetchTmdbCastAndDetails(cleanInputTitle, tmdbKind, effectiveTmdbKey);

    const cleanTitle = cleanInputTitle || tmdb.title || (isSeries ? 'Untitled Series' : 'Untitled Movie');
    if (!hasUploadedVideo && !youtubeId && tmdb.trailerYoutubeId) {
      youtubeId = tmdb.trailerYoutubeId;
    }

    // Optional YouTube API metadata lookup when duration is omitted
    let durationSeconds = rawDurationMins > 0 ? Math.round(rawDurationMins * 60) : 0;
    let ytThumb: string | null = null;
    let ytDesc: string | null = null;
    const ytKey = (store.vault?.youtubeApiKey || process.env.YOUTUBE_API_KEY || '').trim();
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

    const youtubeTitle = isSeries
      ? cleanTitle
      : /full\s+movie/i.test(cleanTitle)
        ? cleanTitle
        : `${cleanTitle} - Full Movie`;
    if (!isSeries && rawDurationMins > 0 && !hasUploadedVideo && youtubeId && !parsedTmdbId) {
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

    const resolvedYear =
      rawYear >= 1915 && rawYear <= 2035 ? rawYear : tmdb.year || new Date().getFullYear();

    const rawReqGenres = Array.isArray(req.body?.genres)
      ? req.body.genres.map((g: unknown) => String(g || '').trim()).filter(Boolean)
      : [];
    const explicitlyKids = rawReqGenres.some((g: string) => g.toLowerCase() === 'kids');
    const useTmdbGenres =
      !explicitlyKids &&
      (req.body?.useTmdbGenres === true || rawReqGenres.length === 0);
    const movieGenres =
      useTmdbGenres && tmdb.genres.length > 0
        ? tmdb.genres
        : normalizeGenresInput(
            req.body?.genres,
            tmdb.genres.length > 0 ? tmdb.genres : [category.split(' ')[0]]
          );
    const isKidsContent = movieGenres.some((g) => g.toLowerCase() === 'kids');
    const ageRating = normalizeAgeRating(req.body?.ageRating);
    const rawLegalSource = String(req.body?.legalSource || '').trim();
    const movieDescription =
      rawDescription ||
      tmdb.overview ||
      ytDesc ||
      'Full-length feature presentation.';
    const resolvedLegalSource =
      rawLegalSource === 'catalog_only' || isKidsContent
        ? null
        : inferLegalSourceFromMetadata({
            legalSource: rawLegalSource || undefined,
            category,
            genres: movieGenres,
            year: resolvedYear,
            title: cleanTitle,
            description: movieDescription,
          });

    const resolvedPosterUrl = resolvePosterUrl(
      (hasUploadedPoster ? rawPosterUrl : '') ||
        String(req.body?.posterUrl || req.body?.poster_url || '').trim() ||
        tmdb.posterUrl ||
        ytThumb ||
        '',
      category
    );
    const resolvedBackdropUrl = resolvePosterUrl(
      String(req.body?.backdropUrl || '').trim() ||
        tmdb.backdropUrl ||
        (hasUploadedPoster ? rawPosterUrl : '') ||
        resolvedPosterUrl,
      category
    );
    const resolvedRating =
      typeof req.body?.rating === 'number' && req.body.rating > 0
        ? Number(Number(req.body.rating).toFixed(1))
        : tmdb.rating || 0;
    const resolvedYoutubeUrl = youtubeInput
      ? buildYouTubeWatchUrl(youtubeInput)
      : youtubeId
        ? buildYouTubeWatchUrl(youtubeId)
        : '';

    const resolvedVoteCount =
      typeof req.body?.voteCount === 'number' && Number.isFinite(req.body.voteCount) && req.body.voteCount >= 0
        ? Math.round(req.body.voteCount)
        : 0;
    const resolvedPopularity =
      typeof req.body?.popularity === 'number' && Number.isFinite(req.body.popularity) && req.body.popularity >= 0
        ? Number(req.body.popularity.toFixed(2))
        : 0;
    const resolvedDurationLabel =
      typeof req.body?.durationLabel === 'string' && req.body.durationLabel.trim()
        ? req.body.durationLabel.trim()
        : durationSeconds > 0
          ? formatDuration(durationSeconds)
          : '';
    const resolvedCast =
      Array.isArray(req.body?.cast) && req.body.cast.length > 0
        ? req.body.cast.slice(0, 10)
        : Array.isArray(req.body?.casts) && req.body.casts.length > 0
          ? req.body.casts.slice(0, 10)
          : Array.isArray(tmdb.cast)
            ? tmdb.cast.slice(0, 10)
            : [];

    const resolvedType: 'movie' | 'series' = isSeries ? 'series' : 'movie';
    const resolvedRuntime =
      typeof req.body?.runtime === 'number' && Number.isFinite(req.body.runtime) && req.body.runtime > 0
        ? Math.round(req.body.runtime)
        : durationSeconds > 0
          ? Math.round(durationSeconds / 60)
          : undefined;
    const resolvedTrailerUrl =
      typeof req.body?.trailerUrl === 'string' && req.body.trailerUrl.trim()
        ? req.body.trailerUrl.trim()
        : tmdb.trailerYoutubeId
          ? buildYouTubeWatchUrl(tmdb.trailerYoutubeId)
          : undefined;
    const resolvedNumberOfSeasons =
      typeof req.body?.numberOfSeasons === 'number' && Number.isFinite(req.body.numberOfSeasons) && req.body.numberOfSeasons > 0
        ? Math.round(req.body.numberOfSeasons)
        : undefined;
    const resolvedNumberOfEpisodes =
      typeof req.body?.numberOfEpisodes === 'number' && Number.isFinite(req.body.numberOfEpisodes) && req.body.numberOfEpisodes > 0
        ? Math.round(req.body.numberOfEpisodes)
        : undefined;
    const resolvedSeasons = Array.isArray(req.body?.seasons) ? req.body.seasons : undefined;
    const resolvedStatus =
      typeof req.body?.status === 'string' && req.body.status.trim()
        ? req.body.status.trim()
        : undefined;

    console.log('Saving to DB:', {
      type: resolvedType,
      tmdb_id: tmdb.tmdbId || parsedTmdbId || null,
      year: resolvedYear || null,
      duration: resolvedDurationLabel || null,
      casts: resolvedCast.length,
    });

    const sbInsert = await insertMovieToSupabase({
      title: cleanTitle,
      category,
      youtube_url: resolvedYoutubeUrl,
      genres: movieGenres,
      age_rating: ageRating,
      description: movieDescription,
      poster_url: resolvedPosterUrl,
      video_url: hasUploadedVideo ? rawVideoUrl : undefined,
      type: resolvedType,
      year: resolvedYear > 0 ? resolvedYear : undefined,
      tmdb_id: tmdb.tmdbId || parsedTmdbId || undefined,
      duration: resolvedDurationLabel || undefined,
      duration_seconds: durationSeconds > 0 ? durationSeconds : undefined,
      runtime: resolvedRuntime,
      backdrop_url: resolvedBackdropUrl || undefined,
      trailer_url: resolvedTrailerUrl,
      vote_count: resolvedVoteCount > 0 ? resolvedVoteCount : undefined,
      number_of_seasons: resolvedNumberOfSeasons,
      number_of_episodes: resolvedNumberOfEpisodes,
      seasons: resolvedSeasons,
      status: resolvedStatus,
      casts: resolvedCast.length > 0 ? resolvedCast : undefined,
    }).catch(() => ({ ok: false, movie: undefined, table: undefined, error: 'Offline fallback' }));

    const newMovie: MovieItem = {
      id: (sbInsert.ok && sbInsert.movie?.id) ? sbInsert.movie.id : `mov-${crypto.randomUUID().slice(0, 8)}`,
      youtubeId,
      youtubeUrl: resolvedYoutubeUrl || undefined,
      trailerYoutubeId: tmdb.trailerYoutubeId || undefined,
      trailerUrl: resolvedTrailerUrl,
      videoType: hasUploadedVideo ? requestedVideoType : 'youtube',
      videoUrl: hasUploadedVideo ? rawVideoUrl : undefined,
      tmdbId: tmdb.tmdbId || parsedTmdbId || undefined,
      type: resolvedType,
      runtime: resolvedRuntime,
      numberOfSeasons: resolvedNumberOfSeasons,
      numberOfEpisodes: resolvedNumberOfEpisodes,
      seasons: resolvedSeasons,
      status: resolvedStatus,
      legalSource: resolvedLegalSource || undefined,
      title: cleanTitle,
      youtubeTitle,
      year: resolvedYear,
      durationSeconds,
      durationLabel: resolvedDurationLabel,
      rating: 0,
      voteCount: resolvedVoteCount,
      popularity: resolvedPopularity,
      ageRating,
      genres: movieGenres,
      category,
      description: movieDescription,
      posterUrl: resolvedPosterUrl,
      backdropUrl: resolvedBackdropUrl,
      channelTitle: 'StreamWilly',
      approved: true,
      frontPage: req.body?.frontPage !== false,
      trending: true,
      createdAt: new Date().toISOString(),
      views: 0,
      uploadedAt: 'Just now',
      cast: resolvedCast,
    };

    store.movies.unshift(newMovie);

    let createdTrailer: AdminTrailer | null = null;
    if (
      resolvedLegalSource &&
      (tmdb.trailerYoutubeId || hasUploadedVideo || youtubeId)
    ) {
      const normMovieTitle = normalizeLegalMatchTitle(newMovie.title);
      const existingTrailer = store.trailers.find(
        (t) =>
          (newMovie.tmdbId && t.tmdbId === newMovie.tmdbId) ||
          (normMovieTitle && normalizeLegalMatchTitle(t.title) === normMovieTitle)
      );

      if (existingTrailer) {
        existingTrailer.linkedMovieId = newMovie.id;
        existingTrailer.isUpcoming = false;
        existingTrailer.legalSource = resolvedLegalSource;
        if (!existingTrailer.posterUrl) {
          existingTrailer.posterUrl = newMovie.posterUrl;
        }
        createdTrailer = existingTrailer;
      } else {
        const trailerUsesYoutube = Boolean(tmdb.trailerYoutubeId || (!hasUploadedVideo && youtubeId));
        createdTrailer = {
          id: `trl-${crypto.randomUUID().slice(0, 8)}`,
          tmdbId: newMovie.tmdbId,
          mediaType: 'movie',
          isUpcoming: false,
          linkedMovieId: newMovie.id,
          legalSource: resolvedLegalSource,
          title: `${newMovie.title} — Official Trailer`,
          youtubeId: tmdb.trailerYoutubeId || (!hasUploadedVideo ? youtubeId : ''),
          videoType: trailerUsesYoutube ? 'youtube' : 'upload',
          videoUrl: !trailerUsesYoutube && hasUploadedVideo ? rawVideoUrl : undefined,
          category: newMovie.category,
          year: newMovie.year,
          description: newMovie.description,
          posterUrl: newMovie.posterUrl,
          createdAt: new Date().toISOString(),
        };
        store.trailers.unshift(createdTrailer);
      }

      if (normMovieTitle) {
        for (const reqEntry of store.requests) {
          if (normalizeLegalMatchTitle(reqEntry.title) === normMovieTitle) {
            reqEntry.status = 'fulfilled';
          }
        }
      }
    }

    saveStore(store);
    res.status(201).json({
      movie: newMovie,
      createdTrailer,
      supabaseSaved: true,
      supabaseTable: sbInsert.table,
      stats: computeAdminStats(store),
    });
  });

  // Protected: Approve, toggle Front Page, or update Genres / Age Rating
  app.patch('/api/admin/movies/:id', requireAdminAuth, async (req, res) => {
    const movieId = String(req.params.id || '').trim();
    const movie = store.movies.find((m) => m.id === movieId);
    const isExternalCatalogId =
      movieId.startsWith('sb-') || movieId.startsWith('tmdb-');

    if (!movie && !isExternalCatalogId) {
      res.status(404).json({ error: 'Movie not found' });
      return;
    }

    const syncFrontPageFlag = (id: string, enabled: boolean) => {
      store.frontPageOverrides = store.frontPageOverrides || {};
      store.frontPageOverrides[id] = enabled;
      const currentIds = Array.isArray(store.frontPageIds)
        ? [...store.frontPageIds]
        : [];
      if (enabled) {
        if (!currentIds.includes(id)) {
          currentIds.push(id);
        }
        store.frontPageIds = currentIds;
      } else {
        store.frontPageIds = currentIds.filter((item) => item !== id);
      }
    };

    if (movie) {
      if (typeof req.body?.approved === 'boolean') {
        movie.approved = req.body.approved;
      }
      if (typeof req.body?.frontPage === 'boolean') {
        movie.frontPage = req.body.frontPage;
        syncFrontPageFlag(movie.id, req.body.frontPage);
      }
      if (req.body?.genres !== undefined) {
        movie.genres = normalizeGenresInput(req.body.genres, movie.genres);
      }
      if (req.body?.ageRating !== undefined) {
        movie.ageRating = normalizeAgeRating(req.body.ageRating);
      }
      const incomingCast = Array.isArray(req.body?.cast)
        ? req.body.cast
        : Array.isArray(req.body?.casts)
          ? req.body.casts
          : undefined;
      if (incomingCast) {
        movie.cast = incomingCast.slice(0, 10);
      }
      if (typeof req.body?.rating === 'number' && Number.isFinite(req.body.rating)) {
        movie.rating = Number(Math.max(0, Math.min(10, req.body.rating)).toFixed(1));
      }
      if (typeof req.body?.voteCount === 'number' && Number.isFinite(req.body.voteCount) && req.body.voteCount >= 0) {
        movie.voteCount = Math.round(req.body.voteCount);
      }
      if (typeof req.body?.popularity === 'number' && Number.isFinite(req.body.popularity) && req.body.popularity >= 0) {
        movie.popularity = Number(req.body.popularity.toFixed(2));
      }
      if (typeof req.body?.year === 'number' && Number.isFinite(req.body.year)) {
        movie.year = Math.round(req.body.year);
      }
      if (
        typeof req.body?.durationSeconds === 'number' &&
        Number.isFinite(req.body.durationSeconds) &&
        req.body.durationSeconds >= 0
      ) {
        movie.durationSeconds = Math.round(req.body.durationSeconds);
      }
      if (typeof req.body?.durationLabel === 'string') {
        movie.durationLabel = req.body.durationLabel.trim();
      }
      if (typeof req.body?.posterUrl === 'string' && req.body.posterUrl.trim()) {
        movie.posterUrl = req.body.posterUrl.trim();
      }
      if (typeof req.body?.backdropUrl === 'string' && req.body.backdropUrl.trim()) {
        movie.backdropUrl = req.body.backdropUrl.trim();
      }
      if (typeof req.body?.description === 'string' && req.body.description.trim()) {
        movie.description = req.body.description.trim();
      }
      if (typeof req.body?.trailerYoutubeId === 'string' && req.body.trailerYoutubeId.trim()) {
        movie.trailerYoutubeId = req.body.trailerYoutubeId.trim();
      }
      if (typeof req.body?.trailerUrl === 'string' && req.body.trailerUrl.trim()) {
        movie.trailerUrl = req.body.trailerUrl.trim();
      }
      if (req.body?.type === 'movie' || req.body?.type === 'series') {
        movie.type = req.body.type;
      }
      if (typeof req.body?.runtime === 'number' && Number.isFinite(req.body.runtime) && req.body.runtime > 0) {
        movie.runtime = Math.round(req.body.runtime);
      }
      if (typeof req.body?.numberOfSeasons === 'number' && Number.isFinite(req.body.numberOfSeasons) && req.body.numberOfSeasons > 0) {
        movie.numberOfSeasons = Math.round(req.body.numberOfSeasons);
      }
      if (typeof req.body?.numberOfEpisodes === 'number' && Number.isFinite(req.body.numberOfEpisodes) && req.body.numberOfEpisodes > 0) {
        movie.numberOfEpisodes = Math.round(req.body.numberOfEpisodes);
      }
      if (Array.isArray(req.body?.seasons)) {
        movie.seasons = req.body.seasons;
      }
      if (typeof req.body?.status === 'string') {
        movie.status = req.body.status.trim();
      }
      if (typeof req.body?.views === 'number' && Number.isFinite(req.body.views) && req.body.views >= 0) {
        movie.views = Math.floor(req.body.views);
      }
      saveStore(store);
      res.json({
        movie,
        frontPageIds: store.frontPageIds || [],
        frontPageOverrides: store.frontPageOverrides || {},
        stats: computeAdminStats(store),
      });
      return;
    }

    if (typeof req.body?.frontPage === 'boolean') {
      syncFrontPageFlag(movieId, req.body.frontPage);
      saveStore(store);
    }
    res.json({
      movie: {
        id: movieId,
        frontPage:
          typeof req.body?.frontPage === 'boolean' ? req.body.frontPage : undefined,
      },
      frontPageIds: store.frontPageIds || [],
      frontPageOverrides: store.frontPageOverrides || {},
      stats: computeAdminStats(store),
    });
  });

  // Public: Increment real view count after >30s playback
  app.post('/api/movies/:id/view', (req, res) => {
    const movieId = String(req.params.id || '').trim();
    const movie = store.movies.find((m) => m.id === movieId);
    if (movie) {
      movie.views = Math.max(0, Number(movie.views) || 0) + 1;
      saveStore(store);
      res.json({ ok: true, id: movieId, views: movie.views });
      return;
    }
    const series = store.series.find((s) => s.id === movieId);
    if (series) {
      series.views = Math.max(0, Number(series.views) || 0) + 1;
      saveStore(store);
      res.json({ ok: true, id: movieId, views: series.views });
      return;
    }
    res.status(404).json({ ok: false, error: 'Title not found' });
  });

  app.put('/api/admin/front-page', requireAdminAuth, (req, res) => {
    const resetAuto = req.body?.resetAuto === true;
    if (resetAuto) {
      store.heroBanner = { ...DEFAULT_HERO_BANNER_CONFIG };
      store.frontPageBannerText = '';
      store.frontPagePinnedIds = [];
      store.frontPageIds = [];
      store.frontPageOverrides = {};
      for (const m of store.movies) {
        m.frontPage = true;
      }
      for (const s of store.series) {
        s.frontPage = true;
      }
      saveStore(store);
      res.json({
        heroBanner: store.heroBanner,
        frontPageBannerText: '',
        frontPagePinnedIds: [],
        frontPageIds: [],
        frontPageOverrides: {},
      });
      return;
    }

    if (req.body?.heroBanner && typeof req.body.heroBanner === 'object') {
      const nextHero = sanitizeHeroBannerConfig(req.body.heroBanner);
      store.heroBanner = nextHero;
      store.frontPageBannerText = nextHero.bannerText || '';
      store.frontPagePinnedIds = nextHero.pinnedId ? [nextHero.pinnedId] : [];
      const enabledIds = nextHero.items
        .filter((i) => i.enabled && i.itemType !== 'ad')
        .map((i) => i.id);
      store.frontPageIds = enabledIds;
      const enabledSet = new Set(enabledIds);
      const overrides: Record<string, boolean> = {};
      for (const entry of nextHero.items) {
        if (entry.itemType !== 'ad') {
          overrides[entry.id] = entry.enabled;
        }
      }
      for (const m of store.movies) {
        if (typeof overrides[m.id] === 'boolean') m.frontPage = overrides[m.id];
        else if (enabledIds.length > 0) m.frontPage = enabledSet.has(m.id);
      }
      for (const s of store.series) {
        if (typeof overrides[s.id] === 'boolean') s.frontPage = overrides[s.id];
        else if (enabledIds.length > 0) s.frontPage = enabledSet.has(s.id);
      }
      store.frontPageOverrides = overrides;
      saveStore(store);
      res.json({
        heroBanner: store.heroBanner,
        frontPageBannerText: store.frontPageBannerText,
        frontPagePinnedIds: store.frontPagePinnedIds,
        frontPageIds: store.frontPageIds,
        frontPageOverrides: store.frontPageOverrides,
      });
      return;
    }

    const rawIds: unknown[] = Array.isArray(req.body?.frontPageIds)
      ? req.body.frontPageIds
      : [];
    const cleanIds = Array.from(
      new Set(
        rawIds
          .map((id) => String(id || '').trim())
          .filter(Boolean)
      )
    ).slice(0, 12);

    store.frontPageIds = cleanIds;
    const pinnedSet = new Set(cleanIds);
    const overrides: Record<string, boolean> = {};
    for (const id of cleanIds) {
      overrides[id] = true;
    }
    for (const m of store.movies) {
      const active = pinnedSet.has(m.id);
      m.frontPage = active;
      overrides[m.id] = active;
    }
    for (const s of store.series) {
      const active = pinnedSet.has(s.id);
      s.frontPage = active;
      overrides[s.id] = active;
    }
    store.frontPageOverrides = overrides;
    saveStore(store);
    res.json({
      heroBanner: store.heroBanner || { ...DEFAULT_HERO_BANNER_CONFIG },
      frontPageBannerText: store.frontPageBannerText || '',
      frontPagePinnedIds: store.frontPagePinnedIds || [],
      frontPageIds: store.frontPageIds,
      frontPageOverrides: store.frontPageOverrides,
    });
  });

  app.delete('/api/admin/movies/:id', requireAdminAuth, async (req, res) => {
    const targetMovie = store.movies.find((m) => m.id === req.params.id);
    await deleteMovieFromSupabase({
      id: req.params.id,
      title: targetMovie?.title,
    }).catch(() => {});

    const before = store.movies.length;
    store.movies = store.movies.filter((m) => m.id !== req.params.id);
    if (store.movies.length === before && !req.params.id.startsWith('sb-')) {
      res.status(404).json({ error: 'Movie not found' });
      return;
    }
    for (const trl of store.trailers) {
      if (trl.linkedMovieId === req.params.id) {
        delete trl.linkedMovieId;
        trl.isUpcoming = true;
      }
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

    const parsedGenres = normalizeGenresInput(
      req.body?.genres || genresInput,
      tmdb.genres.length > 0 ? tmdb.genres : ['Thriller', 'Drama']
    );
    const ageRating = normalizeAgeRating(req.body?.ageRating);
    const rawLegalSource = String(req.body?.legalSource || '').trim();
    const seriesDesc =
      rawDescription || tmdb.overview || 'Full-length episodic series.';
    const resolvedLegalSource =
      rawLegalSource === 'catalog_only'
        ? null
        : inferLegalSourceFromMetadata({
            legalSource: rawLegalSource || undefined,
            category,
            genres: parsedGenres,
            year: resolvedYear,
            title: resolvedTitle,
            description: seriesDesc,
          });

    const newSeries: SeriesItem = {
      id: `ser-${crypto.randomUUID().slice(0, 8)}`,
      tmdbId: tmdb.tmdbId || parsedTmdbId || undefined,
      trailerYoutubeId: tmdb.trailerYoutubeId || undefined,
      legalSource: resolvedLegalSource || undefined,
      title: resolvedTitle.toUpperCase(),
      year: resolvedYear,
      rating: tmdb.rating || 8.0,
      maturityRating: ageRating === 'All Ages' ? 'G' : ageRating,
      ageRating,
      genres: parsedGenres,
      category,
      description: seriesDesc,
      posterUrl: poster,
      backdropUrl: backdrop,
      approved: true,
      frontPage: true,
      views: 0,
      cast: tmdb.cast,
      seasons: [{ seasonNumber: 1, episodes: initialEpisodes }],
    };

    store.series.unshift(newSeries);

    let createdTrailer: AdminTrailer | null = null;
    if (
      resolvedLegalSource &&
      (tmdb.trailerYoutubeId || hasUploadedVideo || youtubeId)
    ) {
      const normSeriesTitle = normalizeLegalMatchTitle(newSeries.title);
      const existingTrailer = store.trailers.find(
        (t) =>
          (newSeries.tmdbId && t.tmdbId === newSeries.tmdbId) ||
          (normSeriesTitle && normalizeLegalMatchTitle(t.title) === normSeriesTitle)
      );

      if (existingTrailer) {
        existingTrailer.linkedSeriesId = newSeries.id;
        existingTrailer.isUpcoming = false;
        existingTrailer.legalSource = resolvedLegalSource;
        createdTrailer = existingTrailer;
      } else {
        const trailerUsesYoutube = Boolean(tmdb.trailerYoutubeId || (!hasUploadedVideo && youtubeId));
        createdTrailer = {
          id: `trl-${crypto.randomUUID().slice(0, 8)}`,
          tmdbId: newSeries.tmdbId,
          mediaType: 'tv',
          isUpcoming: false,
          linkedSeriesId: newSeries.id,
          legalSource: resolvedLegalSource,
          title: `${resolvedTitle} — Official Trailer`,
          youtubeId: tmdb.trailerYoutubeId || (!hasUploadedVideo ? youtubeId || '' : ''),
          videoType: trailerUsesYoutube ? 'youtube' : 'upload',
          videoUrl: !trailerUsesYoutube && hasUploadedVideo ? rawVideoUrl : undefined,
          category: newSeries.category,
          year: newSeries.year,
          description: newSeries.description,
          posterUrl: newSeries.posterUrl,
          createdAt: new Date().toISOString(),
        };
        store.trailers.unshift(createdTrailer);
      }

      if (normSeriesTitle) {
        for (const reqEntry of store.requests) {
          if (normalizeLegalMatchTitle(reqEntry.title) === normSeriesTitle) {
            reqEntry.status = 'fulfilled';
          }
        }
      }
    }

    saveStore(store);
    res.status(201).json({
      series: newSeries,
      createdTrailer,
      stats: computeAdminStats(store),
    });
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

    // Notify all followers of this series
    const followers = store.follows.filter((f) => f.seriesId === target.id);
    const notifCreatedAt = new Date().toISOString();
    for (const flw of followers) {
      store.notifications.unshift({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        userId: flw.userId,
        seriesId: target.id,
        message: `New episode S${seasonNumber}E${episodeNumber} ("${title}") added to ${target.title}`,
        read: false,
        createdAt: notifCreatedAt,
      });
    }

    saveStore(store);

    res.status(201).json({ series: target });
  });

  app.patch('/api/admin/series/:id', requireAdminAuth, (req, res) => {
    const seriesId = String(req.params.id || '').trim();
    const target = store.series.find((s) => s.id === seriesId);
    const isTmdbSeries = seriesId.startsWith('tmdb-');
    if (!target && !isTmdbSeries) {
      res.status(404).json({ error: 'Series not found' });
      return;
    }
    const syncFrontPageFlag = (id: string, enabled: boolean) => {
      store.frontPageOverrides = store.frontPageOverrides || {};
      store.frontPageOverrides[id] = enabled;
      const currentIds = Array.isArray(store.frontPageIds)
        ? [...store.frontPageIds]
        : [];
      if (enabled) {
        if (!currentIds.includes(id)) currentIds.push(id);
        store.frontPageIds = currentIds;
      } else {
        store.frontPageIds = currentIds.filter((item) => item !== id);
      }
    };
    if (target) {
      if (typeof req.body?.approved === 'boolean') {
        target.approved = req.body.approved;
      }
      if (typeof req.body?.frontPage === 'boolean') {
        target.frontPage = req.body.frontPage;
        syncFrontPageFlag(target.id, req.body.frontPage);
      }
      saveStore(store);
      res.json({
        series: target,
        frontPageIds: store.frontPageIds || [],
        frontPageOverrides: store.frontPageOverrides || {},
        stats: computeAdminStats(store),
      });
      return;
    }
    if (typeof req.body?.frontPage === 'boolean') {
      syncFrontPageFlag(seriesId, req.body.frontPage);
      saveStore(store);
    }
    res.json({
      series: {
        id: seriesId,
        frontPage:
          typeof req.body?.frontPage === 'boolean' ? req.body.frontPage : undefined,
      },
      frontPageIds: store.frontPageIds || [],
      frontPageOverrides: store.frontPageOverrides || {},
      stats: computeAdminStats(store),
    });
  });

  app.delete('/api/admin/series/:id', requireAdminAuth, (req, res) => {
    const before = store.series.length;
    store.series = store.series.filter((s) => s.id !== req.params.id);
    if (store.series.length === before) {
      res.status(404).json({ error: 'Series not found' });
      return;
    }
    for (const trl of store.trailers) {
      if (trl.linkedSeriesId === req.params.id) {
        delete trl.linkedSeriesId;
        trl.isUpcoming = true;
      }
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
      : 'Kenyan Movies';
    const rawLegalSource = String(req.body?.legalSource || '').trim();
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

    const resolvedTitle = rawTitle || `${tmdb?.title || 'Spotlight'} — Official Trailer`;
    const resolvedYear = year >= 1915 && year <= 2035 ? year : tmdb?.year || 2025;
    const resolvedDesc =
      description || tmdb?.overview || 'Official legal trailer spotlight on StreamWilly FunZone.';

    if (
      !isLegalFunZoneCandidate({
        title: resolvedTitle,
        description: resolvedDesc,
        category,
        legalSource: rawLegalSource || undefined,
        year: resolvedYear,
      })
    ) {
      res.status(400).json({
        error:
          'FunZone only allows legal full-movie trailers (Archive.org / Public Domain, Nollywood Official, Bollywood Official, China Official / Youku / Tencent, Kenya / Indie, or Cartoons Public Domain). Hollywood or pirated trailers are not allowed.',
      });
      return;
    }

    const resolvedLegalSource =
      inferLegalSourceFromMetadata({
        title: resolvedTitle,
        description: resolvedDesc,
        category,
        legalSource: rawLegalSource || undefined,
        year: resolvedYear,
      }) || undefined;

    const posterByCategory: Record<Exclude<CategoryKey, 'All'>, string> = {
      'Hollywood Action': '/src/assets/images/hero_black_ops_1796499196128.jpg',
      Nollywood: '/src/assets/images/poster_nollywood_drama_1796499197675.jpg',
      Bollywood: '/src/assets/images/poster_bollywood_action_1796499197998.jpg',
      'Kenyan Movies': '/src/assets/images/poster_kenyan_thriller_1796499198424.jpg',
    };

    const rawPosterUrl = String(req.body?.posterUrl || req.body?.poster_url || '').trim();
    const hasUploadedPoster = isSafePosterImageUrl(rawPosterUrl);
    const normTitle = normalizeLegalMatchTitle(resolvedTitle);
    const matchedMovie = store.movies.find(
      (m) =>
        m.approved &&
        !m.isTmdbTrending &&
        ((parsedTmdbId && m.tmdbId === parsedTmdbId) ||
          (normTitle && normalizeLegalMatchTitle(m.title) === normTitle))
    );
    const matchedSeries = !matchedMovie
      ? store.series.find(
          (s) =>
            s.approved &&
            !s.isTmdbTrending &&
            ((parsedTmdbId && s.tmdbId === parsedTmdbId) ||
              (normTitle && normalizeLegalMatchTitle(s.title) === normTitle))
        )
      : undefined;

    const trailer: AdminTrailer = {
      id: `trl-${crypto.randomUUID().slice(0, 8)}`,
      tmdbId: parsedTmdbId || tmdb?.tmdbId || undefined,
      mediaType: matchedSeries ? 'tv' : 'movie',
      isUpcoming: !(matchedMovie || matchedSeries),
      linkedMovieId: matchedMovie?.id,
      linkedSeriesId: matchedSeries?.id,
      legalSource: resolvedLegalSource,
      title: resolvedTitle,
      youtubeId,
      videoType: hasUploadedVideo ? 'upload' : 'youtube',
      videoUrl: hasUploadedVideo ? rawVideoUrl : undefined,
      category,
      year: resolvedYear,
      description: resolvedDesc,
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

  app.patch('/api/admin/reports/:id', requireAdminAuth, (req, res) => {
    const item = store.reports.find((r) => r.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Report not found' });
      return;
    }
    item.status = req.body?.status === 'fixed' ? 'fixed' : 'new';
    saveStore(store);
    res.json({
      report: item,
      reports: store.reports,
      dashboardV2: computeAdminDashboardV2(store),
    });
  });

  app.delete('/api/admin/reports/:id', requireAdminAuth, (req, res) => {
    store.reports = store.reports.filter((r) => r.id !== req.params.id);
    saveStore(store);
    res.json({
      reports: store.reports,
      dashboardV2: computeAdminDashboardV2(store),
    });
  });

  app.patch('/api/admin/messages/:id', requireAdminAuth, (req, res) => {
    const item = store.contactMessages.find((m) => m.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Message not found' });
      return;
    }
    item.read = req.body?.read !== false;
    saveStore(store);
    res.json({
      messageItem: item,
      messages: store.contactMessages,
      dashboardV2: computeAdminDashboardV2(store),
    });
  });

  app.delete('/api/admin/messages/:id', requireAdminAuth, (req, res) => {
    store.contactMessages = store.contactMessages.filter((m) => m.id !== req.params.id);
    saveStore(store);
    res.json({
      messages: store.contactMessages,
      dashboardV2: computeAdminDashboardV2(store),
    });
  });

  // Protected: Manage Local Business Ads (Pre-Roll up to 30s + Home Feed + Hero Banner Ads)
  app.post('/api/admin/local-ads', requireAdminAuth, (req, res) => {
    const businessName = String(req.body?.businessName || '').trim();
    const businessPhone = String(req.body?.businessPhone || '').trim();
    const linkType =
      req.body?.linkType === 'phone' || req.body?.linkType === 'whatsapp'
        ? req.body.linkType
        : 'website';
    const tagline = String(req.body?.tagline || '').trim();
    const rawLinkUrl = String(req.body?.linkUrl || '').trim();
    const videoUrlInput = String(req.body?.videoUrl || '').trim();
    const imageUrlInput = String(req.body?.imageUrl || '').trim();
    const rawDuration = Number(req.body?.durationSeconds || 0);
    const position =
      req.body?.position === 'feed' ||
      req.body?.position === 'both' ||
      req.body?.position === 'top_home' ||
      req.body?.position === 'in_feed'
        ? req.body.position
        : 'preroll';
    const movieScope =
      req.body?.movieScope === 'selected' || req.body?.movieScope === 'off'
        ? req.body.movieScope
        : 'all';
    const selectedMovieIds = Array.isArray(req.body?.selectedMovieIds)
      ? req.body.selectedMovieIds.map((x: unknown) => String(x || '').trim()).filter(Boolean)
      : [];
    const preRollEnabled = req.body?.preRollEnabled !== false;
    const frequency =
      req.body?.frequency === 'daily' || req.body?.frequency === 'hourly'
        ? req.body.frequency
        : 'every';
    const durationDays = Number(req.body?.durationDays || 0) || undefined;
    const startDate = String(req.body?.startDate || '').trim() || undefined;
    const endDate = String(req.body?.endDate || '').trim() || undefined;
    const showOnFrontPage = req.body?.showOnFrontPage !== false;

    if (!businessName) {
      res.status(400).json({ error: 'Business Name is required.' });
      return;
    }
    if (!videoUrlInput && !imageUrlInput) {
      res.status(400).json({
        error: 'Upload or paste either an Ad Video (up to 30 sec) or an Ad Poster Image.',
      });
      return;
    }
    if (videoUrlInput && !isSafeLocalVideoUrl(videoUrlInput) && !isSafeHttpUrl(videoUrlInput)) {
      res.status(400).json({ error: 'Please provide a valid MP4/WebM/MOV ad video URL.' });
      return;
    }
    if (imageUrlInput && !isSafePosterImageUrl(imageUrlInput) && !isSafeHttpUrl(imageUrlInput)) {
      res.status(400).json({ error: 'Please provide a valid Ad poster image URL.' });
      return;
    }
    if (videoUrlInput && Number.isFinite(rawDuration) && rawDuration > 30) {
      res.status(400).json({ error: 'Video must be 30 sec or less' });
      return;
    }

    const derivedLink =
      rawLinkUrl ||
      buildAdClickHref({
        id: 'temp',
        businessName,
        businessPhone,
        linkType,
        linkUrl: rawLinkUrl,
        position,
        active: true,
        createdAt: new Date().toISOString(),
      });

    if (!derivedLink || (linkType === 'website' && !isSafeHttpUrl(derivedLink) && !businessPhone)) {
      res.status(400).json({ error: 'Enter a Phone/WhatsApp number or valid https:// Website Link.' });
      return;
    }

    const newAd: LocalAd = {
      id: `ad-${crypto.randomUUID().slice(0, 8)}`,
      businessName,
      businessPhone: businessPhone || undefined,
      linkType,
      tagline: tagline || 'Local Partner',
      videoUrl: videoUrlInput || undefined,
      imageUrl: imageUrlInput || undefined,
      durationSeconds: videoUrlInput
        ? Math.min(30, Math.max(7, Math.ceil(rawDuration || 15)))
        : 10,
      linkUrl: derivedLink,
      position,
      movieScope,
      selectedMovieIds,
      preRollEnabled,
      frequency,
      durationDays,
      startDate,
      endDate,
      showOnFrontPage,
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
    if (typeof req.body?.preRollEnabled === 'boolean') {
      ad.preRollEnabled = req.body.preRollEnabled;
    }
    if (typeof req.body?.showOnFrontPage === 'boolean') {
      ad.showOnFrontPage = req.body.showOnFrontPage;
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
    startVisitorCleanupScheduler(store);
  });
}

startServer();
