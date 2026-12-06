import fs from 'fs';
import path from 'path';
import type {
  AdConfig,
  AdminStats,
  ChannelRecord,
  ChatBlockRecord,
  ChatMessage,
  ChatReportRecord,
  ChatThreadMeta,
  FollowRelation,
  LocalAd,
  MovieItem,
  PrivateNotification,
  ReelItem,
  SeriesItem,
  UserAccount,
} from '../types/streamwilly';
import { DEFAULT_AD_CONFIG } from '../utils/adsEngine';

export interface PersistentStore {
  adminPasswordHash: string | null;
  movies: MovieItem[];
  series: SeriesItem[];
  localAds: LocalAd[];
  channels: ChannelRecord[];
  adConfig: AdConfig;
  users: UserAccount[];
  follows: FollowRelation[];
  reels: ReelItem[];
  notifications: PrivateNotification[];
  chatMessages: ChatMessage[];
  chatBlocks: ChatBlockRecord[];
  chatReports: ChatReportRecord[];
  chatThreadMeta: ChatThreadMeta[];
  stats: {
    totalUsers: number;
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

const DEFAULT_CAST = [
  { name: 'Jake Morrison', role: 'Lead Operative', initials: 'JM' },
  { name: 'Elena Ríos', role: 'Cyber Analyst', initials: 'ER' },
  { name: 'Marcus Lee', role: 'Field Commander', initials: 'ML' },
  { name: 'Victor Kane', role: 'Director', initials: 'VK' },
];

function createSeedSocialData() {
  const now = Date.now();
  const minAgo = (m: number) => new Date(now - m * 60_000).toISOString();

  const users: UserAccount[] = [
    {
      id: 'usr-john',
      username: 'john',
      displayName: 'John Kamau',
      avatarUrl: IMG_KENYAN,
      bio: 'Kenyan action filmmaker & stunt choreographer.',
      online: true,
      lastActiveAt: minAgo(1),
      allowMutualChats: true,
      showOnlineStatus: true,
      readReceipts: true,
      createdAt: minAgo(4000),
    },
    {
      id: 'usr-mary',
      username: 'mary',
      displayName: 'Mary Okonkwo',
      avatarUrl: IMG_NOLLYWOOD,
      bio: 'Nollywood behind-the-scenes director & host.',
      online: true,
      lastActiveAt: minAgo(2),
      allowMutualChats: true,
      showOnlineStatus: true,
      readReceipts: true,
      createdAt: minAgo(3500),
    },
    {
      id: 'usr-kevin',
      username: 'kevin',
      displayName: 'Kevin Sharma',
      avatarUrl: IMG_BOLLYWOOD,
      bio: 'Bollywood action editing & cinema breakdowns.',
      online: false,
      lastActiveAt: minAgo(5),
      allowMutualChats: true,
      showOnlineStatus: true,
      readReceipts: true,
      createdAt: minAgo(3000),
    },
    {
      id: 'usr-amina',
      username: 'amina',
      displayName: 'Amina Hassan',
      avatarUrl: IMG_HERO,
      bio: 'Independent thriller cinematographer.',
      online: true,
      lastActiveAt: minAgo(1),
      allowMutualChats: true,
      showOnlineStatus: true,
      readReceipts: true,
      createdAt: minAgo(2500),
    },
  ];

  const follows: FollowRelation[] = [
    { followerId: 'usr-john', followingId: 'usr-mary', createdAt: minAgo(200) },
    { followerId: 'usr-mary', followingId: 'usr-john', createdAt: minAgo(190) },
  ];

  const reels: ReelItem[] = [
    {
      id: 'reel-nairobi-stunt',
      authorId: 'usr-john',
      authorUsername: 'john',
      authorAvatarUrl: IMG_KENYAN,
      title: 'Behind the Scenes: Nairobi Rooftop Chase',
      description: 'Full 4-minute breakdown of our practical wire rig stunt across Westlands.',
      caption: 'Practical rooftop stunt rehearsal in Nairobi! Watch till the jump.',
      hashtags: ['#NairobiNights', '#KenyanCinema', '#Stunts'],
      videoUrl: 'animated://nairobi-stunt',
      posterUrl: IMG_KENYAN,
      durationSeconds: 272, // 4:32 -> triggers "Long Reel - 5 Min Max"
      likes: ['usr-mary', 'usr-amina'],
      comments: [
        {
          id: 'cmt-1',
          reelId: 'reel-nairobi-stunt',
          userId: 'usr-mary',
          username: 'mary',
          avatarUrl: IMG_NOLLYWOOD,
          text: 'That practical harness work is unreal! No CGI needed.',
          createdAt: minAgo(18),
          replies: [
            {
              id: 'rep-1',
              commentId: 'cmt-1',
              userId: 'usr-john',
              username: 'john',
              avatarUrl: IMG_KENYAN,
              text: 'Appreciate you Mary! Took 14 takes to nail the landing.',
              createdAt: minAgo(14),
            },
          ],
        },
      ],
      reports: [],
      autoHidden: false,
      createdAt: minAgo(45),
      compressed: true,
    },
    {
      id: 'reel-lagos-monologue',
      authorId: 'usr-mary',
      authorUsername: 'mary',
      authorAvatarUrl: IMG_NOLLYWOOD,
      title: 'One-Take Rain Scene on Set in Lagos',
      description: 'Uninterrupted dramatic sequence filmed on Victoria Island.',
      caption: 'Lighting a rainy night showdown in one continuous take.',
      hashtags: ['#Nollywood', '#Cinematography', '#LagosRun'],
      videoUrl: 'animated://lagos-scene',
      posterUrl: IMG_NOLLYWOOD,
      durationSeconds: 42,
      likes: ['usr-john', 'usr-kevin'],
      comments: [
        {
          id: 'cmt-2',
          reelId: 'reel-lagos-monologue',
          userId: 'usr-kevin',
          username: 'kevin',
          avatarUrl: IMG_BOLLYWOOD,
          text: 'Look at the color grading on those streetlamps!',
          createdAt: minAgo(12),
          replies: [],
        },
      ],
      reports: [],
      autoHidden: false,
      createdAt: minAgo(90),
      compressed: true,
    },
    {
      id: 'reel-mumbai-score',
      authorId: 'usr-kevin',
      authorUsername: 'kevin',
      authorAvatarUrl: IMG_BOLLYWOOD,
      title: 'Building the Dhamaka Action Score Live',
      description: 'Layering dhol percussion and orchestral brass for the finale sequence.',
      caption: 'Wait for the percussion drop at 1:15 in this score session.',
      hashtags: ['#Bollywood', '#FilmScore', '#Dhamaka'],
      videoUrl: 'animated://mumbai-score',
      posterUrl: IMG_BOLLYWOOD,
      durationSeconds: 185, // 3:05 -> triggers "Long Reel - 5 Min Max"
      likes: ['usr-john'],
      comments: [],
      reports: [],
      autoHidden: false,
      createdAt: minAgo(120),
      compressed: true,
    },
    {
      id: 'reel-hollywood-nightops',
      authorId: 'usr-amina',
      authorUsername: 'amina',
      authorAvatarUrl: IMG_HERO,
      title: 'Tactical Night Vision Lens Test',
      description: 'Testing anamorphic prime lenses under sodium streetlights.',
      caption: 'Which flare profile fits Black Ops Rising better?',
      hashtags: ['#HollywoodAction', '#Filmmaking', '#NightOps'],
      videoUrl: 'animated://night-ops',
      posterUrl: IMG_HERO,
      durationSeconds: 54,
      likes: ['usr-mary'],
      comments: [],
      reports: [],
      autoHidden: false,
      createdAt: minAgo(180),
      compressed: true,
    },
  ];

  return { users, follows, reels };
}

function createSeedStore(): PersistentStore {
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
      channelTitle: 'CinemaHub',
      approved: true,
      frontPage: true,
      trending: true,
      views: 842100,
      uploadedAt: '2h ago',
      cast: DEFAULT_CAST,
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
      channelTitle: 'ThrillerTV',
      approved: true,
      frontPage: true,
      trending: true,
      views: 618900,
      uploadedAt: '5h ago',
      cast: DEFAULT_CAST,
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
      channelTitle: 'ActionVault',
      approved: true,
      frontPage: true,
      trending: true,
      views: 492300,
      uploadedAt: '1 day ago',
      cast: DEFAULT_CAST,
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
      channelTitle: 'CinemaHub',
      approved: true,
      frontPage: true,
      trending: true,
      views: 389400,
      uploadedAt: '1 day ago',
      cast: DEFAULT_CAST,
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
      channelTitle: 'CrimeCinema',
      approved: true,
      frontPage: false,
      trending: true,
      views: 274100,
      uploadedAt: '2 days ago',
      cast: DEFAULT_CAST,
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
      channelTitle: 'ActionVault',
      approved: true,
      frontPage: false,
      trending: true,
      views: 245000,
      uploadedAt: '2 days ago',
      cast: DEFAULT_CAST,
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
      channelTitle: 'NollyPrime',
      approved: true,
      frontPage: true,
      trending: true,
      views: 412000,
      uploadedAt: '1 day ago',
      cast: DEFAULT_CAST,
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
      channelTitle: 'NollyPrime',
      approved: true,
      frontPage: false,
      trending: false,
      views: 319000,
      uploadedAt: '2 days ago',
      cast: DEFAULT_CAST,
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
      channelTitle: 'BollywoodCinema',
      approved: true,
      frontPage: true,
      trending: true,
      views: 521000,
      uploadedAt: '1 day ago',
      cast: DEFAULT_CAST,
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
      channelTitle: 'DesiFlix',
      approved: true,
      frontPage: false,
      trending: false,
      views: 215000,
      uploadedAt: '4 days ago',
      cast: DEFAULT_CAST,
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
      channelTitle: 'KenyaCinema',
      approved: true,
      frontPage: true,
      trending: true,
      views: 342000,
      uploadedAt: '12h ago',
      cast: DEFAULT_CAST,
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
      channelTitle: 'KenyaCinema',
      approved: true,
      frontPage: false,
      trending: true,
      views: 298000,
      uploadedAt: '2 days ago',
      cast: DEFAULT_CAST,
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

  const social = createSeedSocialData();

  return {
    adminPasswordHash: null,
    movies,
    series,
    localAds: [],
    channels,
    adConfig: { ...DEFAULT_AD_CONFIG },
    users: social.users,
    follows: social.follows,
    reels: social.reels,
    notifications: [],
    chatMessages: [],
    chatBlocks: [],
    chatReports: [],
    chatThreadMeta: [],
    stats: {
      totalUsers: 56392,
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
    return {
      adminPasswordHash: parsed.adminPasswordHash ?? null,
      movies: Array.isArray(parsed.movies) && parsed.movies.length > 0 ? parsed.movies : seeded.movies,
      series: Array.isArray(parsed.series) && parsed.series.length > 0 ? parsed.series : seeded.series,
      localAds: Array.isArray(parsed.localAds) ? parsed.localAds : [],
      channels: Array.isArray(parsed.channels) ? parsed.channels : seeded.channels,
      adConfig: parsed.adConfig || { ...DEFAULT_AD_CONFIG },
      users: Array.isArray(parsed.users) && parsed.users.length > 0 ? parsed.users : seeded.users,
      follows: Array.isArray(parsed.follows) ? parsed.follows : seeded.follows,
      reels: Array.isArray(parsed.reels) && parsed.reels.length > 0 ? parsed.reels : seeded.reels,
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      chatMessages: Array.isArray(parsed.chatMessages) ? parsed.chatMessages : [],
      chatBlocks: Array.isArray(parsed.chatBlocks) ? parsed.chatBlocks : [],
      chatReports: Array.isArray(parsed.chatReports) ? parsed.chatReports : [],
      chatThreadMeta: Array.isArray(parsed.chatThreadMeta) ? parsed.chatThreadMeta : [],
      stats: parsed.stats || seeded.stats,
    };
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
  const reportedReelsCount = store.reels.filter(
    (r) => r.reports.length > 0 || r.autoHidden
  ).length;
  return {
    totalMovies: store.movies.length,
    totalSeries: store.series.length,
    totalUsers: store.stats.totalUsers + Math.max(0, store.users.length - 4),
    totalViews: store.stats.baseViews + movieViews,
    totalReels: store.reels.length,
    reportedReelsCount,
    weeklyMoviesDelta: 24,
    weeklyUsersDelta: 982,
    weeklyViewsDelta: 312000,
  };
}
