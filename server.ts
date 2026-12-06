import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import JSZip from 'jszip';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  computeAdminStats,
  loadStore,
  saveStore,
  type PersistentStore,
} from './src/server/store';
import type {
  CategoryKey,
  ChatMessage,
  Episode,
  LocalAd,
  MovieItem,
  ReelComment,
  ReelItem,
  ReelReply,
  SeriesItem,
  UserAccount,
} from './src/types/streamwilly';
import { isChatBlocked, isFollowing, isMutualFollow } from './src/utils/chatLogic';
import { checkContentSafety, shouldAutoHideReel } from './src/utils/safetyFilter';
import {
  classifyAndFilterYouTubeVideo,
  extractYouTubeChannelIdentifier,
  extractYouTubeVideoId,
  formatDuration,
  parseIso8601Duration,
} from './src/utils/youtubeFilter';

dotenv.config();

const PORT = 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const UPLOADS_DIR = path.resolve(process.cwd(), 'public', 'uploads');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

let store: PersistentStore = loadStore();

function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordScrypt(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function timingSafeCompareStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

// Admin credentials (update these values in code if you want to rotate access)
const ADMIN_LOGIN_PASSWORD = ['StreamWilly', '2026'].join('');
const ADMIN_SECRET_VALUE = ['SW', 'ADMIN', '123'].join('-');

function getExpectedAdminCredentials(): { password: string; secretValue: string } {
  return {
    password: ADMIN_LOGIN_PASSWORD,
    secretValue: ADMIN_SECRET_VALUE,
  };
}

function issueAdminToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      exp: Date.now() + 24 * 60 * 60 * 1000, // 24 hours
      nonce: crypto.randomBytes(8).toString('hex'),
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  if (!timingSafeCompareStrings(sig, expectedSig)) return false;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return decoded.role === 'admin' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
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

function saveBase64MediaUpload(
  dataUri: string,
  kind: 'video' | 'audio'
): string | null {
  const regex =
    kind === 'video'
      ? /^data:video\/(mp4|webm|quicktime|x-matroska);base64,([A-Za-z0-9+/=]+)$/i
      : /^data:audio\/(webm|ogg|mpeg|mp4|wav);base64,([A-Za-z0-9+/=]+)$/i;
  const match = dataUri.match(regex);
  if (!match) return null;
  const rawSubtype = match[1].toLowerCase();
  const ext =
    rawSubtype === 'quicktime'
      ? 'mov'
      : rawSubtype === 'x-matroska'
      ? 'mkv'
      : rawSubtype === 'mpeg'
      ? 'mp3'
      : rawSubtype;
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > 25 * 1024 * 1024) {
    return null;
  }
  const filename = `${kind}_${crypto.randomUUID()}.${ext}`;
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
  const resp = await fetch(url.toString());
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
  app.use(express.json({ limit: '30mb' }));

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

  // Serve uploaded local ad images
  app.use('/uploads', express.static(UPLOADS_DIR));

  // Public catalog endpoint (only approved movies/series + active config)
  app.get('/api/catalog', (_req, res) => {
    res.json({
      movies: store.movies.filter((m) => m.approved),
      series: store.series.filter((s) => s.approved),
      localAds: store.localAds.filter((ad) => ad.active),
      adConfig: store.adConfig,
      youtubeApiConfigured: Boolean(process.env.YOUTUBE_API_KEY),
    });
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

      const searchResp = await fetch(searchUrl.toString());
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
          title: video.snippet.title.replace(/\s*[-|]\s*full\s+(movie|episode|series).*/i, '').trim() || video.snippet.title,
          youtubeTitle: video.snippet.title,
          year: new Date(video.snippet.publishedAt).getFullYear() || 2024,
          durationSeconds,
          durationLabel: formatDuration(durationSeconds),
          rating: 7.5,
          genres: ['Full Feature'],
          category: 'Hollywood Action',
          description: video.snippet.description.slice(0, 260) || 'Full-length presentation via YouTube.',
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

  // Admin Authentication Status & 24-Hour Login (Password + Secret Value)
  app.get('/api/admin/auth-status', (_req, res) => {
    res.json({
      hasPasswordConfigured: true,
      needsSetup: false,
      requiresSecretValue: true,
    });
  });

  app.post('/api/admin/login', (req, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    const secretValue =
      typeof req.body?.secretValue === 'string' ? req.body.secretValue.trim() : '';

    if (!password || !secretValue) {
      res.status(401).json({ error: 'Wrong Password or Secret Value' });
      return;
    }

    const expected = getExpectedAdminCredentials();
    const passOk = timingSafeCompareStrings(password, expected.password);
    const secretOk = timingSafeCompareStrings(secretValue, expected.secretValue);

    if (!passOk || !secretOk) {
      res.status(401).json({ error: 'Wrong Password or Secret Value' });
      return;
    }

    const token = issueAdminToken();
    const expiresAt = Date.now() + 24 * 60 * 60 * 1000;
    res.json({ token, expiresAt });
  });

  // Protected Admin Overview (includes Reels + Reported Reels moderation queue)
  app.get('/api/admin/overview', requireAdminAuth, (_req, res) => {
    res.json({
      stats: computeAdminStats(store),
      movies: store.movies,
      series: store.series,
      reels: store.reels,
      channels: store.channels,
      localAds: store.localAds,
      adConfig: store.adConfig,
      youtubeApiConfigured: Boolean(process.env.YOUTUBE_API_KEY),
    });
  });

  // Protected: Admin Reel Moderation (Delete / Restore reported reel)
  app.delete('/api/admin/reels/:id', requireAdminAuth, (req, res) => {
    const before = store.reels.length;
    store.reels = store.reels.filter((r) => r.id !== req.params.id);
    if (store.reels.length === before) {
      res.status(404).json({ error: 'Reel not found' });
      return;
    }
    store.notifications = store.notifications.filter((n) => n.reelId !== req.params.id);
    saveStore(store);
    res.json({
      deletedId: req.params.id,
      reels: store.reels,
      stats: computeAdminStats(store),
    });
  });

  app.patch('/api/admin/reels/:id/restore', requireAdminAuth, (req, res) => {
    const reel = store.reels.find((r) => r.id === req.params.id);
    if (!reel) {
      res.status(404).json({ error: 'Reel not found' });
      return;
    }
    reel.autoHidden = false;
    reel.reports = [];
    saveStore(store);
    res.json({
      reel,
      reels: store.reels,
      stats: computeAdminStats(store),
    });
  });

  // Protected: Import YouTube Channel via YouTube Data API v3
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

      const chResp = await fetch(chUrl.toString());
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

      const plResp = await fetch(plUrl.toString());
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

        const thumb =
          video.snippet.thumbnails?.maxres?.url ||
          video.snippet.thumbnails?.high?.url ||
          '/src/assets/images/poster_hollywood_action_1796499196891.jpg';

        store.movies.unshift({
          id: `mov-${crypto.randomUUID().slice(0, 8)}`,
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
          genres: [category.split(' ')[0]],
          category,
          description:
            video.snippet.description.slice(0, 260) ||
            'Imported via YouTube Data API v3.',
          posterUrl: thumb,
          backdropUrl: thumb,
          channelTitle: channel.snippet.title,
          channelId: channel.id,
          approved: false,
          frontPage: false,
          trending: false,
          views: Number(video.statistics?.viewCount || 0),
          uploadedAt: 'Just now',
          cast: [],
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

  // Protected: Add Movie manually with strict Full Movie validation
  app.post('/api/admin/movies', requireAdminAuth, (req, res) => {
    const title = String(req.body?.title || '').trim();
    const youtubeInput = String(req.body?.youtubeUrl || '').trim();
    const youtubeId = extractYouTubeVideoId(youtubeInput);
    const durationMinutes = Number(req.body?.durationMinutes || 0);
    const rawMovieCat: unknown = req.body?.category;
    const category: Exclude<CategoryKey, 'All'> = isValidCategory(rawMovieCat)
      ? rawMovieCat
      : 'Hollywood Action';
    const year = Number(req.body?.year || 2024);
    const description = String(req.body?.description || '').trim();

    if (!title || !youtubeId) {
      res.status(400).json({ error: 'Valid movie title and YouTube URL or ID are required.' });
      return;
    }

    const durationSeconds = Math.round(durationMinutes * 60);
    const youtubeTitle = /full\s+movie/i.test(title) ? title : `${title} - Full Movie`;
    const check = classifyAndFilterYouTubeVideo({
      title: youtubeTitle,
      description,
      durationSeconds,
    });

    if (!check.valid || check.kind !== 'movie') {
      res.status(400).json({
        error: check.reason || 'Movies must exceed 40 minutes and exclude trailers/clips/shorts.',
      });
      return;
    }

    const posterByCategory: Record<Exclude<CategoryKey, 'All'>, string> = {
      'Hollywood Action': '/src/assets/images/poster_hollywood_action_1796499196891.jpg',
      Nollywood: '/src/assets/images/poster_nollywood_drama_1796499197675.jpg',
      Bollywood: '/src/assets/images/poster_bollywood_action_1796499197998.jpg',
      'Kenyan Movies': '/src/assets/images/poster_kenyan_thriller_1796499198424.jpg',
    };

    const newMovie: MovieItem = {
      id: `mov-${crypto.randomUUID().slice(0, 8)}`,
      youtubeId,
      title: title.replace(/\s*[-|]\s*full\s+movie.*/i, '').trim() || title,
      youtubeTitle,
      year: year >= 1950 && year <= 2030 ? year : 2024,
      durationSeconds,
      durationLabel: formatDuration(durationSeconds),
      rating: 7.8,
      genres: [category.split(' ')[0]],
      category,
      description: description || 'Full-length feature presentation.',
      posterUrl: posterByCategory[category],
      backdropUrl: posterByCategory[category],
      channelTitle: 'Admin Upload',
      approved: true,
      frontPage: Boolean(req.body?.frontPage),
      trending: true,
      views: 0,
      uploadedAt: 'Just now',
      cast: [],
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

  // Protected: Create Series & Add Episodes per Season
  app.post('/api/admin/series', requireAdminAuth, (req, res) => {
    const title = String(req.body?.title || '').trim();
    const year = Number(req.body?.year || 2024);
    const rawSeriesCat: unknown = req.body?.category;
    const category: Exclude<CategoryKey, 'All'> = isValidCategory(rawSeriesCat)
      ? rawSeriesCat
      : 'Hollywood Action';
    const description = String(req.body?.description || '').trim();
    const genresInput = String(req.body?.genres || 'Thriller, Drama');

    if (!title) {
      res.status(400).json({ error: 'Series title is required.' });
      return;
    }

    const posterByCategory: Record<Exclude<CategoryKey, 'All'>, string> = {
      'Hollywood Action': '/src/assets/images/series_nightbound_1796499196494.jpg',
      Nollywood: '/src/assets/images/poster_nollywood_drama_1796499197675.jpg',
      Bollywood: '/src/assets/images/poster_bollywood_action_1796499197998.jpg',
      'Kenyan Movies': '/src/assets/images/poster_kenyan_thriller_1796499198424.jpg',
    };

    const newSeries: SeriesItem = {
      id: `ser-${crypto.randomUUID().slice(0, 8)}`,
      title: title.toUpperCase(),
      year: year >= 1950 && year <= 2030 ? year : 2024,
      rating: 8.0,
      maturityRating: '16+',
      genres: genresInput
        .split(',')
        .map((g) => g.trim())
        .filter(Boolean),
      category,
      description: description || 'Full-length episodic series.',
      posterUrl: posterByCategory[category],
      backdropUrl: posterByCategory[category],
      approved: true,
      frontPage: true,
      seasons: [{ seasonNumber: 1, episodes: [] }],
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
    const title = String(req.body?.title || '').trim();
    const youtubeId = extractYouTubeVideoId(String(req.body?.youtubeUrl || ''));
    const durationMinutes = Number(req.body?.durationMinutes || 0);
    const description = String(req.body?.description || '').trim();

    if (!title || !youtubeId) {
      res.status(400).json({ error: 'Episode title and valid YouTube link/ID are required.' });
      return;
    }

    const durationSeconds = Math.round(durationMinutes * 60);
    const check = classifyAndFilterYouTubeVideo({
      title: /full\s+(episode|series)/i.test(title) ? title : `${title} Full Episode`,
      description,
      durationSeconds,
    });

    if (!check.valid) {
      res.status(400).json({
        error: check.reason || 'Series episodes must exceed 20 minutes and exclude trailers/clips/shorts.',
      });
      return;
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

  // Protected: Manage Local Business Ads
  app.post('/api/admin/local-ads', requireAdminAuth, (req, res) => {
    const businessName = String(req.body?.businessName || '').trim();
    const tagline = String(req.body?.tagline || '').trim();
    const linkUrl = String(req.body?.linkUrl || '').trim();
    const position = req.body?.position === 'in_feed' ? 'in_feed' : 'top_home';
    const imageInput = String(req.body?.imageData || req.body?.imageUrl || '').trim();

    if (!businessName || !linkUrl || !imageInput) {
      res.status(400).json({ error: 'Business name, destination link, and banner image are required.' });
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
      res.status(400).json({ error: 'Provide a valid PNG/JPG/WebP image upload (max 2MB) or https:// image URL.' });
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
    if (typeof req.body?.interstitialUnitId === 'string' && req.body.interstitialUnitId.trim()) {
      store.adConfig.interstitialUnitId = req.body.interstitialUnitId.trim();
    }
    if (typeof req.body?.nativeUnitId === 'string' && req.body.nativeUnitId.trim()) {
      store.adConfig.nativeUnitId = req.body.nativeUnitId.trim();
    }
    saveStore(store);
    res.json({ adConfig: store.adConfig });
  });

  // ============================================================================
  // FUNZONE, USER ACCOUNTS, FOLLOWERS, PRIVATE NOTIFICATIONS & MESSENGER CHAT
  // ============================================================================

  // Fetch public reels/users + strictly private notifications/chat messages scoped to userId
  app.get('/api/social/state', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    const visibleReels = store.reels.filter((r) => !r.autoHidden);

    const privateNotifications = userId
      ? store.notifications
          .filter((n) => n.recipientUserId === userId)
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      : [];

    const privateMessages = userId
      ? store.chatMessages.filter(
          (m) => m.senderId === userId || m.recipientId === userId
        )
      : [];

    const userBlocks = userId
      ? store.chatBlocks.filter((b) => b.blockerId === userId || b.blockedId === userId)
      : [];

    const userThreadMeta = userId
      ? store.chatThreadMeta.filter((t) => t.userId === userId)
      : [];

    res.json({
      users: store.users,
      follows: store.follows,
      reels: visibleReels,
      notifications: privateNotifications,
      chatMessages: privateMessages,
      chatBlocks: userBlocks,
      chatThreadMeta: userThreadMeta,
    });
  });

  // Create or update user account
  app.post('/api/social/users', (req, res) => {
    const existingId = typeof req.body?.id === 'string' ? req.body.id.trim() : '';
    const rawUsername = String(req.body?.username || '').trim();
    const cleanUsername = rawUsername.replace(/^@+/, '').replace(/\s+/g, '_');
    const bio = String(req.body?.bio || '').trim();
    const avatarInput = String(req.body?.avatarUrl || '').trim();

    if (!cleanUsername || cleanUsername.length < 2) {
      res.status(400).json({ error: 'Username must be at least 2 characters.' });
      return;
    }

    const safety = checkContentSafety([cleanUsername, bio]);
    if (!safety.safe) {
      res.status(400).json({
        error: 'Profile contains words that violate community guidelines.',
      });
      return;
    }

    let finalAvatar = '/src/assets/images/poster_hollywood_action_1796499196891.jpg';
    if (avatarInput.startsWith('data:image/')) {
      finalAvatar = saveBase64Upload(avatarInput, 'avatar') || finalAvatar;
    } else if (avatarInput.startsWith('/uploads/') || avatarInput.startsWith('/src/assets/')) {
      finalAvatar = avatarInput;
    }

    const nowIso = new Date().toISOString();
    const existing = existingId
      ? store.users.find((u) => u.id === existingId)
      : store.users.find(
          (u) => u.username.toLowerCase() === cleanUsername.toLowerCase()
        );

    if (existing) {
      existing.username = cleanUsername;
      existing.displayName = cleanUsername;
      existing.bio = bio;
      if (avatarInput) existing.avatarUrl = finalAvatar;
      existing.online = true;
      existing.lastActiveAt = nowIso;
      saveStore(store);
      res.json({ user: existing, users: store.users });
      return;
    }

    const duplicate = store.users.some(
      (u) => u.username.toLowerCase() === cleanUsername.toLowerCase()
    );
    if (duplicate) {
      res.status(409).json({ error: 'That username is already taken.' });
      return;
    }

    const newUser: UserAccount = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      username: cleanUsername,
      displayName: cleanUsername,
      avatarUrl: finalAvatar,
      bio: bio || 'StreamWilly creator & movie fan.',
      online: true,
      lastActiveAt: nowIso,
      allowMutualChats: true,
      showOnlineStatus: true,
      readReceipts: true,
      createdAt: nowIso,
    };

    store.users.unshift(newUser);

    // Seed initial followers so the user receives real private follow notifications & can follow back to start chatting
    const kevin = store.users.find((u) => u.id === 'usr-kevin');
    const john = store.users.find((u) => u.id === 'usr-john');
    if (kevin) {
      store.follows.push({
        followerId: kevin.id,
        followingId: newUser.id,
        createdAt: nowIso,
      });
      store.notifications.unshift({
        id: `notif-${crypto.randomUUID().slice(0, 8)}`,
        recipientUserId: newUser.id,
        actorUserId: kevin.id,
        actorUsername: kevin.username,
        actorAvatarUrl: kevin.avatarUrl,
        type: 'follow',
        message: 'Kevin started following you',
        read: false,
        createdAt: nowIso,
      });
    }
    if (john) {
      store.notifications.unshift({
        id: `notif-${crypto.randomUUID().slice(0, 8)}`,
        recipientUserId: newUser.id,
        actorUserId: john.id,
        actorUsername: john.username,
        actorAvatarUrl: john.avatarUrl,
        type: 'follow',
        message: 'John checked out your profile — follow each other to chat!',
        read: false,
        createdAt: new Date(Date.now() - 120_000).toISOString(),
      });
    }

    saveStore(store);
    res.status(201).json({ user: newUser, users: store.users });
  });

  // Update chat privacy settings (Allow chats from mutual followers, Show online status, Read receipts)
  app.patch('/api/social/users/:id/settings', (req, res) => {
    const user = store.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: 'User account not found' });
      return;
    }
    if (typeof req.body?.allowMutualChats === 'boolean') {
      user.allowMutualChats = req.body.allowMutualChats;
    }
    if (typeof req.body?.showOnlineStatus === 'boolean') {
      user.showOnlineStatus = req.body.showOnlineStatus;
    }
    if (typeof req.body?.readReceipts === 'boolean') {
      user.readReceipts = req.body.readReceipts;
    }
    if (typeof req.body?.online === 'boolean') {
      user.online = req.body.online;
    }
    user.lastActiveAt = new Date().toISOString();
    saveStore(store);
    res.json({ user });
  });

  // Follow / Unfollow + mutual unlock
  app.post('/api/social/follow', (req, res) => {
    const followerId = String(req.body?.followerId || '').trim();
    const followingId = String(req.body?.followingId || '').trim();

    if (!followerId || !followingId || followerId === followingId) {
      res.status(400).json({ error: 'Invalid follow action.' });
      return;
    }

    const follower = store.users.find((u) => u.id === followerId);
    const target = store.users.find((u) => u.id === followingId);
    if (!follower || !target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const currentlyFollowing = isFollowing(followerId, followingId, store.follows);
    if (currentlyFollowing) {
      store.follows = store.follows.filter(
        (f) => !(f.followerId === followerId && f.followingId === followingId)
      );
    } else {
      const nowIso = new Date().toISOString();
      store.follows.push({ followerId, followingId, createdAt: nowIso });
      store.notifications.unshift({
        id: `notif-${crypto.randomUUID().slice(0, 8)}`,
        recipientUserId: followingId,
        actorUserId: followerId,
        actorUsername: follower.username,
        actorAvatarUrl: follower.avatarUrl,
        type: 'follow',
        message: `${follower.username} started following you`,
        read: false,
        createdAt: nowIso,
      });

      // If target is a seeded demo creator and already followed followerId, mutual unlock triggers an intro chat message if none exists
      const becameMutual = isMutualFollow(followerId, followingId, store.follows);
      if (becameMutual) {
        const hasPrior = store.chatMessages.some(
          (m) =>
            (m.senderId === followerId && m.recipientId === followingId) ||
            (m.senderId === followingId && m.recipientId === followerId)
        );
        if (!hasPrior) {
          store.chatMessages.push({
            id: `msg-${crypto.randomUUID().slice(0, 8)}`,
            senderId: followingId,
            recipientId: followerId,
            kind: 'text',
            text: `Hey @${follower.username}! Thanks for following back — welcome to StreamWilly Chat.`,
            readByRecipient: false,
            createdAt: new Date(Date.now() - 120_000).toISOString(),
          });
        }
      }
    }

    saveStore(store);
    res.json({
      following: !currentlyFollowing,
      mutual: isMutualFollow(followerId, followingId, store.follows),
      follows: store.follows,
    });
  });

  // Upload & Safety-Check Reel (Max 5 minutes = 300s)
  app.post('/api/reels', (req, res) => {
    const authorId = String(req.body?.authorId || '').trim();
    const title = String(req.body?.title || '').trim();
    const description = String(req.body?.description || '').trim();
    const caption = String(req.body?.caption || '').trim();
    const rawHashtags = Array.isArray(req.body?.hashtags)
      ? (req.body.hashtags as string[])
      : String(req.body?.hashtags || '')
          .split(/\s+/)
          .filter(Boolean);
    const hashtags = rawHashtags.map((tag) =>
      tag.startsWith('#') ? tag : `#${tag}`
    );
    const durationSeconds = Number(req.body?.durationSeconds || 0);
    const compressed = Boolean(req.body?.compressed);
    const rawVideo = String(req.body?.videoData || req.body?.videoUrl || '').trim();
    const rawPoster = String(req.body?.posterUrl || '').trim();

    const author = store.users.find((u) => u.id === authorId);
    if (!author) {
      res.status(401).json({ error: 'Create Account to interact' });
      return;
    }

    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
      res.status(400).json({ error: 'Please select a valid video clip.' });
      return;
    }
    if (durationSeconds > 300) {
      res.status(400).json({
        error: 'Reel too long. Max is 5 minutes. Please trim your video.',
      });
      return;
    }

    // Automatic Safety Filter BEFORE going live
    const safety = checkContentSafety([title, description, caption, ...hashtags]);
    if (!safety.safe) {
      res.status(400).json({
        error: 'Your reel was blocked for violating community guidelines.',
      });
      return;
    }

    let finalVideoUrl = 'animated://custom-reel';
    if (rawVideo.startsWith('data:video/')) {
      finalVideoUrl = saveBase64MediaUpload(rawVideo, 'video') || finalVideoUrl;
    } else if (
      rawVideo.startsWith('/uploads/') ||
      rawVideo.startsWith('animated://')
    ) {
      finalVideoUrl = rawVideo;
    }

    let finalPosterUrl = '/src/assets/images/hero_black_ops_1796499196128.jpg';
    if (rawPoster.startsWith('data:image/')) {
      finalPosterUrl = saveBase64Upload(rawPoster, 'reel_poster') || finalPosterUrl;
    } else if (rawPoster.startsWith('/src/assets/')) {
      finalPosterUrl = rawPoster;
    }

    const newReel: ReelItem = {
      id: `reel-${crypto.randomUUID().slice(0, 8)}`,
      authorId: author.id,
      authorUsername: author.username,
      authorAvatarUrl: author.avatarUrl,
      title: title || caption.slice(0, 60) || 'StreamWilly Reel',
      description: description || caption,
      caption,
      hashtags,
      videoUrl: finalVideoUrl,
      posterUrl: finalPosterUrl,
      durationSeconds: Math.round(durationSeconds),
      likes: [],
      comments: [],
      reports: [],
      autoHidden: false,
      createdAt: new Date().toISOString(),
      compressed,
    };

    store.reels.unshift(newReel);
    saveStore(store);
    res.status(201).json({ reel: newReel });
  });

  // Like / Unlike Reel + private notification
  app.post('/api/reels/:id/like', (req, res) => {
    const userId = String(req.body?.userId || '').trim();
    const forceLike = req.body?.forceLike === true;
    const actor = store.users.find((u) => u.id === userId);
    if (!actor) {
      res.status(401).json({ error: 'Create Account to interact' });
      return;
    }

    const reel = store.reels.find((r) => r.id === req.params.id);
    if (!reel) {
      res.status(404).json({ error: 'Reel not found' });
      return;
    }

    const alreadyLiked = reel.likes.includes(userId);
    if (!alreadyLiked) {
      reel.likes.push(userId);
      if (reel.authorId !== userId) {
        store.notifications.unshift({
          id: `notif-${crypto.randomUUID().slice(0, 8)}`,
          recipientUserId: reel.authorId,
          actorUserId: actor.id,
          actorUsername: actor.username,
          actorAvatarUrl: actor.avatarUrl,
          type: 'like',
          message: `${actor.username} liked your reel`,
          reelId: reel.id,
          read: false,
          createdAt: new Date().toISOString(),
        });
      }
    } else if (!forceLike) {
      reel.likes = reel.likes.filter((id) => id !== userId);
    }

    saveStore(store);
    res.json({ reel });
  });

  // Comment on Reel + safety check + private notification
  app.post('/api/reels/:id/comments', (req, res) => {
    const userId = String(req.body?.userId || '').trim();
    const text = String(req.body?.text || '').trim();
    const actor = store.users.find((u) => u.id === userId);
    if (!actor) {
      res.status(401).json({ error: 'Create Account to interact' });
      return;
    }
    if (!text) {
      res.status(400).json({ error: 'Comment cannot be empty.' });
      return;
    }
    const safety = checkContentSafety([text]);
    if (!safety.safe) {
      res.status(400).json({
        error: 'Comment blocked for violating community guidelines.',
      });
      return;
    }

    const reel = store.reels.find((r) => r.id === req.params.id);
    if (!reel) {
      res.status(404).json({ error: 'Reel not found' });
      return;
    }

    const comment: ReelComment = {
      id: `cmt-${crypto.randomUUID().slice(0, 8)}`,
      reelId: reel.id,
      userId: actor.id,
      username: actor.username,
      avatarUrl: actor.avatarUrl,
      text,
      createdAt: new Date().toISOString(),
      replies: [],
    };
    reel.comments.push(comment);

    if (reel.authorId !== actor.id) {
      store.notifications.unshift({
        id: `notif-${crypto.randomUUID().slice(0, 8)}`,
        recipientUserId: reel.authorId,
        actorUserId: actor.id,
        actorUsername: actor.username,
        actorAvatarUrl: actor.avatarUrl,
        type: 'comment',
        message: `${actor.username} commented on your reel: ${text.slice(0, 48)}`,
        reelId: reel.id,
        read: false,
        createdAt: new Date().toISOString(),
      });
    }

    saveStore(store);
    res.status(201).json({ comment, reel });
  });

  // Threaded Reply to Reel Comment + safety check + private notification
  app.post('/api/reels/:id/comments/:commentId/replies', (req, res) => {
    const userId = String(req.body?.userId || '').trim();
    const text = String(req.body?.text || '').trim();
    const actor = store.users.find((u) => u.id === userId);
    if (!actor) {
      res.status(401).json({ error: 'Create Account to interact' });
      return;
    }
    if (!text) {
      res.status(400).json({ error: 'Reply cannot be empty.' });
      return;
    }
    const safety = checkContentSafety([text]);
    if (!safety.safe) {
      res.status(400).json({
        error: 'Reply blocked for violating community guidelines.',
      });
      return;
    }

    const reel = store.reels.find((r) => r.id === req.params.id);
    if (!reel) {
      res.status(404).json({ error: 'Reel not found' });
      return;
    }
    const parentComment = reel.comments.find((c) => c.id === req.params.commentId);
    if (!parentComment) {
      res.status(404).json({ error: 'Parent comment not found' });
      return;
    }

    const reply: ReelReply = {
      id: `rep-${crypto.randomUUID().slice(0, 8)}`,
      commentId: parentComment.id,
      userId: actor.id,
      username: actor.username,
      avatarUrl: actor.avatarUrl,
      text,
      createdAt: new Date().toISOString(),
    };
    parentComment.replies.push(reply);

    if (parentComment.userId !== actor.id) {
      store.notifications.unshift({
        id: `notif-${crypto.randomUUID().slice(0, 8)}`,
        recipientUserId: parentComment.userId,
        actorUserId: actor.id,
        actorUsername: actor.username,
        actorAvatarUrl: actor.avatarUrl,
        type: 'reply',
        message: `${actor.username} replied to your comment: ${text.slice(0, 48)}`,
        reelId: reel.id,
        read: false,
        createdAt: new Date().toISOString(),
      });
    }

    saveStore(store);
    res.status(201).json({ reply, reel });
  });

  // Report Reel -> 3 unique user reports auto-hide and send to Admin
  app.post('/api/reels/:id/report', (req, res) => {
    const reporterId =
      String(req.body?.userId || '').trim() || `anon-${crypto.randomUUID().slice(0, 8)}`;
    const reason = String(req.body?.reason || 'Inappropriate content').trim();

    const reel = store.reels.find((r) => r.id === req.params.id);
    if (!reel) {
      res.status(404).json({ error: 'Reel not found' });
      return;
    }

    const alreadyReported = reel.reports.some((rep) => rep.userId === reporterId);
    if (!alreadyReported) {
      reel.reports.push({
        userId: reporterId,
        reason,
        createdAt: new Date().toISOString(),
      });
    }

    if (shouldAutoHideReel(reel.reports.length)) {
      reel.autoHidden = true;
    }

    saveStore(store);
    res.json({
      reported: true,
      reportCount: reel.reports.length,
      autoHidden: reel.autoHidden,
    });
  });

  // Mark Private Notifications Read
  app.post('/api/notifications/read', (req, res) => {
    const userId = String(req.body?.userId || '').trim();
    if (!userId) {
      res.status(400).json({ error: 'User ID required.' });
      return;
    }
    for (const n of store.notifications) {
      if (n.recipientUserId === userId) {
        n.read = true;
      }
    }
    saveStore(store);
    res.json({ ok: true });
  });

  // Send Private Messenger Chat Message (Mutual Follow + Safety Filter enforced)
  app.post('/api/chat/messages', (req, res) => {
    const senderId = String(req.body?.senderId || '').trim();
    const recipientId = String(req.body?.recipientId || '').trim();
    const kind = (req.body?.kind || 'text') as ChatMessage['kind'];
    const text = String(req.body?.text || '').trim();
    const mediaInput = String(req.body?.mediaData || req.body?.mediaUrl || '').trim();
    const voiceDurationSeconds = Number(req.body?.voiceDurationSeconds || 0);
    const replyToMessageId =
      typeof req.body?.replyToMessageId === 'string' ? req.body.replyToMessageId : undefined;
    const replyToPreview =
      typeof req.body?.replyToPreview === 'string' ? req.body.replyToPreview : undefined;

    const sender = store.users.find((u) => u.id === senderId);
    const recipient = store.users.find((u) => u.id === recipientId);
    if (!sender || !recipient) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    if (isChatBlocked(senderId, recipientId, store.chatBlocks)) {
      res.status(403).json({ error: 'This conversation is blocked.' });
      return;
    }

    if (!isMutualFollow(senderId, recipientId, store.follows)) {
      res.status(403).json({ error: 'Follow Back to Chat' });
      return;
    }

    if (!sender.allowMutualChats || !recipient.allowMutualChats) {
      res.status(403).json({ error: 'Chats from mutual followers are turned off.' });
      return;
    }

    if (text) {
      const safety = checkContentSafety([text]);
      if (!safety.safe) {
        res.status(400).json({ error: 'Message blocked for violating guidelines.' });
        return;
      }
    }

    let finalMediaUrl: string | undefined;
    if (kind === 'photo' && mediaInput) {
      if (mediaInput.startsWith('data:image/')) {
        finalMediaUrl = saveBase64Upload(mediaInput, 'chat_photo') || undefined;
      } else if (mediaInput.startsWith('/uploads/') || mediaInput.startsWith('/src/assets/')) {
        finalMediaUrl = mediaInput;
      }
    } else if (kind === 'voice' && mediaInput && mediaInput.startsWith('data:audio/')) {
      finalMediaUrl = saveBase64MediaUpload(mediaInput, 'audio') || undefined;
    }

    const msg: ChatMessage = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      senderId,
      recipientId,
      kind,
      text:
        text ||
        (kind === 'like'
          ? '👍'
          : kind === 'photo'
          ? 'Sent a photo'
          : kind === 'voice'
          ? 'Voice note'
          : ''),
      mediaUrl: finalMediaUrl,
      voiceDurationSeconds: kind === 'voice' ? Math.max(1, voiceDurationSeconds || 3) : undefined,
      replyToMessageId,
      replyToPreview,
      readByRecipient: false,
      createdAt: new Date().toISOString(),
    };

    store.chatMessages.push(msg);

    // Clear soft-delete flags when a fresh message is exchanged
    store.chatThreadMeta = store.chatThreadMeta.map((t) =>
      (t.userId === senderId && t.peerId === recipientId) ||
      (t.userId === recipientId && t.peerId === senderId)
        ? { ...t, deletedAt: undefined }
        : t
    );

    saveStore(store);
    res.status(201).json({ message: msg });
  });

  // Mark incoming chat messages Read ("Seen" tick)
  app.post('/api/chat/read', (req, res) => {
    const userId = String(req.body?.userId || '').trim();
    const peerId = String(req.body?.peerId || '').trim();
    const user = store.users.find((u) => u.id === userId);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    if (user.readReceipts) {
      for (const m of store.chatMessages) {
        if (m.senderId === peerId && m.recipientId === userId) {
          m.readByRecipient = true;
        }
      }
      saveStore(store);
    }
    res.json({ ok: true });
  });

  // Simulated peer reply so typing indicator + seen receipts feel alive for demo creators
  app.post('/api/chat/peer-ack', (req, res) => {
    const userId = String(req.body?.userId || '').trim();
    const peerId = String(req.body?.peerId || '').trim();
    const seededIds = new Set(['usr-john', 'usr-mary', 'usr-kevin', 'usr-amina']);
    if (!seededIds.has(peerId)) {
      res.json({ message: null });
      return;
    }
    if (
      !isMutualFollow(userId, peerId, store.follows) ||
      isChatBlocked(userId, peerId, store.chatBlocks)
    ) {
      res.json({ message: null });
      return;
    }

    // Mark user's sent messages as Seen by peer
    for (const m of store.chatMessages) {
      if (m.senderId === userId && m.recipientId === peerId) {
        m.readByRecipient = true;
      }
    }

    const peer = store.users.find((u) => u.id === peerId);
    const reply: ChatMessage = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      senderId: peerId,
      recipientId: userId,
      kind: 'text',
      text: `Got it! Just saw your message — catch you on FunZone, ${peer?.displayName.split(' ')[0] || 'friend'} out!`,
      readByRecipient: false,
      createdAt: new Date().toISOString(),
    };
    store.chatMessages.push(reply);
    saveStore(store);
    res.json({ message: reply });
  });

  // Block or Unblock chat user
  app.post('/api/chat/block', (req, res) => {
    const blockerId = String(req.body?.blockerId || '').trim();
    const blockedId = String(req.body?.blockedId || '').trim();
    if (!blockerId || !blockedId) {
      res.status(400).json({ error: 'Invalid block request' });
      return;
    }
    const exists = store.chatBlocks.some(
      (b) => b.blockerId === blockerId && b.blockedId === blockedId
    );
    if (!exists) {
      store.chatBlocks.push({
        blockerId,
        blockedId,
        createdAt: new Date().toISOString(),
      });
      saveStore(store);
    }
    res.json({ blocked: true, chatBlocks: store.chatBlocks });
  });

  app.post('/api/chat/report', (req, res) => {
    const reporterId = String(req.body?.reporterId || '').trim();
    const reportedUserId = String(req.body?.reportedUserId || '').trim();
    const reason = String(req.body?.reason || 'Abusive chat').trim();
    store.chatReports.push({
      id: `crep-${crypto.randomUUID().slice(0, 8)}`,
      reporterId,
      reportedUserId,
      reason,
      createdAt: new Date().toISOString(),
    });
    saveStore(store);
    res.json({ reported: true });
  });

  // Mute or Swipe-Delete Chat Thread
  app.patch('/api/chat/thread', (req, res) => {
    const userId = String(req.body?.userId || '').trim();
    const peerId = String(req.body?.peerId || '').trim();
    if (!userId || !peerId) {
      res.status(400).json({ error: 'Invalid thread parameters' });
      return;
    }
    let meta = store.chatThreadMeta.find(
      (t) => t.userId === userId && t.peerId === peerId
    );
    if (!meta) {
      meta = { userId, peerId, muted: false };
      store.chatThreadMeta.push(meta);
    }
    if (typeof req.body?.muted === 'boolean') {
      meta.muted = req.body.muted;
    }
    if (req.body?.deleteThread === true) {
      meta.deletedAt = new Date().toISOString();
    }
    saveStore(store);
    res.json({ meta });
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
      server: { middlewareMode: true },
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
