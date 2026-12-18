export type AgeRating = 'All Ages' | 'PG' | '13+' | '18+';

export const STREAMWILLY_GENRES = [
  'Action',
  'Comedy',
  'Drama',
  'Horror',
  'Romance',
  'Thriller',
  'Nollywood',
  'Kids',
  'Documentary',
] as const;

export const HOMEPAGE_FILTER_CHIPS = [
  'All',
  'Movies',
  'Series',
  ...STREAMWILLY_GENRES,
] as const;

export type HomeFilterKey = (typeof HOMEPAGE_FILTER_CHIPS)[number] | Exclude<CategoryKey, 'All'>;

export type CategoryKey =
  | 'All'
  | 'Hollywood Action'
  | 'Nollywood'
  | 'Bollywood'
  | 'Kenyan Movies';

export type LegalFunZoneSource =
  | 'Archive.org / Public Domain'
  | 'Nollywood Official'
  | 'Bollywood Official'
  | 'China Official / Youku / Tencent'
  | 'Kenya / Indie'
  | 'Cartoons Public Domain';

export const LEGAL_FUNZONE_SOURCES: readonly LegalFunZoneSource[] = [
  'Archive.org / Public Domain',
  'Nollywood Official',
  'Bollywood Official',
  'China Official / Youku / Tencent',
  'Kenya / Indie',
  'Cartoons Public Domain',
] as const;

export type VideoSourceType = 'upload' | 'youtube';

export interface CastMember {
  tmdbPersonId?: number;
  name: string;
  role: string;
  character?: string;
  initials: string;
  profileUrl?: string | null;
}

export type SubtitleTrackLanguage =
  | 'English'
  | 'Kiswahili'
  | 'Arabic'
  | 'French'
  | 'Spanish';

export interface MovieSubtitleTrack {
  id: string;
  movieId: string;
  language: SubtitleTrackLanguage | string;
  fileName: string;
  fileUrl?: string;
  srtContent: string;
  createdAt: string;
}

export interface MovieItem {
  id: string;
  youtubeId: string;
  youtubeUrl?: string;
  trailerYoutubeId?: string;
  videoType?: VideoSourceType;
  videoUrl?: string;
  downloadUrl?: string;
  tmdbId?: number;
  isTmdbTrending?: boolean;
  legalSource?: LegalFunZoneSource | string;
  title: string;
  youtubeTitle: string;
  year: number;
  durationSeconds: number;
  durationLabel: string;
  rating: number;
  voteCount?: number;
  popularity?: number;
  type?: 'movie' | 'series';
  runtime?: number;
  numberOfSeasons?: number;
  numberOfEpisodes?: number;
  seasons?: Array<{
    seasonNumber: number;
    name: string;
    episodeCount?: number;
    posterUrl?: string | null;
    episodes?: Array<{
      id: string;
      episodeNumber: number;
      title: string;
      videoUrl: string;
      durationLabel?: string;
    }>;
  }>;
  status?: string;
  trailerUrl?: string;
  ageRating?: AgeRating;
  genres: string[];
  category: Exclude<CategoryKey, 'All'>;
  description: string;
  posterUrl: string;
  backdropUrl: string;
  channelTitle: string;
  channelId?: string;
  approved: boolean;
  frontPage: boolean;
  trending: boolean;
  createdAt?: string;
  views: number;
  uploadedAt: string;
  cast: CastMember[];
}

export interface Episode {
  id: string;
  episodeNumber: number;
  title: string;
  youtubeId: string;
  videoType?: VideoSourceType;
  videoUrl?: string;
  downloadUrl?: string;
  durationSeconds: number;
  durationLabel: string;
  description: string;
  thumbnailUrl: string;
}

export interface Season {
  seasonNumber: number;
  episodes: Episode[];
}

export interface SeriesItem {
  id: string;
  tmdbId?: number;
  isTmdbTrending?: boolean;
  trailerYoutubeId?: string;
  legalSource?: LegalFunZoneSource | string;
  title: string;
  year: number;
  rating: number;
  maturityRating: string;
  ageRating?: AgeRating;
  genres: string[];
  category: Exclude<CategoryKey, 'All'>;
  description: string;
  posterUrl: string;
  backdropUrl: string;
  approved: boolean;
  frontPage: boolean;
  createdAt?: string;
  views: number;
  cast: CastMember[];
  seasons: Season[];
}

