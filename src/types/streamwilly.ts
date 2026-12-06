export type CategoryKey =
  | 'All'
  | 'Hollywood Action'
  | 'Nollywood'
  | 'Bollywood'
  | 'Kenyan Movies';

export interface CastMember {
  name: string;
  role: string;
  initials: string;
}

export interface MovieItem {
  id: string;
  youtubeId: string;
  title: string;
  youtubeTitle: string;
  year: number;
  durationSeconds: number;
  durationLabel: string;
  rating: number;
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
  views: number;
  uploadedAt: string;
  cast: CastMember[];
}

export interface Episode {
  id: string;
  episodeNumber: number;
  title: string;
  youtubeId: string;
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
  title: string;
  year: number;
  rating: number;
  maturityRating: string;
  genres: string[];
  category: Exclude<CategoryKey, 'All'>;
  description: string;
  posterUrl: string;
  backdropUrl: string;
  approved: boolean;
  frontPage: boolean;
  seasons: Season[];
}

export interface LocalAd {
  id: string;
  businessName: string;
  tagline: string;
  imageUrl: string;
  linkUrl: string;
  position: 'top_home' | 'in_feed';
  active: boolean;
  createdAt: string;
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

export interface DownloadEntry {
  id: string;
  kind: 'movie' | 'episode';
  title: string;
  subtitle: string;
  youtubeId: string;
  posterUrl: string;
  durationLabel: string;
  savedAt: string;
  seriesId?: string;
  seasonNumber?: number;
  episodeId?: string;
}

export interface AdminStats {
  totalMovies: number;
  totalSeries: number;
  totalUsers: number;
  totalViews: number;
  totalReels: number;
  reportedReelsCount: number;
  weeklyMoviesDelta: number;
  weeklyUsersDelta: number;
  weeklyViewsDelta: number;
}

export interface UserAccount {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  bio: string;
  online: boolean;
  lastActiveAt: string;
  allowMutualChats: boolean;
  showOnlineStatus: boolean;
  readReceipts: boolean;
  createdAt: string;
}

export interface FollowRelation {
  followerId: string;
  followingId: string;
  createdAt: string;
}

export interface ReelReply {
  id: string;
  commentId: string;
  userId: string;
  username: string;
  avatarUrl: string;
  text: string;
  createdAt: string;
}

export interface ReelComment {
  id: string;
  reelId: string;
  userId: string;
  username: string;
  avatarUrl: string;
  text: string;
  createdAt: string;
  replies: ReelReply[];
}

export interface ReelReport {
  userId: string;
  reason: string;
  createdAt: string;
}

export interface ReelItem {
  id: string;
  authorId: string;
  authorUsername: string;
  authorAvatarUrl: string;
  title: string;
  description: string;
  caption: string;
  hashtags: string[];
  videoUrl: string;
  posterUrl: string;
  durationSeconds: number;
  likes: string[];
  comments: ReelComment[];
  reports: ReelReport[];
  autoHidden: boolean;
  createdAt: string;
  compressed: boolean;
}

export interface PrivateNotification {
  id: string;
  recipientUserId: string;
  actorUserId: string;
  actorUsername: string;
  actorAvatarUrl: string;
  type: 'like' | 'comment' | 'reply' | 'follow';
  message: string;
  reelId?: string;
  read: boolean;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  recipientId: string;
  kind: 'text' | 'emoji' | 'photo' | 'voice' | 'like';
  text: string;
  mediaUrl?: string;
  voiceDurationSeconds?: number;
  replyToMessageId?: string;
  replyToPreview?: string;
  readByRecipient: boolean;
  createdAt: string;
}

export interface ChatBlockRecord {
  blockerId: string;
  blockedId: string;
  createdAt: string;
}

export interface ChatReportRecord {
  id: string;
  reporterId: string;
  reportedUserId: string;
  reason: string;
  createdAt: string;
}

export interface ChatThreadMeta {
  userId: string;
  peerId: string;
  muted: boolean;
  deletedAt?: string;
}

export interface CatalogPayload {
  movies: MovieItem[];
  series: SeriesItem[];
  localAds: LocalAd[];
  adConfig: AdConfig;
  youtubeApiConfigured: boolean;
}
