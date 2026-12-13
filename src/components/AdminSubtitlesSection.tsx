import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Subtitles, Trash2, Upload } from 'lucide-react';
import type { MovieItem, MovieSubtitleTrack } from '../types/streamwilly';
import { UPLOADABLE_SUBTITLE_LANGUAGES, parseSrtOrVtt } from '../utils/subtitles';
import {
  deleteSubtitleFromSupabase,
  fetchSubtitlesFromSupabase,
  upsertSubtitleToSupabase,
} from '../utils/supabaseClient';

interface AdminSubtitlesSectionProps {
  movies: MovieItem[];
  onSuccess?: (msg: string) => void;
  onError?: (msg: string) => void;
}

export const AdminSubtitlesSection: React.FC<AdminSubtitlesSectionProps> = ({
  movies,
  onSuccess,
  onError,
}) => {
  const [selectedMovieId, setSelectedMovieId] = useState<string>(movies[0]?.id || '');
  const [language, setLanguage] = useState<string>('English');
  const [fileName, setFileName] = useState<string>('');
  const [srtContent, setSrtContent] = useState<string>('');
  const [subtitles, setSubtitles] = useState<MovieSubtitleTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    if (!selectedMovieId && movies[0]?.id) {
      setSelectedMovieId(movies[0].id);
    }
  }, [movies, selectedMovieId]);

  const loadSubtitles = useCallback(async (movieId: string) => {
    if (!movieId) {
      setSubtitles([]);
      return;
    }
    setLoading(true);
    try {
      const resp = await fetch(`/api/subtitles/${encodeURIComponent(movieId)}`, {
        credentials: 'include',
      });
      if (resp.ok) {
        const data = await resp.json();
        const apiTracks: MovieSubtitleTrack[] = Array.isArray(data?.subtitles)
          ? data.subtitles
          : [];
        if (apiTracks.length > 0) {
          setSubtitles(apiTracks);
          return;
        }
      }
      const sb = await fetchSubtitlesFromSupabase(movieId);
      setSubtitles(sb.ok ? sb.subtitles : []);
    } catch {
      setSubtitles([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSubtitles(selectedMovieId);
  }, [selectedMovieId, loadSubtitles]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    try {
      const text = await file.text();
      setSrtContent(text);
    } catch {
      onError?.('Could not read subtitle file.');
    }
  };

  const previewCueCount = parseSrtOrVtt(srtContent).length;

  const handleSaveSubtitle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMovieId) {
      onError?.('Please select a movie first.');
      return;
    }
    if (!srtContent.trim()) {
      onError?.('Please upload a .srt/.vtt file or paste subtitle text.');
      return;
    }
    if (previewCueCount === 0) {
      onError?.('No valid subtitle timestamps found. Use SRT (00:00:01,000 --> 00:00:04,000) or VTT format.');
      return;
    }

    setSaving(true);
    try {
      const finalFileName = fileName.trim() || `${language.toLowerCase()}.srt`;
      const resp = await fetch('/api/admin/subtitles', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          movieId: selectedMovieId,
          language,
          fileName: finalFileName,
          srtContent,
        }),
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.subtitle) {
        onError?.(data?.error || 'Could not save subtitle track.');
        return;
      }

      const savedTrack: MovieSubtitleTrack = data.subtitle;
      // Best-effort sync to Supabase movie_subtitles table
      void upsertSubtitleToSupabase(savedTrack).catch(() => {});

      setSrtContent('');
      setFileName('');
      setShowForm(false);
      await loadSubtitles(selectedMovieId);
      onSuccess?.(
        `Saved ${language} subtitle (${previewCueCount} cues) for "${movies.find((m) => m.id === selectedMovieId)?.title || 'movie'}".`
      );
    } catch {
      onError?.('Network error saving subtitle.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSubtitle = async (track: MovieSubtitleTrack) => {
    try {
      const resp = await fetch(`/api/admin/subtitles/${encodeURIComponent(track.id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!resp.ok) {
        onError?.('Could not delete subtitle track.');
        return;
      }
      void deleteSubtitleFromSupabase(track.id).catch(() => {});
      setSubtitles((prev) => prev.filter((s) => s.id !== track.id));
      onSuccess?.(`Deleted ${track.language} subtitle.`);
    } catch {
      onError?.('Network error deleting subtitle.');
    }
  };

  return (
    <section
      data-testid="admin-subtitles-section"
      className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-4"
    >
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="space-y-0.5">
          <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
            <Subtitles className="w-4 h-4 text-[#E50914]" />
            <span>Subtitles / Captions (StreamWilly Own)</span>
          </h3>
          <p className="text-xs text-neutral-400">
            Upload real .srt or .vtt dialogue files per movie. CC stays OFF until the viewer picks one.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          data-testid="add-subtitle-toggle-btn"
          className="min-h-[38px] px-3.5 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-xs font-bold inline-flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showForm ? 'Close Form' : '+ Add Subtitle File'}</span>
        </button>
      </div>

      {/* Movie Picker */}
      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-neutral-300 block">
          Select Movie
        </label>
        <select
          value={selectedMovieId}
          onChange={(e) => setSelectedMovieId(e.target.value)}
          data-testid="subtitle-movie-select"
          className="w-full min-h-[42px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
        >
          {movies.length === 0 ? (
            <option value="">No movies yet</option>
          ) : (
            movies.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title} ({m.year})
              </option>
            ))
          )}
        </select>
      </div>

      {/* Add Subtitle Form */}
      {showForm && (
        <form
          onSubmit={handleSaveSubtitle}
          className="rounded-xl bg-[#0A0A0A] border border-white/10 p-3.5 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-neutral-300 block">
                Language
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                data-testid="subtitle-lang-select"
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#141414] border border-white/15 text-sm text-white"
              >
                {UPLOADABLE_SUBTITLE_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-neutral-300 block">
                Upload .srt / .vtt File
              </label>
              <label className="min-h-[42px] px-3 rounded-xl bg-[#141414] hover:bg-[#1F1F23] border border-white/15 text-xs font-semibold text-white flex items-center gap-2 cursor-pointer truncate">
                <Upload className="w-4 h-4 text-[#E50914] shrink-0" />
                <span className="truncate">{fileName || 'Choose .srt or .vtt file'}</span>
                <input
                  type="file"
                  accept=".srt,.vtt,text/plain,text/vtt"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-neutral-300">
                Or Paste SRT / VTT Content
              </label>
              <span
                className={`text-[11px] font-semibold tabular-nums ${
                  previewCueCount > 0 ? 'text-emerald-400' : 'text-neutral-500'
                }`}
              >
                {previewCueCount} valid cues detected
              </span>
            </div>
            <textarea
              value={srtContent}
              onChange={(e) => setSrtContent(e.target.value)}
              rows={5}
              placeholder={`1\n00:00:01,000 --> 00:00:04,000\nWelcome back, we have to leave now.`}
              className="w-full p-3 rounded-xl bg-[#141414] border border-white/15 focus:border-[#E50914] focus:outline-none text-xs font-mono text-white placeholder:text-neutral-600"
            />
          </div>

          <button
            type="submit"
            disabled={saving || previewCueCount === 0 || !selectedMovieId}
            data-testid="save-subtitle-btn"
            className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-neutral-700 disabled:text-neutral-400 text-white text-sm font-bold transition-colors"
          >
            {saving ? 'Saving Subtitle...' : `Save ${language} Subtitle`}
          </button>
        </form>
      )}

      {/* Existing Subtitles List */}
      <div className="space-y-2">
        <p className="text-xs font-semibold text-neutral-400 uppercase tracking-wider">
          Uploaded Subtitles ({subtitles.length})
        </p>
        {loading ? (
          <p className="text-xs text-neutral-500">Loading subtitles...</p>
        ) : subtitles.length === 0 ? (
          <p className="text-xs text-neutral-500 bg-[#0A0A0A] border border-white/10 rounded-xl px-3 py-2.5">
            No subtitles uploaded for this movie yet.
          </p>
        ) : (
          <div className="space-y-2">
            {subtitles.map((track) => {
              const count = parseSrtOrVtt(track.srtContent).length;
              return (
                <div
                  key={track.id}
                  data-testid={`subtitle-row-${track.id}`}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[#0A0A0A] border border-white/10 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white truncate">
                      {track.language}
                    </p>
                    <p className="text-xs text-neutral-400 truncate">
                      {track.fileName} · {count} cues
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteSubtitle(track)}
                    aria-label={`Delete ${track.language} subtitle`}
                    className="min-h-[36px] min-w-[36px] rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-400 flex items-center justify-center shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
