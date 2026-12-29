import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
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
  palette,
  onExecuteSearch,
  onSelectTrack,
}: SearchOverlayProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [failedThumb, setFailedThumb] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus(), 60);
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      onExecuteSearch(query.trim());
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Search songs and lyrics"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-start justify-center pt-[8vh] sm:pt-[11vh] px-4 bg-[#020814]/78 backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-3xl bg-[#071529]/95 border border-sky-300/20 shadow-[0_32px_90px_rgba(0,0,0,0.75)] overflow-hidden flex flex-col max-h-[78vh]"
          >
            <form
              onSubmit={handleSubmit}
              className="flex items-center gap-3 px-5 py-4 border-b border-sky-200/[0.1]"
            >
              <Search className="w-5 h-5 text-sky-300 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                placeholder="Search any song, artist, or album..."
                className="flex-1 bg-transparent text-base sm:text-lg text-white placeholder:text-sky-200/40 focus:outline-none"
                autoComplete="off"
                spellCheck={false}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => onQueryChange('')}
                  className="p-1.5 rounded-lg text-sky-200/60 hover:text-white hover:bg-sky-300/10 transition-colors cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="submit"
                className="px-4 py-1.5 rounded-xl text-xs font-semibold text-[#030b18] bg-sky-400 hover:bg-sky-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Search
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-sky-200/60 hover:text-white hover:bg-sky-300/10 transition-colors cursor-pointer"
                aria-label="Close search"
              >
                <X className="w-4 h-4" />
              </button>
            </form>

            <div className="overflow-y-auto no-scrollbar p-5 space-y-6">
              {!loading && results.length === 0 && !error && (
                <div className="space-y-5">
                  <div>
                    <p className="text-xs font-medium text-sky-200/60 mb-3">
                      Popular on Synax Music
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {FEATURED_QUERY_CHIPS.map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => {
                            onQueryChange(item.label);
                            onExecuteSearch(item.label);
                          }}
                          className="flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-sky-300/[0.05] hover:bg-sky-300/[0.11] border border-sky-200/[0.08] text-left transition-colors cursor-pointer group"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-white truncate">
                              {item.label}
                            </div>
                            <div className="text-xs text-sky-200/55 truncate">
                              {item.subtitle}
                            </div>
                          </div>
                          <ArrowUpRight className="w-4 h-4 text-sky-300/60 group-hover:text-sky-200 shrink-0 transition-colors" />
                        </button>
                      ))}
                    </div>
                  </div>

                  {recentQueries.length > 0 && (
                    <div>
                      <p className="text-xs font-medium text-sky-200/60 mb-2.5">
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
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-300/[0.07] hover:bg-sky-300/[0.14] text-xs text-sky-100 transition-colors cursor-pointer"
                          >
                            <Clock className="w-3 h-3 text-sky-300/75" />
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
                      className="relative overflow-hidden skeleton-shimmer flex items-center gap-4 p-3 rounded-2xl bg-sky-300/[0.05]"
                    >
                      <div className="w-12 h-12 rounded-xl bg-sky-300/[0.08] shrink-0" />
                      <div className="flex-1 space-y-2">
                        <div className="h-3.5 w-2/5 rounded bg-sky-300/[0.1]" />
                        <div className="h-3 w-3/5 rounded bg-sky-300/[0.06]" />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {error && !loading && (
                <div className="py-10 text-center">
                  <p className="text-sm text-sky-200 font-medium">{error}</p>
                  <button
                    type="button"
                    onClick={() => query.trim() && onExecuteSearch(query.trim())}
                    className="mt-4 px-4 py-2 rounded-xl text-xs font-medium bg-sky-400/20 hover:bg-sky-400/30 text-white transition-colors cursor-pointer"
                  >
                    Try again
                  </button>
                </div>
              )}

              {!loading && !error && results.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-3 text-xs text-sky-200/60">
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
                          className="w-full flex items-center gap-4 p-2.5 rounded-2xl hover:bg-sky-300/[0.09] text-left transition-colors cursor-pointer group"
                        >
                          <div className="w-12 h-12 rounded-xl overflow-hidden bg-sky-300/[0.08] shrink-0 flex items-center justify-center">
                            {showFallback ? (
                              <Disc3
                                className="w-5 h-5"
                                style={{ color: palette.accent || '#38bdf8' }}
                              />
                            ) : (
                              <img
                                src={safeThumb}
                                alt={`${track.title} cover`}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedThumb((prev) => ({ ...prev, [track.id]: true }))
                                }
                                className="w-full h-full object-cover"
                              />
                            )}
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-semibold text-white truncate">
                              {track.title}
                            </div>
                            <div className="text-xs text-sky-200/60 truncate mt-0.5 flex items-center gap-1.5">
                              <span className="truncate">{track.artist}</span>
                              <span aria-hidden="true">·</span>
                              <span className="shrink-0">{scriptLabel}</span>
                            </div>
                          </div>

                          <div className="hidden sm:flex items-center gap-2 text-xs text-sky-200/65 shrink-0">
                            {track.audioUrl && (
                              <span
                                className="inline-flex items-center gap-1 text-sky-200 font-medium"
                                title={track.isPreview ? '30s preview' : 'Full song stream'}
                              >
                                <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                                <span>{track.isPreview ? 'Preview' : track.audioQuality || 'Audio'}</span>
                              </span>
                            )}
                            {track.audioUrl && <span aria-hidden="true">·</span>}
                            <span
                              className="font-medium"
                              style={{ color: isSynced ? '#38bdf8' : 'rgba(186,230,253,0.45)' }}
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

            <div className="px-5 py-2.5 border-t border-sky-200/[0.08] flex items-center justify-between text-[11px] text-sky-200/45">
              <span>Enter to search · Esc to close</span>
              <span>@synaxbotz</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
