import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AdConfig,
  AdminDashboardV2,
  AdminStats,
  AdminTrailer,
  AdminVaultConfig,
  ChannelRecord,
  ContactMessageItem,
  DailyDownloadCount,
  DailyStatsRow,
  DownloadHistoryItem,
  FeedbackEntry,
  HeroBannerConfig,
  LiveChatMessage,
  LiveGiftEvent,
  LiveRoomItem,
  LocalAd,
  MovieItem,
  MovieRequestEntry,
  MovieSubtitleTrack,
  MyListItem,
  NotificationItem,
  ReportItem,
  SeriesFollowItem,
  SeriesItem,
  StreamWillySettings,
  SubscriptionRecord,
  TitleComment,
  TitleLikeRecord,
  UserLiveStats,
  ViewRecord,
  ViewerProfile,
  VisitorRecord,
  VisitorRetentionDays,
  WatchProgressItem,
} from '../types/streamwilly';
import { DEFAULT_AD_CONFIG } from '../utils/adsEngine';
import { EMPTY_ADMIN_VAULT, normalizeAdminVault } from '../utils/adminVault';
import {
  DEFAULT_HERO_BANNER_CONFIG,
  sanitizeHeroBannerConfig,
} from '../utils/frontPageSelection';
import {
  inferLegalSourceFromMetadata,
  isLegalFunZoneCandidate,
} from '../utils/legalFunZone';
import { toPublicUser, type StoredUserAccount } from './userAuth';

export interface PersistentStore {
  adminSessionSecret?: string;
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
  users: StoredUserAccount[];
  myList: MyListItem[];
  downloadHistory: DownloadHistoryItem[];
  follows: SeriesFollowItem[];
  notifications: NotificationItem[];
  userSettings: Record<string, StreamWillySettings>;
  reports: ReportItem[];
  contactMessages: ContactMessageItem[];
  views: ViewRecord[];
  visitors?: VisitorRecord[];
  dailyStats?: DailyStatsRow[];
  knownVisitorIds?: string[];
  visitorAutoCleanEnabled?: boolean;
  visitorRetentionDays?: VisitorRetentionDays;
  visitorLastCleanedAt?: string | null;
  visitorLastDeletedCount?: number;
  heroBanner?: HeroBannerConfig;
  frontPageBannerText?: string;
  frontPagePinnedIds?: string[];
  frontPageIds?: string[];
  frontPageOverrides?: Record<string, boolean>;
  vault?: AdminVaultConfig;
  subtitles?: MovieSubtitleTrack[];
  liveRooms?: LiveRoomItem[];
  liveChat?: LiveChatMessage[];
  liveGifts?: LiveGiftEvent[];
  liveUserStats?: Record<string, UserLiveStats>;
  stats: {
    baseSubscribers: number;
    baseViews: number;
  };
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'streamwilly.json');

const IMG_HERO = '/src/assets/images/hero_black_ops_1796499196128.jpg';
const IMG_NIGHTBOUND = '/src/assets/images/series_nightbound_1796499196494.jpg';
const IMG_NOLLYWOOD = '/src/assets/images/poster_nollywood_drama_1796499197675.jpg';
const IMG_BOLLYWOOD = '/src/assets/images/poster_bollywood_action_1796499197998.jpg';
const IMG_KENYAN = '/src/assets/images/poster_kenyan_thriller_1796499198424.jpg';
const IMG_LIVE_AMINA = '/src/assets/images/live_host_amina_1797605931500.jpg';
const IMG_LIVE_ZAINAB = '/src/assets/images/live_guest_zainab_1797605931231.jpg';
const IMG_LIVE_BARAKA = '/src/assets/images/live_guest_baraka_1797605930793.jpg';
const IMG_LIVE_JUMA = '/src/assets/images/live_host_juma_1797605932111.jpg';

