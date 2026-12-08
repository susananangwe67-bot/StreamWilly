import React, { useCallback, useEffect, useState } from 'react';
import { Check, Eye, Lock, MessageSquare, Send, Star, ThumbsUp } from 'lucide-react';
import {
  syncCommentToFirestore,
  syncLikeToFirestore,
  syncSubscriptionToFirestore,
} from '../firebase';
import type { CastMember, TitleComment, UserAccountPublic } from '../types/streamwilly';

interface PlayerEngagementBarProps {
  targetType: 'movie' | 'series';
  targetId: string;
  views: number;
  cast: CastMember[];
  viewerId: string;
  viewerName: string;
  user?: UserAccountPublic | null;
  authToken?: string | null;
  onRequireLogin?: () => void;
  onShowToast?: (msg: string) => void;
}

function formatCompactCount(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return String(num);
}

export const PlayerEngagementBar: React.FC<PlayerEngagementBarProps> = ({
  targetType,
  targetId,
  views,
  cast,
  viewerId,
  viewerName,
  user = null,
  authToken = null,
  onRequireLogin,
  onShowToast,
}) => {
  const [likesCount, setLikesCount] = useState(0);
  const [likedByMe, setLikedByMe] = useState(false);
  const [comments, setComments] = useState<TitleComment[]>([]);
  const [averageRating, setAverageRating] = useState<number | null>(null);
  const [ratingsCount, setRatingsCount] = useState(0);
  const [subscribersCount, setSubscribersCount] = useState(1240);
  const [subscribedByMe, setSubscribedByMe] = useState(false);

  const [commentText, setCommentText] = useState('');
  const [selectedStarRating, setSelectedStarRating] = useState<number>(5);
  const [commentAuthor, setCommentAuthor] = useState(user?.name || viewerName || '');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);

  useEffect(() => {
    const preferred = user?.name || viewerName;
    if (preferred && !commentAuthor) {
      setCommentAuthor(preferred);
    }
  }, [user?.name, viewerName, commentAuthor]);

  const loadEngagement = useCallback(async () => {
    try {
      const [engResp, cmtResp] = await Promise.all([
        fetch(
          `/api/engagement/${targetType}/${encodeURIComponent(targetId)}?viewerId=${encodeURIComponent(viewerId)}`
        ),
        fetch(
          `/api/comments?targetType=${targetType}&targetId=${encodeURIComponent(targetId)}`
        ),
      ]);
      if (engResp.ok) {
        const data = await engResp.json();
        setLikesCount(Number(data.likesCount || 0));
        setLikedByMe(Boolean(data.likedByMe));
        setComments(Array.isArray(data.comments) ? data.comments : []);
        setSubscribersCount(Number(data.subscribersCount || 1240));
        setSubscribedByMe(Boolean(data.subscribedByMe));
      }
      if (cmtResp.ok) {
        const cData = await cmtResp.json();
        if (typeof cData.averageRating === 'number') {
          setAverageRating(cData.averageRating);
        } else {
          setAverageRating(null);
        }
        setRatingsCount(Number(cData.ratingsCount || 0));
      }
    } catch {
      // ignore transient network error
    }
  }, [targetType, targetId, viewerId]);

  useEffect(() => {
    void loadEngagement();
  }, [loadEngagement]);

  const handleToggleLike = async () => {
    try {
      const resp = await fetch('/api/likes/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetType, targetId, viewerId }),
      });
      if (!resp.ok) return;
      const data = await resp.json();
      setLikesCount(Number(data.likesCount || 0));
      setLikedByMe(Boolean(data.likedByMe));
      void syncLikeToFirestore({
        targetType,
        targetId,
        liked: Boolean(data.likedByMe),
      }).catch(() => {});
    } catch {
      onShowToast?.('Could not update like right now.');
    }
  };

  const handleToggleSubscribe = async () => {
    try {
      const resp = await fetch('/api/subscriptions/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ viewerId }),
      });
      if (!resp.ok) return;
      const data = await resp.json();
      setSubscribersCount(Number(data.subscribersCount || 1240));
      setSubscribedByMe(Boolean(data.subscribedByMe));
      onShowToast?.(
        data.subscribedByMe
          ? 'Subscribed to @StreamWilly!'
          : 'Unsubscribed from @StreamWilly'
      );
      void syncSubscriptionToFirestore(Boolean(data.subscribedByMe)).catch(() => {});
    } catch {
      onShowToast?.('Could not update subscription.');
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    setCommentError(null);
    const trimmed = commentText.trim();
    if (!trimmed) return;

    setSubmittingComment(true);
    try {
      const authorName =
        user?.name || commentAuthor.trim() || viewerName || 'StreamWilly Viewer';
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const resp = await fetch('/api/comments', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          targetType,
          targetId,
          viewerId: user?.id || viewerId,
          authorName,
          text: trimmed,
          rating: user ? selectedStarRating : undefined,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setCommentError(data.error || 'Could not post comment.');
        return;
      }
      const nextComments: TitleComment[] = Array.isArray(data.comments) ? data.comments : [];
      setComments(nextComments);
      if (typeof data.averageRating === 'number') {
        setAverageRating(data.averageRating);
      }
      if (typeof data.ratingsCount === 'number') {
        setRatingsCount(data.ratingsCount);
      }
      setCommentText('');
      onShowToast?.('Review posted!');

      if (data.comment?.id) {
        void syncCommentToFirestore({
          commentId: data.comment.id,
          targetType,
          targetId,
          authorName,
          text: trimmed,
        }).catch(() => {});
      }
    } catch {
      setCommentError('Network error posting comment.');
    } finally {
      setSubmittingComment(false);
    }
  };

  const topCast = cast ? cast.slice(0, 5) : [];

  return (
    <div className="space-y-5">
      {/* Channel Strip (@StreamWilly + Views + Likes + Comments) & Left White Subscribe Pill */}
      <section
        data-testid="player-channel-meta"
        className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3"
      >
        <div className="flex items-start justify-between gap-3 flex-wrap">
          {/* Left: @StreamWilly + Subscribe pill directly under it */}
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-full bg-[#E50914] flex items-center justify-center font-display font-extrabold text-sm text-white shrink-0">
                S
              </span>
              <div>
                <p className="font-display text-sm font-bold text-white leading-tight">
                  @StreamWilly
                </p>
                <p className="text-[11px] text-neutral-400 tabular-nums">
                  {formatCompactCount(subscribersCount)} subscribers
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleSubscribe}
                data-testid="subscribe-pill-btn"
                aria-pressed={subscribedByMe}
                className={`min-h-[34px] px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  subscribedByMe
                    ? 'bg-neutral-800 text-white border border-white/25 hover:bg-neutral-700'
                    : 'bg-white text-black hover:bg-neutral-200'
                }`}
              >
                {subscribedByMe ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Subscribed</span>
                  </>
                ) : (
                  <span>Subscribe</span>
                )}
              </button>
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                FREE
              </span>
            </div>
          </div>

          {/* Right: Views, Likes, Comments real counts */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="min-h-[38px] px-3 rounded-full bg-[#1E1E22] border border-white/10 text-xs text-neutral-200 inline-flex items-center gap-1.5 tabular-nums">
              <Eye className="w-3.5 h-3.5 text-neutral-400" />
              <span data-testid="views-count">{formatCompactCount(views)}</span>
              <span className="text-neutral-400">Views</span>
            </div>

            <button
              type="button"
              onClick={handleToggleLike}
              data-testid="like-toggle-btn"
              aria-pressed={likedByMe}
              className={`min-h-[38px] px-3.5 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 tabular-nums transition-colors ${
                likedByMe
                  ? 'bg-[#E50914] border-[#E50914] text-white'
                  : 'bg-[#1E1E22] hover:bg-[#2A2A2F] border-white/10 text-white'
              }`}
            >
              <ThumbsUp className={`w-3.5 h-3.5 ${likedByMe ? 'fill-current' : ''}`} />
              <span data-testid="likes-count">{likesCount}</span>
              <span>Likes</span>
            </button>

            <a
              href={`#comments-${targetId}`}
              className="min-h-[38px] px-3 rounded-full bg-[#1E1E22] hover:bg-[#2A2A2F] border border-white/10 text-xs font-semibold text-white inline-flex items-center gap-1.5 tabular-nums"
            >
              <MessageSquare className="w-3.5 h-3.5 text-neutral-300" />
              <span data-testid="comments-count">{comments.length}</span>
              <span>Comments</span>
            </a>
          </div>
        </div>
      </section>

      {/* Auto TMDB Top 5 Cast Section */}
      <section className="space-y-3" data-testid="cast-section">
        <h2 className="font-display text-lg font-bold text-white">Cast</h2>
        {topCast.length === 0 ? (
          <p className="text-xs sm:text-sm text-neutral-400 bg-[#141414] border border-white/10 rounded-xl px-4 py-3">
            Cast: Not Available
          </p>
        ) : (
          <div className="flex items-start gap-4 overflow-x-auto no-scrollbar pb-1">
            {topCast.map((actor) => (
              <div
                key={actor.name}
                className="flex flex-col items-center text-center w-20 shrink-0 space-y-1.5"
              >
                {actor.profileUrl ? (
                  <img
                    src={actor.profileUrl}
                    alt={actor.name}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-full object-cover border border-white/20 bg-neutral-800"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-full bg-gradient-to-br from-neutral-700 to-neutral-900 border border-white/15 flex items-center justify-center font-display font-bold text-sm text-white">
                    {actor.initials}
                  </div>
                )}
                <p className="text-xs font-medium text-neutral-200 leading-tight line-clamp-2">
                  {actor.name}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Persistent Public Comments & Star Ratings */}
      <section
        id={`comments-${targetId}`}
        data-testid="comments-section"
        className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-4"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="font-display text-base font-bold text-white">
            Reviews &amp; Comments ({comments.length})
          </h2>
          {averageRating !== null && ratingsCount > 0 && (
            <div
              data-testid="average-user-rating"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-xs font-bold text-amber-300 tabular-nums"
            >
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
              <span>{averageRating.toFixed(1)}</span>
              <span className="text-neutral-400 font-normal">
                ({ratingsCount} {ratingsCount === 1 ? 'rating' : 'ratings'})
              </span>
            </div>
          )}
        </div>

        {!user && onRequireLogin ? (
          <div
            data-testid="guest-comment-gate"
            className="rounded-xl bg-[#0A0A0A] border border-white/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5">
              <Lock className="w-4 h-4 text-[#E50914] shrink-0" />
              <p className="text-xs sm:text-sm text-neutral-300">
                Sign in with your free account to rate 1–5 stars and post a comment.
              </p>
            </div>
            <button
              type="button"
              onClick={onRequireLogin}
              data-testid="login-to-comment-btn"
              className="min-h-[42px] px-4 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-xs font-bold whitespace-nowrap shrink-0"
            >
              Login to comment
            </button>
          </div>
        ) : (
          <form onSubmit={handlePostComment} className="space-y-3">
            {/* 1-5 Star Selector */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-semibold text-neutral-300">
                Your Rating:
              </span>
              <div className="flex items-center gap-1" role="group" aria-label="Rate 1 to 5 stars">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setSelectedStarRating(star)}
                    aria-label={`Rate ${star} star${star > 1 ? 's' : ''}`}
                    data-testid={`rate-star-${star}`}
                    className="p-1.5 rounded-lg hover:bg-white/10 transition-colors"
                  >
                    <Star
                      className={`w-5 h-5 ${
                        star <= selectedStarRating
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-neutral-600'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            {!user && !viewerName && (
              <input
                type="text"
                value={commentAuthor}
                onChange={(e) => setCommentAuthor(e.target.value)}
                placeholder="Your name (optional)"
                maxLength={40}
                className="w-full min-h-[38px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-xs text-white placeholder:text-neutral-500"
              />
            )}

            <div className="flex items-center gap-2">
              <input
                type="text"
                required
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write a review or comment..."
                maxLength={500}
                aria-label="Add a comment"
                className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 focus:border-[#E50914] focus:outline-none text-xs sm:text-sm text-white placeholder:text-neutral-500"
              />
              <button
                type="submit"
                disabled={submittingComment || !commentText.trim()}
                aria-label="Post comment"
                className="min-h-[44px] px-4 rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Post</span>
              </button>
            </div>
            {commentError && (
              <p className="text-xs text-red-400" role="alert">
                {commentError}
              </p>
            )}
          </form>
        )}

        <div className="space-y-3 pt-1">
          {comments.length === 0 ? (
            <p className="text-xs text-neutral-400">
              No comments yet. Be the first to share a review!
            </p>
          ) : (
            comments.map((cmt) => (
              <div
                key={cmt.id}
                className="rounded-xl bg-[#0A0A0A] border border-white/10 px-3.5 py-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-bold text-white truncate">
                      {cmt.authorName}
                    </span>
                    {typeof cmt.rating === 'number' && cmt.rating >= 1 && (
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-amber-400 tabular-nums shrink-0">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                        {cmt.rating}/5
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-neutral-500 shrink-0">
                    {new Date(cmt.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-neutral-200 leading-relaxed">
                  {cmt.text}
                </p>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
