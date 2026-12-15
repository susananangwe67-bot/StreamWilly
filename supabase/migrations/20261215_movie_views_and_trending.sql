-- StreamWilly Migration: Movie Views Tracking & Trending Top 12
-- Safe to run multiple times (idempotent).

ALTER TABLE public.movies ADD COLUMN IF NOT EXISTS views INTEGER DEFAULT 0;
ALTER TABLE public.movies ADD COLUMN IF NOT EXISTS view_count INTEGER DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.movie_views (
  id SERIAL PRIMARY KEY,
  movie_id UUID REFERENCES public.movies(id) ON DELETE CASCADE,
  user_id TEXT,
  viewed_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_movie_views_movie_id ON public.movie_views (movie_id);
CREATE INDEX IF NOT EXISTS idx_movie_views_viewed_at ON public.movie_views (viewed_at);
CREATE INDEX IF NOT EXISTS idx_movies_views_desc ON public.movies (views DESC, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.movie_views TO anon, authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.movie_views_id_seq TO anon, authenticated;
