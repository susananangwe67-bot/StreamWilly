import test from 'node:test';
import assert from 'node:assert/strict';
import type { HeroBannerConfig, LocalAd, MovieItem, SeriesItem } from '../types/streamwilly';
import { resolveFrontPageHeroSlides } from './frontPageSelection';

function makeMovie(id: string, title: string, createdAt = '2026-12-01T00:00:00Z'): MovieItem {
  return {
    id,
    youtubeId: 'yt123456789',
    title,
    youtubeTitle: title,
    year: 2025,
    durationSeconds: 5400,
    durationLabel: '1h 30m',
    rating: 8.1,
    genres: ['Action'],
    category: 'Hollywood Action',
    description: 'Action film',
    posterUrl: '/p.jpg',
    backdropUrl: '/b.jpg',
    channelTitle: 'StreamWilly',
    approved: true,
    frontPage: true,
    trending: true,
    createdAt,
    views: 100,
    uploadedAt: createdAt,
    cast: [],
  };
}

function makeSeries(id: string, title: string): SeriesItem {
  return {
    id,
    title,
    year: 2024,
    rating: 8.5,
    maturityRating: '16+',
    genres: ['Thriller'],
    category: 'Hollywood Action',
    description: 'Series',
    posterUrl: '/sp.jpg',
    backdropUrl: '/sb.jpg',
    approved: true,
    frontPage: true,
    views: 200,
    cast: [],
    seasons: [{ seasonNumber: 1, episodes: [] }],
  };
}

function makeAd(id: string, businessName: string, active = true, endDate?: string): LocalAd {
  return {
    id,
    businessName,
    businessPhone: '+254700111222',
    linkType: 'whatsapp',
    tagline: 'Fresh Produce Daily',
    imageUrl: 'https://res.cloudinary.com/ghidrabp/image/upload/mama.webp',
    linkUrl: 'https://example.com',
    position: 'feed',
    active,
    endDate,
    createdAt: '2026-12-01T00:00:00Z',
  };
}

test('Hero Banner control pins Ad to Slide 1, removes disabled movies (e.g. Clayface), and respects exact order & maxSlides', () => {
  const clayface = makeMovie('mov-clayface', 'CLAYFACE');
  const shooter = makeMovie('mov-shooter', 'THE SHOOTER');
  const journey = makeMovie('mov-journey', 'JOURNEY');
  const mamaAd = makeAd('ad-mama', 'MAMA MBOGA ELDORET');

  const heroBanner: HeroBannerConfig = {
    items: [
      { id: 'mov-shooter', itemType: 'movie', badge: 'NEW', enabled: true },
      { id: 'mov-clayface', itemType: 'movie', badge: 'TRENDING', enabled: false },
      { id: 'ad-mama', itemType: 'ad', badge: 'SPONSORED', enabled: true },
      { id: 'mov-journey', itemType: 'movie', badge: 'TRENDING', enabled: true },
    ],
    pinnedId: 'ad-mama',
    maxSlides: 3,
    intervalSeconds: 5,
  };

  const slides = resolveFrontPageHeroSlides({
    allMovies: [clayface, shooter, journey],
    allSeries: [],
    filteredMovies: [clayface, shooter, journey],
    filteredSeries: [],
    localAds: [mamaAd],
    heroBanner,
    now: Date.parse('2026-12-10T00:00:00Z'),
  });

  assert.deepEqual(
    slides.map((s) => s.id),
    ['ad-mama', 'mov-shooter', 'mov-journey']
  );
  assert.equal(slides[0].itemType, 'ad');
  assert.equal(slides[0].badge, 'SPONSORED');
  assert.equal(slides[1].badge, 'NEW');
  assert.equal(slides.some((s) => s.id === 'mov-clayface'), false);
});

test('Expired or paused Ads auto-remove from Hero Banner and all-disabled Hero falls back to latest 3 movies', () => {
  const m1 = makeMovie('m1', 'Older', '2026-12-01T00:00:00Z');
  const m2 = makeMovie('m2', 'Newest 1', '2026-12-10T00:00:00Z');
  const m3 = makeMovie('m3', 'Newest 2', '2026-12-09T00:00:00Z');
  const m4 = makeMovie('m4', 'Newest 3', '2026-12-08T00:00:00Z');
  const expiredAd = makeAd('ad-exp', 'Expired Shop', true, '2026-12-05');

  const heroBanner: HeroBannerConfig = {
    items: [
      { id: 'ad-exp', itemType: 'ad', badge: 'SPONSORED', enabled: true },
      { id: 'm1', itemType: 'movie', badge: 'TRENDING', enabled: false },
    ],
    pinnedId: 'ad-exp',
    maxSlides: 5,
    intervalSeconds: 7,
  };

  const slides = resolveFrontPageHeroSlides({
    allMovies: [m1, m4, m2, m3],
    allSeries: [makeSeries('s1', 'Series')],
    filteredMovies: [m1, m4, m2, m3],
    filteredSeries: [],
    localAds: [expiredAd],
    heroBanner,
    now: Date.parse('2026-12-11T00:00:00Z'),
  });

  // Never empty: falls back to latest 3 movies when all enabled items are expired/disabled
  assert.deepEqual(
    slides.map((s) => s.id),
    ['m2', 'm3', 'm4']
  );
});