function createInitialLiveRooms(): LiveRoomItem[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: 'live-amina-4821',
      roomName: 'StreamWilly-amina-4821',
      jitsiUrl:
        'https://meet.jit.si/StreamWilly-amina-4821#config.prejoinConfig.enabled=false&config.startWithAudioMuted=true&config.startWithVideoMuted=true&config.toolbarButtons=[]&interfaceConfig.SHOW_JITSI_WATERMARK=false&interfaceConfig.TOOLBAR_BUTTONS=[]',
      hostId: 'host-amina-tz',
      hostUsername: 'amina_tz',
      hostName: 'Amina Vibes',
      hostAvatar: IMG_LIVE_AMINA,
      hostPosterUrl: IMG_LIVE_AMINA,
      title: 'Bongo Cinema Talk & Late Night Chill 🔴',
      viewersCount: 1240,
      likesCount: 3820,
      hostFollowersCount: 148,
      status: 'live',
      guests: [
        {
          id: 'guest-zainab-1',
          username: 'zainab_ke',
          displayName: 'Zainab',
          avatarUrl: IMG_LIVE_ZAINAB,
          cameraOn: true,
          micMuted: false,
        },
        {
          id: 'guest-baraka-2',
          username: 'baraka_pro',
          displayName: 'Baraka',
          avatarUrl: IMG_LIVE_BARAKA,
          cameraOn: false,
          micMuted: false,
        },
      ],
      startedAt: nowIso,
    },
    {
      id: 'live-juma-7394',
      roomName: 'StreamWilly-juma-7394',
      jitsiUrl:
        'https://meet.jit.si/StreamWilly-juma-7394#config.prejoinConfig.enabled=false&config.startWithAudioMuted=true&config.startWithVideoMuted=true&config.toolbarButtons=[]&interfaceConfig.SHOW_JITSI_WATERMARK=false&interfaceConfig.TOOLBAR_BUTTONS=[]',
      hostId: 'host-juma-ke',
      hostUsername: 'juma_reacts',
      hostName: 'Juma Reacts',
      hostAvatar: IMG_LIVE_BARAKA,
      hostPosterUrl: IMG_LIVE_BARAKA,
      title: 'Movie Breakdown + Listener Q&A',
      viewersCount: 486,
      likesCount: 910,
      hostFollowersCount: 64,
      status: 'live',
      guests: [
        {
          id: 'guest-neema-1',
          username: 'neema_star',
          displayName: 'Neema',
          avatarUrl: IMG_LIVE_ZAINAB,
          cameraOn: false,
          micMuted: true,
        },
      ],
      startedAt: nowIso,
    },
  ];
}