export interface AdminTrailer {
  id: string;
  tmdbId?: number;
  mediaType?: 'movie' | 'tv';
  typeLabel?: 'Movie' | 'Series';
  isUpcoming?: boolean;
  isCuratedFunZone?: boolean;
  linkedMovieId?: string;
  linkedSeriesId?: string;
  legalSource?: LegalFunZoneSource | string;
  funZoneCategory?: string;
  title: string;
  youtubeId: string;
  youtubeUrl?: string;
  videoType?: VideoSourceType;
  videoUrl?: string;
  category: Exclude<CategoryKey, 'All'> | (string & {});
  year: number;
  rating?: number | null;
  description: string;
  posterUrl: string;
  createdAt: string;
}

export interface WatchProgressItem {
  id: string;
  viewerId: string;
  itemType: 'movie' | 'series';
  itemId: string;
  title: string;
  posterUrl: string;
  backdropUrl: string;
  seasonNumber?: number;
  episodeId?: string;
  episodeNumber?: number;
  episodeTitle?: string;
  positionSeconds: number;
  durationSeconds: number;
  updatedAt: number;
}

export type EngagementTargetType = 'movie' | 'series' | 'trailer';

export interface TitleComment {
  id: string;
  targetId: string;
  targetType: EngagementTargetType;
  userId: string;
  authorName: string;
  text: string;
  rating?: number;
  createdAt: string;
}

export interface TitleLikeRecord {
  id: string;
  targetId: string;
  targetType: EngagementTargetType;
  userId: string;
  createdAt: string;
}

export interface SubscriptionRecord {
  id: string;
  channelHandle: '@StreamWilly';
  userId: string;
  createdAt: string;
}

export type FeedbackCategory = 'bug' | 'suggestion' | 'playback' | 'other';

export interface FeedbackEntry {
  id: string;
  userId: string;
  authorName: string;
  category: FeedbackCategory;
  message: string;
  status: 'open' | 'reviewed';
  createdAt: string;
}

export interface MovieRequestEntry {
  id: string;
  userId: string;
  requesterName: string;
  trailerId: string;
  title: string;
  type?: 'movie' | 'series';
  status: 'pending' | 'fulfilled';
  createdAt: string;
}

export interface ViewerProfile {
  id: string;
  displayName: string;
  phoneNumber?: string;
  authMode: 'guest' | 'phone';
  createdAt: string;
  updatedAt: string;
}

export type LocalAdLinkType = 'whatsapp' | 'phone' | 'website';
export type LocalAdPlacement = 'preroll' | 'feed' | 'both' | 'top_home' | 'in_feed';
export type LocalAdMovieScope = 'all' | 'selected' | 'off';
export type LocalAdFrequency = 'every' | 'daily' | 'hourly';

export interface LocalAd {
  id: string;
  businessName: string;
  businessPhone?: string;
  linkType?: LocalAdLinkType;
  tagline?: string;
  imageUrl?: string;
  videoUrl?: string;
  durationSeconds?: number;
  linkUrl: string;
  position: LocalAdPlacement;
  movieScope?: LocalAdMovieScope;
  selectedMovieIds?: string[];
  preRollEnabled?: boolean;
  frequency?: LocalAdFrequency;
  durationDays?: number;
  startDate?: string;
  endDate?: string;
  showOnFrontPage?: boolean;
  active: boolean;
  createdAt: string;
}

export interface AdminVaultConfig {
  youtubeApiKey: string;
  tmdbApiKey: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  cloudinaryCloudName: string;
  cloudinaryApiKey: string;
  cloudinaryApiSecret: string;
  cloudinaryUploadPreset: string;
  appUrl: string;
  adminPassword: string;
}

export interface AdConfig {
  adsEnabled: boolean;
  bannerUnitId: string;
  interstitialUnitId: string;
  nativeUnitId: string;
}

export interface ChannelRecord {
  id: string;
  channelId: string;
  title: string;
  importedCount: number;
  addedAt: string;
}

export interface ContinueWatchingEntry {
  seriesId: string;
  seasonNumber: number;
  episodeId: string;
  episodeNumber: number;
  episodeTitle: string;
  positionSeconds: number;
  durationSeconds: number;
  updatedAt: number;
}

export interface AdminStats {
  totalMovies: number;
  totalSeries: number;
  totalTrailers: number;
  totalViews: number;
  totalRequests: number;
  totalFeedback: number;
  subscribersCount: number;
  weeklyMoviesDelta: number;
  weeklyViewsDelta: number;
}

export interface EngagementSummary {
  likesCount: number;
  likedByMe: boolean;
  comments: TitleComment[];
  subscribersCount: number;
  subscribedByMe: boolean;
}

export type HeroSlideBadge = 'TRENDING' | 'NEW' | 'SPONSORED' | 'AD';

export interface HeroBannerItemConfig {
  id: string;
  itemType: 'movie' | 'series' | 'ad';
  badge?: HeroSlideBadge;
  enabled: boolean;
}

