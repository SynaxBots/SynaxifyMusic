import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Clock, Disc3, Search, Volume2, X } from 'lucide-react';
import type { AlbumPalette, Track } from '../types/lyrics';
import { FEATURED_QUERY_CHIPS } from '../data/featuredTracks';
import {
  detectTrackScriptLabel,
  formatTimeMs,
  sanitizeHttpsUrl,
} from '../utils/lyricsParser';

interface SearchOverlayProps {
  open: boolean;
  onClose: () => void;
  query: string;
  onQueryChange: (q: string) => void;
  results: Track[];
  loading: boolean;
  error: string | null;
  source: 'synax' | 'lrclib' | 'featured';
  recentQueries: string[];
  palette: AlbumPalette;
  onExecuteSearch: (q: string) => void;
  onSelectTrack: (track: Track, allResults: Track[]) => void;
}

export function SearchOverlay({
  open,
  onClose,
  query,
  onQueryChange,
  results,
  loading,
  error,
  source,
  recentQueries,
  onExecuteSearch,
  onSelectTrack,
}: SearchOverlayProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [failedThumb, setFailedThumb] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      onExecuteSearch(query.trim());
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search songs and lyrics"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center pt-[8vh] sm:pt-[10vh] px-4 bg-[#142621]/24 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-3xl droplet-card-hero overflow-hidden flex flex-col max-h-[80vh]"
      >
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-3 px-5 py-4 border-b border-[#142621]/[0.07]"
        >
          <Search className="w-5 h-5 text-[#356e5d] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search any song, artist, or album..."
            className="flex-1 bg-transparent text-base sm:text-lg text-[#142621] placeholder:text-[#738d84] focus:outline-none"
            autoComplete="off"
            spellCheck={false}
          />
          {query && (
            <button
              type="button"
              onClick={() => onQueryChange('')}
              className="p-1.5 rounded-lg text-[#557067] hover:text-[#142621] hover:bg-[#e8f2ee] transition-colors cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="submit"
            className="droplet-btn-primary px-4 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Search
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#557067] hover:text-[#142621] hover:bg-[#e8f2ee] transition-colors cursor-pointer"
            aria-label="Close search"
          >
            <X className="w-4 h-4" />
          </button>
        </form>

        <div className="overflow-y-auto no-scrollbar p-5 space-y-6">
          {!loading && results.length === 0 && !error && (
            <div className="space-y-5">
              <div>
                <p className="text-xs font-semibold text-[#546f66] mb-3">
                  Popular on Synax Music
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {FEATURED_QUERY_CHIPS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        onQueryChange(item.label);
                        onExecuteSearch(item.label);
                      }}
                      className="droplet-pill flex items-center justify-between px-4 py-3 rounded-2xl text-left cursor-pointer group"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#142621] truncate">
                          {item.label}
                        </div>
                        <div className="text-xs text-[#5b756c] truncate">
                          {item.subtitle}
                        </div>
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-[#356e5d]/75 group-hover:text-[#275648] shrink-0 transition-colors" />
                    </button>
                  ))}
                </div>
              </div>

              {recentQueries.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-[#546f66] mb-2.5">
                    Recent searches
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {recentQueries.slice(0, 6).map((recent) => (
                      <button
                        key={recent}
                        type="button"
                        onClick={() => {
                          onQueryChange(recent);
                          onExecuteSearch(recent);
                        }}
                        className="droplet-pill inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-[#203c34] cursor-pointer"
                      >
                        <Clock className="w-3 h-3 text-[#356e5d]" />
                        <span>{recent}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {loading && (
            <div className="space-y-2.5">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="skeleton-pulse flex items-center gap-4 p-3 rounded-2xl bg-[#dcebe5]/65"
                >
                  <div className="w-12 h-12 rounded-xl bg-[#cfe2da] shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-2/5 rounded bg-[#c5dcd3]" />
                    <div className="h-3 w-3/5 rounded bg-[#d4e6df]" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {error && !loading && (
            <div className="py-10 text-center">
              <p className="text-sm text-[#142621] font-semibold">{error}</p>
              <button
                type="button"
                onClick={() => query.trim() && onExecuteSearch(query.trim())}
                className="droplet-pill mt-4 px-4 py-2 rounded-xl text-xs font-semibold text-[#275648] cursor-pointer"
              >
                Try again
              </button>
            </div>
          )}

          {!loading && !error && results.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-3 text-xs text-[#546f66] font-medium">
                <span>
                  {results.length} {results.length === 1 ? 'result' : 'results'}
                </span>
                <span className="capitalize">
                  {source === 'synax'
                    ? 'Synax catalog'
                    : source === 'lrclib'
                    ? 'Synced catalog'
                    : 'Featured'}
                </span>
              </div>

              <div className="space-y-1.5">
                {results.map((track) => {
                  const safeThumb = sanitizeHttpsUrl(track.thumbnail || track.image);
                  const showFallback = !safeThumb || failedThumb[track.id];
                  const isSynced = Boolean(track.lyrics.syncedLyrics);
                  const scriptLabel = detectTrackScriptLabel(track);

                  return (
                    <button
                      key={track.id}
                      type="button"
                      onClick={() => {
                        onSelectTrack(track, results);
                        onClose();
                      }}
                      className="w-full flex items-center gap-4 p-2.5 rounded-2xl hover:bg-white/90 hover:shadow-[4px_6px_14px_-4px_rgba(24,54,45,0.1)] text-left transition-all cursor-pointer group"
                    >
                      <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#dfece7] shrink-0 flex items-center justify-center shadow-sm">
                        {showFallback ? (
                          <Disc3 className="w-5 h-5 text-[#356e5d]" />
                        ) : (
                          <img
                            src={safeThumb}
                            alt={`${track.title} cover`}
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            onError={() =>
                              setFailedThumb((prev) => ({ ...prev, [track.id]: true }))
                            }
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-bold text-[#142621] truncate group-hover:text-[#275648] transition-colors">
                          {track.title}
                        </div>
                        <div className="text-xs text-[#546f66] truncate mt-0.5 flex items-center gap-1.5">
                          <span className="truncate">{track.artist}</span>
                          <span aria-hidden="true">·</span>
                          <span className="shrink-0">{scriptLabel}</span>
                        </div>
                      </div>

                      <div className="hidden sm:flex items-center gap-2 text-xs text-[#546f66] shrink-0">
                        {track.audioUrl && (
                          <span
                            className="inline-flex items-center gap-1 text-[#142621] font-semibold"
                            title={track.isPreview ? '30s preview' : 'Full song stream'}
                          >
                            <Volume2 className="w-3.5 h-3.5 text-[#356e5d]" />
                            <span>{track.isPreview ? 'Preview' : track.audioQuality || 'Audio'}</span>
                          </span>
                        )}
                        {track.audioUrl && <span aria-hidden="true">·</span>}
                        <span
                          className={`font-semibold ${
                            isSynced ? 'text-[#2f6656]' : 'text-[#7b948b]'
                          }`}
                        >
                          {isSynced ? 'Synced' : 'Plain'}
                        </span>
                        {track.duration > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {formatTimeMs(track.duration * 1000)}
                            </span>
                          </>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-2.5 border-t border-[#142621]/[0.07] flex items-center justify-between text-[11px] text-[#5a756c]">
          <span>Enter to search · Esc to close</span>
          <span className="font-semibold text-[#2f6656]">@synaxbotz</span>
        </div>
      </div>
    </div>
  );
}