function createInitialLiveChat(): LiveChatMessage[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: 'lchat-seed-1',
      roomId: 'live-amina-4821',
      userId: 'seed-v1',
      authorName: 'Neema TZ',
      text: 'Karibu sana Live! Sound iko safi 🔥',
      createdAt: nowIso,
    },
    {
      id: 'lchat-seed-2',
      roomId: 'live-amina-4821',
      userId: 'seed-v2',
      authorName: 'Musa Film',
      text: 'Sent a Rose 🌹',
      giftKey: 'rose',
      createdAt: nowIso,
    },
    {
      id: 'lchat-seed-3',
      roomId: 'live-juma-7394',
      userId: 'seed-v3',
      authorName: 'Asha',
      text: 'Love the breakdown tonight!',
      createdAt: nowIso,
    },
  ];
}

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
      ageRating: '13+',
      genres: ['Thriller', 'Action'],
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
      ageRating: '13+',
      genres: ['Action', 'Drama'],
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
      id: 'trl-nairobi-dawn',
      title: 'Nairobi Dawn — Official Trailer',
      youtubeId: 'aqz-KE-bpKQ',
      category: 'Kenyan Movies',
      legalSource: 'Kenya / Indie',
      year: 2025,
      description:
        'A Rift Valley rescue pilot braves storm crosswinds to deliver critical medical supplies. Indie Kenya cinema with creator permission.',
      posterUrl: IMG_KENYAN,
      createdAt: minAgo(30),
    },
    {
      id: 'trl-lagos-syndicate',
      title: 'Lagos Syndicate — Official Trailer',
      youtubeId: 'YE7VzlLtp-4',
      category: 'Nollywood',
      legalSource: 'Nollywood Official',
      year: 2025,
      description:
        'Inside Victoria Island’s highest-stakes corporate conspiracy, one prosecutor refuses to back down. Official Nollywood release.',
      posterUrl: IMG_NOLLYWOOD,
      createdAt: minAgo(60),
    },
    {
      id: 'trl-mumbai-express-official',
      title: 'Mumbai Express — Official Trailer',
      youtubeId: 'R6MlUcmOul8',
      category: 'Bollywood',
      legalSource: 'Bollywood Official',
      year: 2025,
      description:
        'A high-speed cross-city thriller following a railway dispatch officer uncovering a gold heist. Official Bollywood release.',
      posterUrl: IMG_BOLLYWOOD,
      createdAt: minAgo(90),
    },
    {
      id: 'trl-dragon-jade-youku',
      title: 'Legend of Jade Valley — Official Trailer',
      youtubeId: 'eRsGyueVLvQ',
      category: 'Bollywood',
      legalSource: 'China Official / Youku / Tencent',
      year: 2025,
      description:
        'An exiled martial archivist guards an ancient scroll across misty mountain passes. Official Youku / Tencent licensed drama.',
      posterUrl: IMG_HERO,
      createdAt: minAgo(120),
    },
    {
      id: 'trl-his-girl-friday-pd',
      title: 'His Girl Friday (1940) — Public Domain Trailer',
      youtubeId: 'TLkA0RELQ1g',
      category: 'Hollywood Action',
      legalSource: 'Archive.org / Public Domain',
      year: 1940,
      description:
        'Classic fast-talking newsroom comedy preserved in the Archive.org Public Domain film collection.',
      posterUrl: IMG_NIGHTBOUND,
      createdAt: minAgo(150),
    },
    {
      id: 'trl-big-buck-bunny-pd',
      title: 'Big Buck Bunny — Cartoons Public Domain',
      youtubeId: 'SkVqJ1SGeL0',
      category: 'Kenyan Movies',
      legalSource: 'Cartoons Public Domain',
      year: 2008,
      description:
        'Open-licensed Creative Commons animated comedy short available freely under Public Domain / CC-BY terms.',
      posterUrl: IMG_KENYAN,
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
      rating: 5,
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
    users: [],
    myList: [],
    downloadHistory: [],
    follows: [],
    notifications: [],
    userSettings: {},
    reports: [],
    contactMessages: [],
    views: [],
    heroBanner: { ...DEFAULT_HERO_BANNER_CONFIG },
    frontPageBannerText: '',
    frontPagePinnedIds: [],
    frontPageIds: [],
    frontPageOverrides: {},
    vault: { ...EMPTY_ADMIN_VAULT },
    subtitles: [],
    liveRooms: createInitialLiveRooms(),
    liveChat: createInitialLiveChat(),
    liveGifts: [],
    liveUserStats: {},
    adminSessionSecret: crypto.randomBytes(32).toString('hex'),
    stats: {
      baseSubscribers: 0,
      baseViews: 0,
    },
  };
}