export interface HeroBannerConfig {
  items: HeroBannerItemConfig[];
  pinnedId?: string;
  maxSlides: number; // 1..5, default 5
  intervalSeconds: 5 | 7 | 10;
  bannerText?: string;
}

export interface CatalogPayload {
  movies: MovieItem[];
  series: SeriesItem[];
  trailers: AdminTrailer[];
  tmdbTrending?: {
    movies: MovieItem[];
    series: SeriesItem[];
  };
  localAds: LocalAd[];
  adConfig: AdConfig;
  youtubeApiConfigured: boolean;
  tmdbApiConfigured: boolean;
  subscribersCount: number;
  subscribedByMe: boolean;
  heroBanner?: HeroBannerConfig;
  frontPageBannerText?: string;
  frontPagePinnedIds?: string[];
  frontPageIds?: string[];
}

// ============================================================================
// STREAWMILLY V2 TYPES (Accounts, Downloads, Settings, Notifications, Reports)
// ============================================================================

export interface UserAccountPublic {
  id: string;
  name: string;
  email: string;
  isVerified: boolean;
  createdAt: string;
}

export type DownloadSpeedMode = 'normal' | 'fast' | 'max';
export type DownloadMethodMode = 'standard' | 'keep_searching';
export type DownloadQualityMode = '360p' | '480p' | '720p' | '1080p';
export type SkipJumpSeconds = 5 | 10 | 15 | 30;
export type PlaybackSpeedRate = 0.5 | 0.75 | 1 | 1.25 | 1.5 | 2;

export interface StreamWillySettings {
  wifiOnly: boolean;
  downloadsAtOnce: 1 | 2 | 3 | 4;
  deleteAfterWatching: boolean;
  downloadSpeed: DownloadSpeedMode;
  tellMeWhenFinishes: boolean;
  automaticDownloadPages: boolean;
  downloadMethod: DownloadMethodMode;
  bestQuality: DownloadQualityMode;
  offerCopiedYouTubeLinks: boolean;
  saveToDeviceFiles: boolean;
  playNextEpisodeAuto: boolean;
  subtitlesOnAuto: boolean;
  skipJumpsSeconds: SkipJumpSeconds;
  startingSpeed: PlaybackSpeedRate;
  blockAds: boolean;
}

export type OfflineDownloadStatus = 'downloading' | 'downloaded' | 'failed';

export interface OfflineDownloadItem {
  id: string;
  contentId: string;
  contentType: 'movie' | 'episode';
  seriesId?: string;
  seasonNumber?: number;
  episodeNumber?: number;
  title: string;
  subtitle?: string;
  posterUrl: string;
  videoUrl: string;
  filename: string;
  sizeBytes: number;
  progress: number;
  status: OfflineDownloadStatus;
  errorMessage?: string;
  createdAt: number;
  updatedAt: number;
}

export interface DownloadHistoryItem {
  id: string;
  userId: string;
  contentId: string;
  contentType: 'movie' | 'episode';
  title: string;
  seasonNumber?: number;
  episodeNumber?: number;
  posterUrl?: string;
  downloadedAt: string;
}

export interface MyListItem {
  id: string;
  userId: string;
  contentId: string;
  contentType: 'movie' | 'series';
  createdAt: string;
}

