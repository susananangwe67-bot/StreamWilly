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
  stats: {
    baseSubscribers: number;
    baseViews: number;
  };
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'streamwilly.json');

const IMG_HERO = '/src/assets/images/hero_black_ops_1796499196128.jpg';
const IMG_NIGHTBOUND = '/src/assets/images/series_nightbound_1796499196494.jpg';
const IMG_HOLLYWOOD = '/src/assets/images/poster_hollywood_action_1796499196891.jpg';
const IMG_NOLLYWOOD = '/src/assets/images/poster_nollywood_drama_1796499197675.jpg';
const IMG_BOLLYWOOD = '/src/assets/images/poster_bollywood_action_1796499197998.jpg';
const IMG_KENYAN = '/src/assets/images/poster_kenyan_thriller_1796499198424.jpg';

function createSeedStore(): PersistentStore {
  const now = Date.now();
  const minAgo = (m: number) => new Date(now - m * 60_000).toISOString();

  const movies: MovieItem[] = [
    {
      id: 'mov-extraction-3',
      youtubeId: 'aqz-KE-bpKQ',
      title: 'EXTRACTION 3',
      youtubeTitle: 'Extraction 3 - Full Movie | Action Thriller',
      year: 2024,
      durationSeconds: 8040,
      durationLabel: '2h 14m',
      rating: 8.2,
      genres: ['Action', 'Thriller'],
      category: 'Hollywood Action',
      description:
        'Tasked with rescuing a high-value informant inside an impenetrable syndicate compound, an elite extraction specialist faces impossible odds across hostile territory.',
      posterUrl: IMG_HOLLYWOOD,
      backdropUrl: IMG_HERO,
      channelTitle: 'StreamWilly',
      approved: true,
      frontPage: true,
      trending: true,
      views: 842100,
      uploadedAt: '2h ago',
      cast: [],
    },
    {
      id: 'mov-black-ops-rising',
      youtubeId: 'YE7VzlLtp-4',
      title: 'BLACK OPS: RISING',
      youtubeTitle: 'Black Ops: Rising - Full Movie | Action Thriller',
      year: 2024,
      durationSeconds: 6300,
      durationLabel: '1h 45m',
      rating: 7.8,
      genres: ['Action', 'Thriller'],
      category: 'Hollywood Action',
      description:
        'An elite covert operative races against time to stop a terrorist network from detonating a series of cyber-weapons across the city.',
      posterUrl: IMG_HERO,
      backdropUrl: IMG_HERO,
      channelTitle: 'StreamWilly',
      approved: true,
      frontPage: true,
      trending: true,
      views: 618900,
      uploadedAt: '5h ago',
      cast: [],
    },
    {
      id: 'mov-neon-heist',
      youtubeId: 'aqz-KE-bpKQ',
      title: 'NEON HEIST',
      youtubeTitle: 'Neon Heist - Full Movie | Sci-Fi Action',
      year: 2024,
      durationSeconds: 6900,
      durationLabel: '1h 55m',
      rating: 7.5,
      genres: ['Action', 'Crime'],
      category: 'Hollywood Action',
      description:
        'Four master thieves target an automated megacorporation vault during a citywide grid blackout.',
      posterUrl: IMG_HOLLYWOOD,
      backdropUrl: IMG_NIGHTBOUND,
      channelTitle: 'StreamWilly',
      approved: true,
      frontPage: true,
      trending: true,
      views: 492300,
      uploadedAt: '1 day ago',
      cast: [],
    },
    {
      id: 'mov-shadow-protocol',
      youtubeId: 'M7lc1UVf-VE',
      title: 'SHADOW PROTOCOL',
      youtubeTitle: 'Shadow Protocol - Full Movie | Espionage Thriller',
      year: 2024,
      durationSeconds: 6420,
      durationLabel: '1h 47m',
      rating: 6.9,
      genres: ['Thriller', 'Espionage'],
      category: 'Hollywood Action',
      description:
        'Disavowed after a covert operation in Prague goes rogue, an intelligence officer uncovers a mole inside his own agency.',
      posterUrl: IMG_NIGHTBOUND,
      backdropUrl: IMG_NIGHTBOUND,
      channelTitle: 'StreamWilly',
      approved: true,
      frontPage: true,
      trending: true,
      views: 389400,
      uploadedAt: '1 day ago',
      cast: [],
    },
    {
      id: 'mov-the-heist',
      youtubeId: 'YE7VzlLtp-4',
      title: 'THE HEIST',
      youtubeTitle: 'The Heist - Full Movie | Crime Drama',
      year: 2023,
      durationSeconds: 5880,
      durationLabel: '1h 38m',
      rating: 7.3,
      genres: ['Crime', 'Thriller'],
      category: 'Hollywood Action',
      description:
        'A retired safecracker is pulled back for one final armored convoy job on Manhattan bridges.',
      posterUrl: IMG_HOLLYWOOD,
      backdropUrl: IMG_HERO,
      channelTitle: 'StreamWilly',
      approved: true,
      frontPage: false,
      trending: true,
      views: 274100,
      uploadedAt: '2 days ago',
      cast: [],
    },
    {
      id: 'mov-blade-rush',
      youtubeId: 'aqz-KE-bpKQ',
      title: 'BLADE RUSH',
      youtubeTitle: 'Blade Rush - Full Movie | Action',
      year: 2024,
      durationSeconds: 6120,
      durationLabel: '1h 42m',
      rating: 7.4,
      genres: ['Action'],
      category: 'Hollywood Action',
      description:
        'An underground courier carrying encrypted biometric keys must survive an overnight bounty hunt.',
      posterUrl: IMG_HERO,
      backdropUrl: IMG_HERO,
      channelTitle: 'StreamWilly',
      approved: true,
      frontPage: false,
      trending: true,
      views: 245000,
      uploadedAt: '2 days ago',
      cast: [],
    },
    {
      id: 'mov-lagos-run',
      youtubeId: 'YE7VzlLtp-4',
      title: 'LAGOS RUN',
      youtubeTitle: 'Lagos Run - Full Movie | Nollywood Action',
      year: 2024,
      durationSeconds: 6600,
      durationLabel: '1h 50m',
      rating: 8.1,
      genres: ['Action', 'Drama'],
      category: 'Nollywood',
      description:
        'Across the Third Mainland Bridge and Victoria Island, a determined detective races to clear his brother’s name before midnight.',
      posterUrl: IMG_NOLLYWOOD,
      backdropUrl: IMG_NOLLYWOOD,
      channelTitle: 'StreamWilly',
      approved: true,
      frontPage: true,
      trending: true,
      views: 412000,
      uploadedAt: '1 day ago',
      cast: [],
    },
    {
      id: 'mov-the-covenant',
      youtubeId: 'aqz-KE-bpKQ',
      title: 'THE COVENANT',
      youtubeTitle: 'The Covenant - Full Movie | Nollywood Thriller',
      year: 2024,
      durationSeconds: 7260,
      durationLabel: '2h 01m',
      rating: 7.9,
      genres: ['Drama', 'Mystery'],
      category: 'Nollywood',
      description:
        'A powerful Lagos shipping dynasty fractures when a long-buried succession pact surfaces.',
      posterUrl: IMG_NOLLYWOOD,
      backdropUrl: IMG_NOLLYWOOD,
      channelTitle: 'StreamWilly',
      approved: true,
      frontPage: false,
      trending: false,
      views: 319000,
      uploadedAt: '2 days ago',
      cast: [],
    },
    {
      id: 'mov-dhamaka',
      youtubeId: 'aqz-KE-bpKQ',
      title: 'DHAMAKA',
      youtubeTitle: 'Dhamaka - Full Movie | Bollywood Action',
      year: 2024,
      durationSeconds: 8220,
      durationLabel: '2h 17m',
      rating: 8.3,
      genres: ['Action', 'Thriller'],
      category: 'Bollywood',
      description:
        'During Diwali night in Mumbai, a fearless undercover officer races to defuse a coordinated conspiracy.',
      posterUrl: IMG_BOLLYWOOD,
      backdropUrl: IMG_BOLLYWOOD,
      channelTitle: 'StreamWilly',
      approved: true,
      frontPage: true,
      trending: true,
      views: 521000,
      uploadedAt: '1 day ago',
      cast: [],
    },
    {
      id: 'mov-mumbai-nights',
      youtubeId: 'M7lc1UVf-VE',
      title: 'MUMBAI NIGHTS',
      youtubeTitle: 'Mumbai Nights - Full Movie | Bollywood Noir',
      year: 2023,
      durationSeconds: 7380,
      durationLabel: '2h 03m',
      rating: 7.8,
      genres: ['Crime', 'Thriller'],
      category: 'Bollywood',
      description:
        'Monsoon rains wash over a high-stakes financial heist linking Colaba brokers to offshore syndicates.',
      posterUrl: IMG_BOLLYWOOD,
      backdropUrl: IMG_BOLLYWOOD,
      channelTitle: 'StreamWilly',
      approved: true,
      frontPage: false,
      trending: false,
      views: 215000,
      uploadedAt: '4 days ago',
      cast: [],
    },
    {
      id: 'mov-savannah-code',
      youtubeId: 'YE7VzlLtp-4',
      title: 'SAVANNAH CODE',
      youtubeTitle: 'Savannah Code - Full Movie | Kenyan Adventure Thriller',
      year: 2024,
      durationSeconds: 6360,
      durationLabel: '1h 46m',
      rating: 8.4,
      genres: ['Adventure', 'Thriller'],
      category: 'Kenyan Movies',
      description:
        'A wildlife telemetry engineer discovers an encrypted satellite relay hidden across the Rift Valley.',
      posterUrl: IMG_KENYAN,
      backdropUrl: IMG_KENYAN,
      channelTitle: 'StreamWilly',
      approved: true,
      frontPage: true,
      trending: true,
      views: 342000,
      uploadedAt: '12h ago',
      cast: [],
    },
    {
      id: 'mov-nairobi-nights',
      youtubeId: 'aqz-KE-bpKQ',
      title: 'NAIROBI NIGHTS',
      youtubeTitle: 'Nairobi Nights - Full Movie | Kenyan Crime Thriller',
      year: 2024,
      durationSeconds: 5760,
      durationLabel: '1h 36m',
      rating: 8.0,
      genres: ['Crime', 'Thriller'],
      category: 'Kenyan Movies',
      description:
        'From Westlands rooftops to Industrial Area warehouses, an investigative journalist tracks a vanished whistleblower.',
      posterUrl: IMG_KENYAN,
      backdropUrl: IMG_KENYAN,
      channelTitle: 'StreamWilly',
      approved: true,
      frontPage: false,
      trending: true,
      views: 298000,
      uploadedAt: '2 days ago',
      cast: [],
    },
  ];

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
      id: 'cmt-seed-1',
      targetId: 'mov-extraction-3',
      targetType: 'movie',
      userId: 'seed-viewer-1',
      authorName: 'Brian K.',
      text: 'Crystal clear HD playback and intense action from start to finish!',
      createdAt: minAgo(25),
    },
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
      id: 'like-seed-1',
      targetId: 'mov-extraction-3',
      targetType: 'movie',
      userId: 'seed-viewer-1',
      createdAt: minAgo(24),
    },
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
    adminSessionSecret: crypto.randomBytes(32).toString('hex'),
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
          : undefined,
      movies:
        Array.isArray(parsed.movies) && parsed.movies.length > 0
          ? parsed.movies
          : seeded.movies,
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
      stats: parsed.stats || seeded.stats,
    };
    if (!parsed.adminSessionSecret) {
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
