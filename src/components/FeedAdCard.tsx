import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, MessageCircle, Phone } from 'lucide-react';
import type { LocalAd } from '../types/streamwilly';
import { buildAdClickHref } from '../utils/adsEngine';
import {
  optimizeCloudinaryImageUrl,
  optimizeCloudinaryVideoUrl,
} from '../utils/cloudinary';

interface FeedAdCardProps {
  ad: LocalAd;
  allowVideo?: boolean;
}

export const FeedAdCard: React.FC<FeedAdCardProps> = ({
  ad,
  allowVideo = true,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setInView(entry.isIntersecting);
        }
      },
      { rootMargin: '180px 0px', threshold: 0.15 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (inView && allowVideo) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  }, [inView, allowVideo]);

  const rawVideoUrl = String(ad.videoUrl || '').trim();
  const rawImageUrl = String(ad.imageUrl || '').trim();
  const hasVideo = allowVideo && Boolean(rawVideoUrl);
  const videoSrc = hasVideo ? optimizeCloudinaryVideoUrl(rawVideoUrl, 720) : '';
  const imageSrc = rawImageUrl ? optimizeCloudinaryImageUrl(rawImageUrl, 800) : '';
  const visitHref = buildAdClickHref(ad);
  const phoneDigits = String(ad.businessPhone || '').replace(/[^\d+]/g, '');
  const callHref = phoneDigits ? `tel:${phoneDigits}` : '';

  return (
    <section
      ref={containerRef}
      data-testid={`feed-ad-card-${ad.id}`}
      className="rounded-2xl bg-[#141416] border border-white/12 overflow-hidden shadow-lg"
    >
      <div className="relative aspect-[16/9] sm:aspect-[21/9] w-full bg-black overflow-hidden">
        {inView && hasVideo ? (
          <video
            ref={videoRef}
            src={videoSrc}
            poster={imageSrc || undefined}
            muted
            loop
            playsInline
            preload="metadata"
            className="w-full h-full object-cover"
          />
        ) : inView && imageSrc ? (
          <img
            src={imageSrc}
            alt={ad.businessName}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#1C0B0E] via-[#141416] to-black" />
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
        <span className="absolute top-3 left-3 px-2.5 py-1 rounded bg-[#E50914] text-white text-[11px] font-extrabold uppercase tracking-wider shadow">
          Sponsored
        </span>
      </div>

      <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <h3 className="font-display text-[18px] sm:text-xl font-extrabold text-white truncate">
            {ad.businessName}
          </h3>
          <p className="text-[15px] text-neutral-300 line-clamp-2 leading-snug">
            {ad.tagline || 'Special local partner offer — connect with us today.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href={visitHref}
            target={visitHref.startsWith('tel:') ? undefined : '_blank'}
            rel={visitHref.startsWith('tel:') ? undefined : 'noopener noreferrer'}
            className="py-3.5 px-5 min-h-[48px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-[16px] font-bold inline-flex items-center justify-center gap-2 transition-colors"
          >
            {ad.linkType === 'whatsapp' ? (
              <MessageCircle className="w-4 h-4" />
            ) : (
              <ExternalLink className="w-4 h-4" />
            )}
            <span>{ad.linkType === 'whatsapp' ? 'WhatsApp' : 'Visit Offer'}</span>
          </a>

          {callHref && ad.linkType !== 'phone' && (
            <a
              href={callHref}
              className="py-3.5 px-4 min-h-[48px] rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-[16px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Phone className="w-4 h-4" />
              <span>Call</span>
            </a>
          )}
        </div>
      </div>
    </section>
  );
};
