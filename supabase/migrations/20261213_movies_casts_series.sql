-- StreamWilly Master Migration: Casts, Year, Duration, and Full Series / TV Support
-- Safe to run multiple times (idempotent). Does NOT delete existing movies.

ALTER TABLE public.movies ADD COLUMN IF NOT EXISTS tmdb_id INTEGER;
ALTER TABLE public.movies ADD COLUMN IF NOT EXISTS year INTEGER;
ALTER TABLE public.movies ADD COLUMN IF NOT EXISTS duration TEXT;
ALTER TABLE public.movies ADD COLUMN IF NOT EXISTS runtime INTEGER;
ALTER TABLE public.movies ADD COLUMN IF NOT EXISTS casts JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.movies ADD COLUMN IF NOT EXISTS genres JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.movies ADD COLUMN IF NOT EXISTS backdrop_url TEXT;
ALTER TABLE public.movies ADD COLUMN IF NOT EXISTS trailer_url TEXT;
ALTER TABLE public.movies ADD COLUMN IF NOT EXISTS vote_count INTEGER;
ALTER TABLE public.movies ADD COLUMN IF NOT EXISTS type TEXT DEFAULT 'movie';
ALTER TABLE public.movies ADD COLUMN IF NOT EXISTS number_of_seasons INTEGER;
ALTER TABLE public.movies ADD COLUMN IF NOT EXISTS number_of_episodes INTEGER;
ALTER TABLE public.movies ADD COLUMN IF NOT EXISTS seasons JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.movies ADD COLUMN IF NOT EXISTS status TEXT;

CREATE INDEX IF NOT EXISTS idx_movies_tmdb_id ON public.movies (tmdb_id);
CREATE INDEX IF NOT EXISTS idx_movies_type ON public.movies (type);

-- Optional normalized casts table linked to movies
CREATE TABLE IF NOT EXISTS public.movie_casts (
  id SERIAL PRIMARY KEY,
  movie_id UUID REFERENCES public.movies(id) ON DELETE CASCADE,
  tmdb_id INTEGER,
  actor_name TEXT NOT NULL,
  character_name TEXT,
  profile_path TEXT,
  photo_url TEXT,
  cast_order INTEGER
);

CREATE INDEX IF NOT EXISTS idx_movie_casts_movie_id ON public.movie_casts (movie_id);
CREATE INDEX IF NOT EXISTS idx_movie_casts_tmdb_id ON public.movie_casts (tmdb_id);

-- Grant permissions for anon/authenticated if needed in Supabase
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.movies TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.movie_casts TO anon, authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.movie_casts_id_seq TO anon, authenticated;
