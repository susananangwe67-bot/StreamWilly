import React, { useCallback, useEffect, useState } from 'react';
import { Check, Eye, Heart, MessageSquare, Plus, Send, Star, X } from 'lucide-react';
import { syncCommentToFirestore, syncLikeToFirestore } from '../firebase';
import type { CastMember, TitleComment, UserAccountPublic } from '../types/streamwilly';
import {
  addLocalComment,
  formatCompactViews,
  getLocalComments,
  getLocalLikesCount,
  getLocalUserRating,
  getLocalViews,
  isMovieLikedLocally,
  setLocalUserRating,
  toggleLocalLike,
} from '../utils/localEngagement';

interface PlayerEngagementBarProps {
  targetType: 'movie' | 'series';
  targetId: string;
  views: number;
  cast: CastMember[];
  castLoading?: boolean;
  viewerId: string;
  viewerName: string;
  user?: UserAccountPublic | null;
  authToken?: string | null;
  isInMyList?: boolean;
  onToggleMyList?: () => void;
  onRequireLogin?: () => void;
  onShowToast?: (msg: string) => void;
}

export const PlayerEngagementBar: React.FC<PlayerEngagementBarProps> = ({
  targetType,
  targetId,
  views,
  cast,
  castLoading = false,
  viewerId,
  viewerName,
  user = null,
  authToken = null,
  isInMyList = false,
  onToggleMyList,
  onShowToast,
}) => {
  const [likesCount, setLikesCount] = useState<number>(() => getLocalLikesCount(targetId));
  const [likedByMe, setLikedByMe] = useState<boolean>(() => isMovieLikedLocally(targetId));
  const [comments, setComments] = useState<TitleComment[]>(() =>
    getLocalComments(targetId).map((c) => ({
      id: c.id,
      targetId,
      targetType,
      userId: 'local',
      authorName: c.name,
      text: c.text,
      rating: c.rating,
      createdAt: c.date,
    }))
  );
  const [displayViews, setDisplayViews] = useState<number>(() =>
    Math.max(Number(views) || 0, getLocalViews(targetId))
  );
  const [selectedStarRating, setSelectedStarRating] = useState<number>(() =>
    getLocalUserRating(targetId)
  );
  const [commentText, setCommentText] = useState('');
  const [commentAuthor, setCommentAuthor] = useState(user?.name || viewerName || '');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [selectedActor, setSelectedActor] = useState<CastMember | null>(null);

  // Sync local state whenever targetId changes
  useEffect(() => {
    setLikesCount(getLocalLikesCount(targetId));
    setLikedByMe(isMovieLikedLocally(targetId));
    setSelectedStarRating(getLocalUserRating(targetId));
    setDisplayViews(Math.max(Number(views) || 0, getLocalViews(targetId)));
    const localCmts = getLocalComments(targetId).map((c) => ({
      id: c.id,
      targetId,
      targetType,
      userId: 'local',
      authorName: c.name,
      text: c.text,
      rating: c.rating,
      createdAt: c.date,
    }));
    setComments(localCmts);
  }, [targetId, targetType, views]);

  // Listen for live view updates from MoviePlayerView after >10s watch
  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ movieId?: string; views?: number }>).detail;
      if (detail?.movieId === targetId && typeof detail.views === 'number') {
        setDisplayViews(Math.max(Number(views) || 0, detail.views));
      }
    };
    window.addEventListener('streamwilly:views-updated', handler);
    return () => window.removeEventListener('streamwilly:views-updated', handler);
  }, [targetId, views]);

  useEffect(() => {
    const preferred = user?.name || viewerName;
    if (preferred && !commentAuthor) {
      setCommentAuthor(preferred);
    }
  }, [user?.name, viewerName, commentAuthor]);

  // Merge remote engagement counts gently without overwriting localStorage state
  const loadEngagement = useCallback(async () => {
    try {
      const engResp = await fetch(
        `/api/engagement/${targetType}/${encodeURIComponent(targetId)}?viewerId=${encodeURIComponent(viewerId)}`
      );
      if (!engResp.ok) return;
      const data = await engResp.json();
      const localLiked = isMovieLikedLocally(targetId);
      const localCount = getLocalLikesCount(targetId);
      const serverCount = Number(data.likesCount || 0);
      setLikedByMe(localLiked || Boolean(data.likedByMe));
      setLikesCount(Math.max(localCount, serverCount));

      const localCmts: TitleComment[] = getLocalComments(targetId).map((c) => ({
        id: c.id,
        targetId,
        targetType,
        userId: 'local',
        authorName: c.name,
        text: c.text,
        rating: c.rating,
        createdAt: c.date,
      }));
      const serverCmts: TitleComment[] = Array.isArray(data.comments) ? data.comments : [];
      const seen = new Set(localCmts.map((c) => `${c.authorName}:${c.text}`));
      const merged = [
        ...localCmts,
        ...serverCmts.filter((sc) => !seen.has(`${sc.authorName}:${sc.text}`)),
      ];
      setComments(merged);
    } catch {
      // localStorage already loaded — offline safe
    }
  }, [targetType, targetId, viewerId]);

  useEffect(() => {
    void loadEngagement();
  }, [loadEngagement]);

  const handleToggleLike = async () => {
    // 1. Update localStorage immediately (no login required)
    const next = toggleLocalLike(targetId, likesCount);
    setLikedByMe(next.liked);
    setLikesCount(next.count);

    // 2. Best-effort sync to server & Firestore
    try {
      await fetch('/api/likes/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetType, targetId, viewerId }),
      });
      void syncLikeToFirestore({
        targetType,
        targetId,
        liked: next.liked,
      }).catch(() => {});
    } catch {
      // keep local state
    }
  };

  const handleRateStar = (star: number) => {
    const saved = setLocalUserRating(targetId, star);
    setSelectedStarRating(saved);
    onShowToast?.(`Rated ${saved}/5 stars`);
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed) return;

    setSubmittingComment(true);
    const authorName =
      user?.name || commentAuthor.trim() || viewerName || 'Viewer';
    const ratingVal = selectedStarRating >= 1 ? selectedStarRating : undefined;

    // 1. Save immediately to localStorage & prepend to top of Reviews list (no refresh, no login required)
    const updatedLocal = addLocalComment(targetId, {
      name: authorName,
      text: trimmed,
      rating: ratingVal,
    });
    const newTop: TitleComment = {
      id: updatedLocal[0].id,
      targetId,
      targetType,
      userId: user?.id || viewerId || 'local',
      authorName,
      text: trimmed,
      rating: ratingVal,
      createdAt: updatedLocal[0].date,
    };
    setComments((prev) => [newTop, ...prev]);
    setCommentText('');
    onShowToast?.('Comment posted!');

    // 2. Best-effort sync to server & Firestore
    try {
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
          rating: ratingVal,
        }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data.comment?.id) {
          void syncCommentToFirestore({
            commentId: data.comment.id,
            targetType,
            targetId,
            authorName,
            text: trimmed,
          }).catch(() => {});
        }
      }
    } catch {
      // already persisted locally
    } finally {
      setSubmittingComment(false);
    }
  };

  const ratedComments = comments.filter(
    (c) => typeof c.rating === 'number' && c.rating >= 1 && c.rating <= 5
  );
  const averageRating =
    ratedComments.length > 0
      ? Number(
          (
            ratedComments.reduce((sum, c) => sum + (c.rating || 0), 0) /
            ratedComments.length
          ).toFixed(1)
        )
      : null;

  const topCast = Array.isArray(cast) ? cast.slice(0, 10) : [];

  return (
    <div className="space-y-5">
      {/* Netflix-style Engagement Row: Like | Comments | Views | My List */}
      <section data-testid="player-channel-meta" className="grid grid-cols-4 gap-2">
        <button
          type="button"
          onClick={handleToggleLike}
          data-testid="like-toggle-btn"
          aria-pressed={likedByMe}
          className={`min-h-[58px] px-2 py-2.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition-colors ${
            likedByMe
              ? 'bg-[#E50914]/20 border-[#E50914] text-[#E50914]'
              : 'bg-[#141414] hover:bg-[#1F1F23] border-white/10 text-neutral-200'
          }`}
        >
          <Heart className={`w-5 h-5 ${likedByMe ? 'fill-[#E50914] text-[#E50914]' : ''}`} />
          <span className="text-[11px] font-semibold tabular-nums leading-none">
            <span data-testid="likes-count">{likesCount}</span> Like{likesCount === 1 ? '' : 's'}
          </span>
        </button>

        <a
          href={`#comments-${targetId}`}
          className="min-h-[58px] px-2 py-2.5 rounded-xl bg-[#141414] hover:bg-[#1F1F23] border border-white/10 text-neutral-200 flex flex-col items-center justify-center gap-1 transition-colors"
        >
          <MessageSquare className="w-5 h-5" />
          <span className="text-[11px] font-semibold tabular-nums leading-none">
            <span data-testid="comments-count">{comments.length}</span> Comments
          </span>
        </a>

        <div className="min-h-[58px] px-2 py-2.5 rounded-xl bg-[#141414] border border-white/10 text-neutral-200 flex flex-col items-center justify-center gap-1">
          <Eye className="w-5 h-5 text-neutral-400" />
          <span className="text-[11px] font-semibold tabular-nums leading-none">
            <span data-testid="views-count">{formatCompactViews(displayViews)}</span> Views
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleMyList}
          disabled={!onToggleMyList}
          data-testid="engagement-mylist-btn"
          aria-pressed={isInMyList}
          className={`min-h-[58px] px-2 py-2.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition-colors ${
            isInMyList
              ? 'bg-[#E50914] text-white border-[#E50914]'
              : 'bg-[#141414] hover:bg-[#1F1F23] border-white/10 text-neutral-200'
          } disabled:opacity-60`}
        >
          {isInMyList ? <Check className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
          <span className="text-[11px] font-semibold leading-none">
            {isInMyList ? 'In My List' : 'My List'}
          </span>
        </button>
      </section>

      {/* Cast Section (reads saved movie data, shows "Cast not available" if empty) */}
      <section className="space-y-3" data-testid="cast-section">
        <h2 className="font-display text-[16px] font-bold text-white">Cast</h2>
        {topCast.length === 0 ? (
          <p className="text-[13px] text-neutral-400 bg-[#141414] border border-white/10 rounded-xl px-4 py-3">
            {castLoading ? 'Loading cast...' : 'Cast not available'}
          </p>
        ) : (
          <div className="flex items-start gap-3.5 overflow-x-auto no-scrollbar pb-2">
            {topCast.map((actor) => {
              const characterName =
                actor.character || (actor.role && actor.role !== 'Cast' ? actor.role : '');
              return (
                <button
                  key={`${actor.tmdbPersonId || actor.name}-${characterName}`}
                  type="button"
                  onClick={() => setSelectedActor(actor)}
                  className="flex flex-col items-center text-center w-[84px] shrink-0 space-y-1.5 group"
                >
                  {actor.profileUrl ? (
                    <img
                      src={actor.profileUrl}
                      alt={actor.name}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-full object-cover border border-white/20 group-hover:border-[#E50914] bg-neutral-800 transition-colors"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-full bg-gradient-to-br from-neutral-700 to-neutral-900 border border-white/15 group-hover:border-[#E50914] flex items-center justify-center font-display font-bold text-sm text-white transition-colors">
                      {actor.initials}
                    </div>
                  )}
                  <div className="w-full space-y-0.5">
                    <p className="text-xs font-bold text-white leading-tight line-clamp-2">
                      {actor.name}
                    </p>
                    {characterName && (
                      <p className="text-[11px] text-neutral-400 leading-tight line-clamp-2">
                        {characterName}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Actor Popup Modal */}
      {selectedActor && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedActor(null)}
          className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-[#141414] border border-white/15 p-6 text-center space-y-3 relative"
          >
            <button
              type="button"
              onClick={() => setSelectedActor(null)}
              aria-label="Close actor details"
              className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
            >
              <X className="w-4 h-4" />
            </button>
            {selectedActor.profileUrl ? (
              <img
                src={selectedActor.profileUrl}
                alt={selectedActor.name}
                referrerPolicy="no-referrer"
                className="w-28 h-28 rounded-full object-cover mx-auto border-2 border-[#E50914]/60 bg-neutral-800"
              />
            ) : (
              <div className="w-28 h-28 rounded-full mx-auto bg-gradient-to-br from-neutral-700 to-neutral-900 border-2 border-[#E50914]/60 flex items-center justify-center font-display font-bold text-2xl text-white">
                {selectedActor.initials}
              </div>
            )}
            <div className="space-y-1">
              <h3 className="font-display text-lg font-bold text-white">
                {selectedActor.name}
              </h3>
              {(selectedActor.character || selectedActor.role) && (
                <p className="text-sm text-neutral-400">
                  as {selectedActor.character || selectedActor.role}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reviews & Comments (localStorage — ALWAYS enabled, no login needed!) */}
      <section
        id={`comments-${targetId}`}
        data-testid="comments-section"
        className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-4"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="font-display text-[16px] font-bold text-white">
            Reviews &amp; Comments ({comments.length})
          </h2>
          {averageRating !== null && ratedComments.length > 0 && (
            <div
              data-testid="average-user-rating"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-xs font-bold text-amber-300 tabular-nums"
            >
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
              <span>{averageRating.toFixed(1)}</span>
              <span className="text-neutral-400 font-normal">
                ({ratedComments.length})
              </span>
            </div>
          )}
        </div>

        <form onSubmit={handlePostComment} className="space-y-3">
          {/* 1-5 Star Rating (persists in localStorage) */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-semibold text-neutral-300">
              Your Rating:
            </span>
            <div className="flex items-center gap-1" role="group" aria-label="Rate 1 to 5 stars">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => handleRateStar(star)}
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

          {!user && (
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
              data-testid="comment-input"
              className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 focus:border-[#E50914] focus:outline-none text-xs sm:text-sm text-white placeholder:text-neutral-500"
            />
            <button
              type="submit"
              disabled={submittingComment || !commentText.trim()}
              aria-label="Post comment"
              data-testid="comment-submit-btn"
              className="min-h-[44px] px-4 rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Post</span>
            </button>
          </div>
        </form>

        <div className="space-y-3 pt-1">
          {comments.length === 0 ? (
            <p className="text-xs text-neutral-400">
              No comments yet. Be the first to share a comment!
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