export interface SeriesFollowItem {
  id: string;
  userId: string;
  seriesId: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  seriesId?: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export type ReportReason =
  | 'Video not playing'
  | 'Wrong movie'
  | 'Bad quality'
  | 'Audio problem'
  | 'Other';

export interface ReportItem {
  id: string;
  userId?: string;
  contentId: string;
  contentType: 'movie' | 'series';
  title: string;
  reason: ReportReason;
  message?: string;
  status: 'new' | 'fixed';
  createdAt: string;
}

export interface ContactMessageItem {
  id: string;
  name: string;
  email: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface DailyDownloadCount {
  date: string;
  label: string;
  count: number;
}

export interface AdminDashboardV2 {
  totalUsers: number;
  totalMovies: number;
  totalSeries: number;
  totalEpisodes: number;
  totalDownloads: number;
  newReportsCount: number;
  unreadMessagesCount: number;
  recentReports: ReportItem[];
  recentSignups: UserAccountPublic[];
  downloadsLast7Days: DailyDownloadCount[];
}

export interface ViewRecord {
  id: string;
  movie_id: string;
  user_id?: string | null;
  title?: string;
  category?: string;
  poster_url?: string;
  item_type?: 'movie' | 'series' | 'trailer';
  created_at: string;
}

export type AnalyticsPeriod = 'week' | 'month' | 'all';

export interface AdminAnalyticsGuestItem {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  dateJoined: string;
  timeAgo: string;
}

export interface AdminAnalyticsTopTitleItem {
  movieId: string;
  title: string;
  posterUrl: string;
  category: string;
  viewsCount: number;
  itemType: 'movie' | 'series' | 'trailer';
}

export interface AdminAnalyticsPayload {
  totalUsers: number;
  newUsersToday: number;
  newestGuests: AdminAnalyticsGuestItem[];
  totalViews: number;
  mostWatched: Record<AnalyticsPeriod, AdminAnalyticsTopTitleItem[]>;
  viewsLast7Days?: Array<{
    date: string;
    label: string;
    count: number;
  }>;
  supabaseTablesMissing?: {
    profiles: boolean;
    views: boolean;
  };
}

export type VisitorRetentionDays = 7 | 14 | 30;
export type VisitorDeviceType = 'Android' | 'iPhone' | 'Tablet' | 'Desktop';
export type VisitorBrowserType = 'FB Lite' | 'Messenger' | 'Chrome' | 'Safari' | 'Edge' | 'Other';

export interface VisitorRecord {
  id: string;
  visitId: string;
  entered_at: string;
  left_at: string | null;
  duration_seconds: number;
  movie_watched: string;
  device: VisitorDeviceType;
  city: string;
  browser: VisitorBrowserType;
  page: string;
  is_new?: boolean;
}

export interface DailyStatsRow {
  date: string; // YYYY-MM-DD (UTC)
  total_visitors: number;
  new_users: number;
  returning_users: number;
  total_watch_seconds: number;
  top_movie: string;
  movie_counts: Record<string, number>;
  hourly_visitors: number[]; // length 24
}

export interface LivePresenceUser {
  id: string;
  visitId: string;
  entered_at: string;
  last_seen_at: number;
  duration_seconds: number;
  movie_watched: string;
  device: VisitorDeviceType;
  city: string;
  browser: VisitorBrowserType;
  page: string;
}

export interface LeftPresenceUser {
  id: string;
  visitId: string;
  left_at: string;
  duration_seconds: number;
  movie_watched: string;
  device: VisitorDeviceType;
  city: string;
  page: string;
}

export interface LiveVisitorsPayload {
  liveCount: number;
  liveUsers: LivePresenceUser[];
  leftUsers: LeftPresenceUser[];
  todayVisitors: VisitorRecord[];
  totals: {
    visitorsToday: number;
    visitorsThisWeek: number;
    visitorsThisMonth: number;
    watchSecondsToday: number;
    topMovieToday: { title: string; count: number } | null;
    topMovieThisWeek: { title: string; count: number } | null;
    newUsersToday: number;
    returningUsersToday: number;
  };
  charts: {
    hourlyToday: Array<{ hour: number; label: string; count: number }>;
    weeklyDays: Array<{ date: string; label: string; count: number }>;
    topMoviesWeek: Array<{ title: string; count: number }>;
  };
  retention: {
    autoCleanEnabled: boolean;
    keepDays: VisitorRetentionDays;
    lastCleanedAt: string | null;
    lastDeletedCount: number;
  };
  storage: {
    estimatedBytes: number;
    estimatedMb: number;
    maxMb: number;
    percentUsed: number;
    totalRows: number;
    maxRows: number;
    status: 'safe' | 'warning';
    visitorsRowCount: number;
    dailyStatsRowCount: number;
  };
  supabaseTablesMissing?: {
    visitors: boolean;
    dailyStats: boolean;
  };
  setupSql: string;
}

export type LiveGiftKey = 'rose' | 'lion' | 'crown';

export interface LiveGiftMeta {
  key: LiveGiftKey;
  label: string;
  emoji: string;
  coins: number;
}

export interface LiveGuestSlot {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  cameraOn: boolean;
  micMuted: boolean;
}

export interface LiveChatMessage {
  id: string;
  roomId: string;
  userId: string;
  authorName: string;
  authorAvatar?: string;
  text: string;
  giftKey?: LiveGiftKey;
  createdAt: string;
}

export interface LiveGiftEvent {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  giftKey: LiveGiftKey;
  coins: number;
  createdAt: string;
}

export interface LiveRoomItem {
  id: string;
  roomName: string;
  jitsiUrl: string;
  hostId: string;
  hostUsername: string;
  hostName: string;
  hostAvatar: string;
  hostPosterUrl: string;
  title: string;
  viewersCount: number;
  likesCount: number;
  hostFollowersCount: number;
  status: 'live' | 'ended';
  guests: LiveGuestSlot[];
  startedAt: string;
}

export interface UserLiveStats {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  followersCount: number;
  level: number;
  coins: number;
  followingHostIds: string[];
}
