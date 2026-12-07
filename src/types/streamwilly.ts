export type CategoryKey =
  | 'All'
  | 'Hollywood Action'
  | 'Nollywood'
  | 'Bollywood'
  | 'Kenyan Movies';

export type VideoSourceType = 'upload' | 'youtube';

export interface CastMember {
  name: string;
  role: string;
  initials: string;
  profileUrl?: string | null;
}

export interface MovieItem {
  id: string;
  youtubeId: string;
  trailerYoutubeId?: string;
  videoType?: VideoSourceType;
  videoUrl?: string;
  tmdbId?: number;
  isTmdbTrending?: boolean;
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
  videoType?: VideoSourceType;
  videoUrl?: string;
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
  views: number;
  cast: CastMember[];
  seasons: Season[];
}

export interface AdminTrailer {
  id: string;
  tmdbId?: number;
  mediaType?: 'movie' | 'tv';
  isUpcoming?: boolean;
  title: string;
  youtubeId: string;
  videoType?: VideoSourceType;
  videoUrl?: string;
  category: Exclude<CategoryKey, 'All'>;
  year: number;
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
}
