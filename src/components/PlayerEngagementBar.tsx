import React, { useCallback, useEffect, useState } from 'react';
import { Check, Eye, MessageSquare, Send, ThumbsUp } from 'lucide-react';
import {
  syncCommentToFirestore,
  syncLikeToFirestore,
  syncSubscriptionToFirestore,
} from '../firebase';
import type { CastMember, TitleComment } from '../types/streamwilly';

interface PlayerEngagementBarProps {
  targetType: 'movie' | 'series';
  targetId: string;
  views: number;
  cast: CastMember[];
  viewerId: string;
  viewerName: string;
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
  onShowToast,
}) => {
  const [likesCount, setLikesCount] = useState(0);
  const [likedByMe, setLikedByMe] = useState(false);
  const [comments, setComments] = useState<TitleComment[]>([]);
  const [subscribersCount, setSubscribersCount] = useState(1240);
  const [subscribedByMe, setSubscribedByMe] = useState(false);

  const [commentText, setCommentText] = useState('');
  const [commentAuthor, setCommentAuthor] = useState(viewerName || '');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);

  useEffect(() => {
    if (viewerName && !commentAuthor) {
      setCommentAuthor(viewerName);
    }
  }, [viewerName, commentAuthor]);

  const loadEngagement = useCallback(async () => {
    try {
      const resp = await fetch(
        `/api/engagement/${targetType}/${encodeURIComponent(targetId)}?viewerId=${encodeURIComponent(viewerId)}`
      );
      if (!resp.ok) return;
      const data = await resp.json();
      setLikesCount(Number(data.likesCount || 0));
      setLikedByMe(Boolean(data.likedByMe));
      setComments(Array.isArray(data.comments) ? data.comments : []);
      setSubscribersCount(Number(data.subscribersCount || 1240));
      setSubscribedByMe(Boolean(data.subscribedByMe));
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
      const authorName = commentAuthor.trim() || viewerName || 'StreamWilly Viewer';
      const resp = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetType,
          targetId,
          viewerId,
          authorName,
          text: trimmed,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setCommentError(data.error || 'Could not post comment.');
        return;
      }
      setComments(Array.isArray(data.comments) ? data.comments : []);
      setCommentText('');
      onShowToast?.('Comment posted!');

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

            {/* Small white pill Subscribe button on the LEFT under @StreamWilly */}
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

      {/* Auto TMDB Top 5 Cast Section (under Subscribe) */}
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

      {/* Persistent Public Comments */}
      <section
        id={`comments-${targetId}`}
        data-testid="comments-section"
        className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-white">
            Comments ({comments.length})
          </h2>
        </div>

        <form onSubmit={handlePostComment} className="space-y-2.5">
          {!viewerName && (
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
              placeholder="Add a comment..."
              maxLength={500}
              aria-label="Add a comment"
              className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 focus:border-[#E50914] focus:outline-none text-xs sm:text-sm text-white placeholder:text-neutral-500"
            />
            <button
              type="submit"
              disabled={submittingComment || !commentText.trim()}
              aria-label="Post comment"
              className="min-h-[42px] px-4 rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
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

        <div className="space-y-3 pt-1">
          {comments.length === 0 ? (
            <p className="text-xs text-neutral-400">
              No comments yet. Be the first to comment!
            </p>
          ) : (
            comments.map((cmt) => (
              <div
                key={cmt.id}
                className="rounded-xl bg-[#0A0A0A] border border-white/10 px-3.5 py-2.5 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">
                    {cmt.authorName}
                  </span>
                  <span className="text-[10px] text-neutral-500">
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