export function syncVaultToRuntimeEnv(vault?: Partial<AdminVaultConfig> | null): void {
  if (!vault || typeof process === 'undefined' || !process.env) return;
  const v = normalizeAdminVault(vault);
  if (v.tmdbApiKey) process.env.TMDB_API_KEY = v.tmdbApiKey;
  if (v.youtubeApiKey) process.env.YOUTUBE_API_KEY = v.youtubeApiKey;
  if (v.supabaseUrl) process.env.SUPABASE_URL = v.supabaseUrl;
  if (v.supabaseAnonKey) {
    process.env.SUPABASE_ANON_KEY = v.supabaseAnonKey;
    process.env.SUPABASE_PUBLISHABLE_KEY = v.supabaseAnonKey;
  }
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
    const vault = normalizeAdminVault(parsed.vault);
    const heroBanner = sanitizeHeroBannerConfig(parsed.heroBanner);
    const loaded: PersistentStore = {
      adminSessionSecret: resolvedSecret,
      movies: Array.isArray(parsed.movies) ? parsed.movies : [],
      subtitles: Array.isArray(parsed.subtitles) ? parsed.subtitles : [],
      series:
        Array.isArray(parsed.series) && parsed.series.length > 0
          ? parsed.series.map((s) => ({
              ...s,
              views: typeof s.views === 'number' ? s.views : 0,
              cast: Array.isArray(s.cast) ? s.cast : [],
            }))
          : seeded.series,
      trailers: (() => {
        const rawTrailers = Array.isArray(parsed.trailers) ? parsed.trailers : [];
        const legalExisting = rawTrailers
          .filter((t) =>
            isLegalFunZoneCandidate({
              id: t.id,
              title: t.title,
              description: t.description,
              category: t.category,
              legalSource: t.legalSource,
              year: t.year,
            })
          )
          .map((t) => ({
            ...t,
            legalSource:
              t.legalSource ||
              inferLegalSourceFromMetadata({
                id: t.id,
                title: t.title,
                description: t.description,
                category: t.category,
                year: t.year,
              }) ||
              undefined,
          }));
        if (legalExisting.length === 0) return seeded.trailers;
        const existingIds = new Set(legalExisting.map((t) => t.id));
        const missingSeeds = seeded.trailers.filter((s) => !existingIds.has(s.id));
        return [...legalExisting, ...missingSeeds];
      })(),
      localAds: Array.isArray(parsed.localAds) ? parsed.localAds : [],
      channels: Array.isArray(parsed.channels) ? parsed.channels : seeded.channels,
      adConfig: parsed.adConfig || { ...DEFAULT_AD_CONFIG },
      comments: Array.isArray(parsed.comments) ? parsed.comments : seeded.comments,
      likes: Array.isArray(parsed.likes) ? parsed.likes : seeded.likes,
      subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : [],
      feedback: Array.isArray(parsed.feedback) ? parsed.feedback : [],
      requests: Array.isArray(parsed.requests)
        ? parsed.requests.filter((r) => r.trailerId !== 'trl-dune-two')
        : [],
      profiles: Array.isArray(parsed.profiles) ? parsed.profiles : [],
      watchProgress: Array.isArray(parsed.watchProgress) ? parsed.watchProgress : [],
      users: Array.isArray(parsed.users) ? parsed.users : [],
      myList: Array.isArray(parsed.myList) ? parsed.myList : [],
      downloadHistory: Array.isArray(parsed.downloadHistory) ? parsed.downloadHistory : [],
      follows: Array.isArray(parsed.follows) ? parsed.follows : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      userSettings:
        parsed.userSettings && typeof parsed.userSettings === 'object'
          ? parsed.userSettings
          : {},
      reports: Array.isArray(parsed.reports) ? parsed.reports : [],
      contactMessages: Array.isArray(parsed.contactMessages) ? parsed.contactMessages : [],
      views: Array.isArray(parsed.views) ? parsed.views : [],
      visitors: Array.isArray(parsed.visitors) ? parsed.visitors : [],
      dailyStats: Array.isArray(parsed.dailyStats) ? parsed.dailyStats : [],
      knownVisitorIds: Array.isArray(parsed.knownVisitorIds)
        ? parsed.knownVisitorIds.filter((v): v is string => typeof v === 'string').slice(-5000)
        : [],
      visitorAutoCleanEnabled:
        typeof parsed.visitorAutoCleanEnabled === 'boolean'
          ? parsed.visitorAutoCleanEnabled
          : true,
      visitorRetentionDays:
        parsed.visitorRetentionDays === 14 || parsed.visitorRetentionDays === 30
          ? parsed.visitorRetentionDays
          : 7,
      visitorLastCleanedAt:
        typeof parsed.visitorLastCleanedAt === 'string' ? parsed.visitorLastCleanedAt : null,
      visitorLastDeletedCount: Number(parsed.visitorLastDeletedCount) || 0,
      heroBanner,
      frontPageBannerText: String(
        parsed.frontPageBannerText || heroBanner.bannerText || ''
      ).trim(),
      frontPagePinnedIds: Array.isArray(parsed.frontPagePinnedIds)
        ? parsed.frontPagePinnedIds.filter(
            (id): id is string => typeof id === 'string' && id.trim().length > 0
          )
        : [],
      frontPageIds: Array.isArray(parsed.frontPageIds)
        ? parsed.frontPageIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        : [],
      frontPageOverrides:
        parsed.frontPageOverrides && typeof parsed.frontPageOverrides === 'object'
          ? parsed.frontPageOverrides
          : {},
      vault,
      liveRooms: Array.isArray(parsed.liveRooms)
        ? parsed.liveRooms
        : createInitialLiveRooms(),
      liveChat: Array.isArray(parsed.liveChat)
        ? parsed.liveChat
        : createInitialLiveChat(),
      liveGifts: Array.isArray(parsed.liveGifts) ? parsed.liveGifts : [],
      liveUserStats:
        parsed.liveUserStats && typeof parsed.liveUserStats === 'object'
          ? parsed.liveUserStats
          : {},
      stats: {
        baseSubscribers:
          parsed.stats?.baseSubscribers === 1240
            ? 0
            : Number(parsed.stats?.baseSubscribers) || 0,
        baseViews:
          parsed.stats?.baseViews === 4200000
            ? 0
            : Number(parsed.stats?.baseViews) || 0,
      },
    };
    syncVaultToRuntimeEnv(vault);
    const hadBlockedTrailer =
      Array.isArray(parsed.trailers) &&
      parsed.trailers.some((t) => t.id === 'trl-dune-two');
    if (
      !parsed.adminSessionSecret ||
      hadBlockedTrailer ||
      loaded.trailers.length !== (parsed.trailers?.length ?? 0)
    ) {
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

export function computeAdminDashboardV2(
  store: PersistentStore,
  nowMs = Date.now()
): AdminDashboardV2 {
  const totalEpisodes = store.series.reduce(
    (sum, s) =>
      sum + s.seasons.reduce((epSum, sn) => epSum + sn.episodes.length, 0),
    0
  );

  const dayCounts = new Map<string, number>();
  for (const dl of store.downloadHistory) {
    const d = dl.downloadedAt?.slice(0, 10);
    if (d) {
      dayCounts.set(d, (dayCounts.get(d) || 0) + 1);
    }
  }

  const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const downloadsLast7Days: DailyDownloadCount[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const dt = new Date(nowMs - offset * 86_400_000);
    const isoDate = dt.toISOString().slice(0, 10);
    const label = weekdayNames[dt.getUTCDay()];
    downloadsLast7Days.push({
      date: isoDate,
      label,
      count: dayCounts.get(isoDate) || 0,
    });
  }

  const recentReports = [...store.reports]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 5);

  const recentSignups = [...store.users]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 5)
    .map(toPublicUser);

  return {
    totalUsers: store.users.length,
    totalMovies: store.movies.length,
    totalSeries: store.series.length,
    totalEpisodes,
    totalDownloads: store.downloadHistory.length,
    newReportsCount: store.reports.filter((r) => r.status === 'new').length,
    unreadMessagesCount: store.contactMessages.filter((m) => !m.read).length,
    recentReports,
    recentSignups,
    downloadsLast7Days,
  };
}
