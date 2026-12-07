import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AdConfig,
  AdminStats,
  AdminTrailer,
  ChannelRecord,
  FeedbackEntry,
  LocalAd,
  MovieItem,
  MovieRequestEntry,
  SeriesItem,
  SubscriptionRecord,
  TitleComment,
  TitleLikeRecord,
  ViewerProfile,
  WatchProgressItem,
} from '../types/streamwilly';
import { DEFAULT_AD_CONFIG } from '../utils/adsEngine';

export interface PersistentStore {
  adminSessionSecret?: string;
  adminPasswordHash?: string;
  movies: MovieItem[];
  series: SeriesItem[];
  trailers: AdminTrailer[];
  localAds: LocalAd[];
  channels: ChannelRecord[];
  adConfig: AdConfig;
  comments: TitleComment[];
  likes: TitleLikeRecord[];
  subscriptions: SubscriptionRecord[];
  feedback: FeedbackEntry[];
  requests: MovieRequestEntry[];
  profiles: ViewerProfile[];
  watchProgress: WatchProgressItem[];
  stats: {
    baseSubscribers: number;
    baseViews: number;
  };
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'streamwilly.json');
const DEFAULT_ADMIN_PASSWORD_HASH =
  'scrypt:594c4c6c265b7410db50e4f75ae2744c:55f7a5cd925ef9da2c1922226457ec2ce33338e807f1af05407b68f8ddc9afe8';

const IMG_HERO = '/src/assets/images/hero_black_ops_1796499196128.jpg';
const IMG_NIGHTBOUND = '/src/assets/images/series_nightbound_1796499196494.jpg';
const IMG_NOLLYWOOD = '/src/assets/images/poster_nollywood_drama_1796499197675.jpg';
const IMG_KENYAN = '/src/assets/images/poster_kenyan_thriller_1796499198424.jpg';

function createSeedStore(): PersistentStore {
  const now = Date.now();
  const minAgo = (m: number) => new Date(now - m * 60_000).toISOString();

  const movies: MovieItem[] = [];


  const series: SeriesItem[] = [
    {
      id: 'ser-nightbound',
      title: 'NIGHTBOUND',
      year: 2024,
      rating: 8.5,
      maturityRating: '16+',
      genres: ['Thriller', 'Supernatural'],
      category: 'Hollywood Action',
      description:
        'After an unexplained atmospheric blackout cuts off coastal cities, a survival unit decodes radio transmissions revealing what hunts in the storm.',
      posterUrl: IMG_NIGHTBOUND,
      backdropUrl: IMG_NIGHTBOUND,
      approved: true,
      frontPage: true,
      views: 518400,
      cast: [],
      seasons: [
        {
          seasonNumber: 1,
          episodes: [
            {
              id: 'nb-s1-e1',
              episodeNumber: 1,
              title: 'The Signal',
              youtubeId: 'aqz-KE-bpKQ',
              durationSeconds: 2880,
              durationLabel: '48m',
              description:
                'The group picks up a mysterious broadcast signal deep in the woods.',
              thumbnailUrl: IMG_NIGHTBOUND,
            },
            {
              id: 'nb-s1-e2',
              episodeNumber: 2,
              title: 'Blackout',
              youtubeId: 'YE7VzlLtp-4',
              durationSeconds: 3060,
              durationLabel: '51m',
              description:
                'As the city goes dark, tensions rise while they search for their missing teammate.',
              thumbnailUrl: IMG_HERO,
            },
          ],
        },
        {
          seasonNumber: 2,
          episodes: [
            {
              id: 'nb-s2-e1',
              episodeNumber: 1,
              title: 'Afterglow',
              youtubeId: 'YE7VzlLtp-4',
              durationSeconds: 2940,
              durationLabel: '49m',
              description:
                'Six months after the grid reboot, skyward anomalies return.',
              thumbnailUrl: IMG_NIGHTBOUND,
            },
          ],
        },
        {
          seasonNumber: 3,
          episodes: [
            {
              id: 'nb-s3-e1',
              episodeNumber: 1,
              title: 'Threshold',
              youtubeId: 'aqz-KE-bpKQ',
              durationSeconds: 3180,
              durationLabel: '53m',
              description:
                'The final chapter begins as all regional grids synchronize.',
              thumbnailUrl: IMG_NIGHTBOUND,
            },
          ],
        },
      ],
    },
    {
      id: 'ser-nairobi-unit',
      title: 'NAIROBI SPECIAL UNIT',
      year: 2025,
      rating: 8.3,
      maturityRating: '16+',
      genres: ['Action', 'Crime'],
      category: 'Kenyan Movies',
      description:
        'An elite cross-border response squad pursues cyber-smuggling syndicates across East Africa.',
      posterUrl: IMG_KENYAN,
      backdropUrl: IMG_KENYAN,
      approved: true,
      frontPage: true,
      views: 264000,
      cast: [],
      seasons: [
        {
          seasonNumber: 1,
          episodes: [
            {
              id: 'nsu-s1-e1',
              episodeNumber: 1,
              title: 'Kilindini Pier',
              youtubeId: 'YE7VzlLtp-4',
              durationSeconds: 2700,
              durationLabel: '45m',
              description:
                'A missing cargo manifest triggers a dawn raid along Mombasa harbor.',
              thumbnailUrl: IMG_KENYAN,
            },
          ],
        },
      ],
    },
  ];

  const trailers: AdminTrailer[] = [
    {
      id: 'trl-dune-two',
      title: 'Dune: Part Two — Official Trailer',
      youtubeId: 'Way9Dexny3w',
      category: 'Hollywood Action',
      year: 2024,
      description:
        'Paul Atreides unites with Chani and the Fremen while seeking revenge against those who destroyed his family.',
      posterUrl: IMG_HERO,
      createdAt: minAgo(30),
    },
    {
      id: 'trl-nairobi-dawn',
      title: 'Nairobi Dawn — Official Trailer',
      youtubeId: 'aqz-KE-bpKQ',
      category: 'Kenyan Movies',
      year: 2025,
      description:
        'A Rift Valley rescue pilot braves storm crosswinds to deliver critical medical supplies.',
      posterUrl: IMG_KENYAN,
      createdAt: minAgo(90),
    },
    {
      id: 'trl-lagos-syndicate',
      title: 'Lagos Syndicate — Official Trailer',
      youtubeId: 'YE7VzlLtp-4',
      category: 'Nollywood',
      year: 2025,
      description:
        'Inside Victoria Island’s highest-stakes corporate conspiracy, one prosecutor refuses to back down.',
      posterUrl: IMG_NOLLYWOOD,
      createdAt: minAgo(180),
    },
  ];

  const comments: TitleComment[] = [
    {
      id: 'cmt-seed-2',
      targetId: 'ser-nightbound',
      targetType: 'series',
      userId: 'seed-viewer-2',
      authorName: 'Amina M.',
      text: 'Season 1 Episode 2 had me hooked. Waiting for more Kenyan & Thriller drops!',
      createdAt: minAgo(12),
    },
  ];

  const likes: TitleLikeRecord[] = [
    {
      id: 'like-seed-2',
      targetId: 'ser-nightbound',
      targetType: 'series',
      userId: 'seed-viewer-2',
      createdAt: minAgo(10),
    },
  ];

  const channels: ChannelRecord[] = [
    {
      id: 'ch-1',
      channelId: 'UCk8GzjMOrta8yxDcKfylJYw',
      title: 'CinemaHub',
      importedCount: 4,
      addedAt: '2026-12-01T10:00:00Z',
    },
  ];

  return {
    movies,
    series,
    trailers,
    localAds: [],
    channels,
    adConfig: { ...DEFAULT_AD_CONFIG },
    comments,
    likes,
    subscriptions: [],
    feedback: [],
    requests: [],
    profiles: [],
    watchProgress: [],
    adminSessionSecret: crypto.randomBytes(32).toString('hex'),
    adminPasswordHash: DEFAULT_ADMIN_PASSWORD_HASH,
    stats: {
      baseSubscribers: 1240,
      baseViews: 4200000,
    },
  };
}

export function loadStore(): PersistentStore {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const seeded = createSeedStore();
    fs.writeFileSync(STORE_PATH, JSON.stringify(seeded, null, 2), 'utf8');
    return seeded;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistentStore>;
    const seeded = createSeedStore();
    const resolvedSecret =
      typeof parsed.adminSessionSecret === 'string' && parsed.adminSessionSecret.length >= 32
        ? parsed.adminSessionSecret
        : crypto.randomBytes(32).toString('hex');
    const loaded: PersistentStore = {
      adminSessionSecret: resolvedSecret,
      adminPasswordHash:
        typeof parsed.adminPasswordHash === 'string' && parsed.adminPasswordHash.startsWith('scrypt:')
          ? parsed.adminPasswordHash
          : DEFAULT_ADMIN_PASSWORD_HASH,
      movies: Array.isArray(parsed.movies) ? parsed.movies : [],
      series:
        Array.isArray(parsed.series) && parsed.series.length > 0
          ? parsed.series.map((s) => ({
              ...s,
              views: typeof s.views === 'number' ? s.views : 120000,
              cast: Array.isArray(s.cast) ? s.cast : [],
            }))
          : seeded.series,
      trailers:
        Array.isArray(parsed.trailers) && parsed.trailers.length > 0
          ? parsed.trailers
          : seeded.trailers,
      localAds: Array.isArray(parsed.localAds) ? parsed.localAds : [],
      channels: Array.isArray(parsed.channels) ? parsed.channels : seeded.channels,
      adConfig: parsed.adConfig || { ...DEFAULT_AD_CONFIG },
      comments: Array.isArray(parsed.comments) ? parsed.comments : seeded.comments,
      likes: Array.isArray(parsed.likes) ? parsed.likes : seeded.likes,
      subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : [],
      feedback: Array.isArray(parsed.feedback) ? parsed.feedback : [],
      requests: Array.isArray(parsed.requests) ? parsed.requests : [],
      profiles: Array.isArray(parsed.profiles) ? parsed.profiles : [],
      watchProgress: Array.isArray(parsed.watchProgress) ? parsed.watchProgress : [],
      stats: parsed.stats || seeded.stats,
    };
    if (!parsed.adminSessionSecret || !parsed.adminPasswordHash) {
      fs.writeFileSync(STORE_PATH, JSON.stringify(loaded, null, 2), 'utf8');
    }
    return loaded;
  } catch {
    const seeded = createSeedStore();
    fs.writeFileSync(STORE_PATH, JSON.stringify(seeded, null, 2), 'utf8');
    return seeded;
  }
}

export function saveStore(store: PersistentStore): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

export function computeAdminStats(store: PersistentStore): AdminStats {
  const movieViews = store.movies.reduce((sum, m) => sum + (m.views || 0), 0);
  const seriesViews = store.series.reduce((sum, s) => sum + (s.views || 0), 0);
  return {
    totalMovies: store.movies.length,
    totalSeries: store.series.length,
    totalTrailers: store.trailers.length,
    totalViews: store.stats.baseViews + movieViews + seriesViews,
    totalRequests: store.requests.length,
    totalFeedback: store.feedback.length,
    subscribersCount: store.stats.baseSubscribers + store.subscriptions.length,
    weeklyMoviesDelta: 24,
    weeklyViewsDelta: 312000,
  };
}
