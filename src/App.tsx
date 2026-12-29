import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Download,
  Heart,
  ImagePlus,
  Loader2,
  Music2,
  Pause,
  Play,
  Search,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  LyricLine,
  LyricsApiResponse,
  NavSection,
  SongApiResponse,
  SongResult,
  Track,
} from './types/lyrics';
import { FEATURED_QUERY_CHIPS, FEATURED_TRACKS } from './data/featuredTracks';
import { SAGE_DEFAULT_PALETTE } from './utils/colorExtract';
import {
  buildLrcExport,
  buildLyricTimeline,
  detectTrackScriptLabel,
  formatTimeMs,
  getActiveLineIndex,
} from './utils/lyricsParser';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { TopBar } from './components/TopBar';
import { VinylArtwork } from './components/VinylArtwork';
import { FrequencyVisualizer } from './components/FrequencyVisualizer';
import { SyncedLyricsView } from './components/SyncedLyricsView';
import { SearchOverlay } from './components/SearchOverlay';
import { LyricCardModal } from './components/LyricCardModal';

const STORAGE_FAVORITES = 'synax_music_favorites_v1';
const STORAGE_RECENTS = 'synax_music_recent_queries_v1';
const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5];

function loadJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('player');
  const [versionTracks, setVersionTracks] = useState<Track[]>(FEATURED_TRACKS);
  const [currentTrack, setCurrentTrack] = useState<Track>(FEATURED_TRACKS[0]);

  // Timing offset & compact popover
  const [offsetMs, setOffsetMs] = useState<number>(0);
  const [syncMenuOpen, setSyncMenuOpen] = useState<boolean>(false);

  // Playback engine state (throttled — progress bars update via refs for zero-lag 60fps!)
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentMs, setCurrentMs] = useState<number>(0);
  const currentMsRef = useRef<number>(0);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const cardProgressRef = useRef<HTMLDivElement | null>(null);
  const timeLabelRef = useRef<HTMLSpanElement | null>(null);
  const scrubberInputRef = useRef<HTMLInputElement | null>(null);
  const lastActiveIdxRef = useRef<number>(-1);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [loopLineIndex, setLoopLineIndex] = useState<number | null>(null);

  // Unified audio streaming engine (same-origin /api/audio proxy + optional local file)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const mediaSourceConnectedRef = useRef<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingAutoPlayRef = useRef<boolean>(false);
  const [localAudioName, setLocalAudioName] = useState<string | null>(null);
  const [localAudioDurationMs, setLocalAudioDurationMs] = useState<number>(0);
  const [remoteAudioDurationMs, setRemoteAudioDurationMs] = useState<number>(0);
  const [audioLoading, setAudioLoading] = useState<boolean>(false);
  const [audioBuffering, setAudioBuffering] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(0.88);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [analyserNode, setAnalyserNode] = useState<AnalyserNode | null>(null);
  const resolvedAudioCacheRef = useRef<Map<string, SongResult | null>>(new Map());

  // Search overlay state
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [searchLoading, setSearchLoading] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchSource, setSearchSource] = useState<'synax' | 'lrclib' | 'featured'>('featured');
  const searchDebounceRef = useRef<number | null>(null);

  // Saved library & history
  const [favorites, setFavorites] = useState<Track[]>(() =>
    typeof window !== 'undefined' ? loadJsonStorage<Track[]>(STORAGE_FAVORITES, []) : []
  );
  const [recentQueries, setRecentQueries] = useState<string[]>(() =>
    typeof window !== 'undefined'
      ? loadJsonStorage<string[]>(STORAGE_RECENTS, ['Kesariya', 'Jhol'])
      : ['Kesariya', 'Jhol']
  );

  // Lyric Card Export modal
  const [cardModalOpen, setCardModalOpen] = useState<boolean>(false);
  const [cardInitialLines, setCardInitialLines] = useState<string[]>([]);

  // Transient toast feedback
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  // Build parsed timeline
  const { lines, isSynced } = useMemo(() => buildLyricTimeline(currentTrack), [currentTrack]);
  const hasPlayableAudio = Boolean(localAudioName || currentTrack.audioUrl);
  const totalDurationMs = useMemo(() => {
    if (localAudioName && localAudioDurationMs > 0) return localAudioDurationMs;
    const fromTrack = (currentTrack.duration || currentTrack.lyrics.duration || 240) * 1000;
    const lastLineEnd = lines.length > 0 ? lines[lines.length - 1].endMs : 0;
    if (!currentTrack.isPreview && remoteAudioDurationMs > 0) {
      return Math.max(remoteAudioDurationMs, lastLineEnd);
    }
    return Math.max(fromTrack, lastLineEnd, 30000);
  }, [currentTrack, lines, localAudioDurationMs, localAudioName, remoteAudioDurationMs]);

  const effectiveMs = Math.max(0, currentMs + offsetMs);
  const activeIndex = useMemo(() => getActiveLineIndex(lines, effectiveMs), [lines, effectiveMs]);
  lastActiveIdxRef.current = activeIndex;

  const isFavorited = useMemo(
    () => favorites.some((f) => f.id === currentTrack.id),
    [favorites, currentTrack.id]
  );

  // Update visual progress DOM elements directly (zero React re-renders!)
  const paintProgressDom = useCallback(
    (ms: number) => {
      const clamped = Math.max(0, Math.min(totalDurationMs, ms));
      const pct = `${Math.max(0, Math.min(100, (clamped / totalDurationMs) * 100)).toFixed(2)}%`;
      if (progressBarRef.current) progressBarRef.current.style.width = pct;
      if (cardProgressRef.current) cardProgressRef.current.style.width = pct;
      if (timeLabelRef.current) timeLabelRef.current.textContent = formatTimeMs(clamped);
      if (scrubberInputRef.current) scrubberInputRef.current.value = String(Math.round(clamped));
    },
    [totalDurationMs]
  );

  // Sync DOM progress whenever state changes
  useEffect(() => {
    currentMsRef.current = currentMs;
    paintProgressDom(currentMs);
  }, [currentMs, paintProgressDom]);

  // Persist favorites and recents
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_FAVORITES, JSON.stringify(favorites.slice(0, 30)));
    } catch {
      // Ignore quota issues
    }
  }, [favorites]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_RECENTS, JSON.stringify(recentQueries.slice(0, 10)));
    } catch {
      // Ignore quota issues
    }
  }, [recentQueries]);

  // Clean up object URL and AudioContext on unmount
  useEffect(() => {
    return () => {
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
      }
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Attach same-origin Web Audio analyser cleanly without silencing audio
  const ensureAudioAnalyser = useCallback(() => {
    const audioEl = audioRef.current;
    if (!audioEl) return;
    if (!audioContextRef.current) {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        audioContextRef.current = ctx;
        if (!mediaSourceConnectedRef.current) {
          const source = ctx.createMediaElementSource(audioEl);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          analyser.smoothingTimeConstant = 0.78;
          source.connect(analyser);
          analyser.connect(ctx.destination);
          analyserRef.current = analyser;
          mediaSourceConnectedRef.current = true;
          setAnalyserNode(analyser);
        }
      } catch {
        // Fallback smoothly to harmonic canvas animation
      }
    }
    if (audioContextRef.current?.state === 'suspended') {
      audioContextRef.current.resume().catch(() => {});
    }
  }, []);

  // Sync volume & mute to audio element
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
      audioRef.current.muted = isMuted;
    }
  }, [volume, isMuted]);

  // Match lyric track with best audio stream using title, version parity, artist, and duration
  const pickMatchingSong = useCallback(
    (
      trackTitle: string,
      trackArtist: string,
      songs: SongResult[],
      targetDuration = 0
    ): SongResult | null => {
      if (songs.length === 0) return null;
      const tLow = trackTitle.toLowerCase().trim();
      const artistTokens = trackArtist
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 2);
      const versionWords = [
        'lofi',
        'remix',
        'dance',
        'acoustic',
        'slowed',
        'reverb',
        'unplugged',
        'live',
        'instrumental',
        'karaoke',
        'kannada',
        'tamil',
        'telugu',
        'malayalam',
        'flip',
      ];
      const targetTags = versionWords.filter((w) => new RegExp(`\\b${w}\\b`, 'i').test(tLow));

      let best: SongResult | null = null;
      let bestScore = -999;
      for (const s of songs) {
        let score = 0;
        const sTitle = s.title.toLowerCase();
        const sArtist = s.artist.toLowerCase();
        const sTags = versionWords.filter((w) =>
          new RegExp(`\\b${w}\\b`, 'i').test(`${sTitle} ${s.album}`)
        );

        if (sTitle === tLow) score += 65;
        else if (sTitle.startsWith(tLow)) score += 38;
        else if (sTitle.includes(tLow) || tLow.includes(sTitle)) score += 22;

        for (const tag of sTags) {
          score += targetTags.includes(tag) ? 28 : -60;
        }
        for (const tag of targetTags) {
          if (!sTags.includes(tag)) score -= 45;
        }

        const hits = artistTokens.filter((tok) => sArtist.includes(tok)).length;
        if (artistTokens.length > 0) {
          score += hits > 0 ? 30 + Math.min(30, hits * 12) : -50;
        }

        if (targetDuration > 0 && s.duration > 0 && !s.isPreview) {
          const diff = Math.abs(s.duration - targetDuration);
          if (diff <= 2) score += 85;
          else if (diff <= 5) score += 55;
          else if (diff <= 10) score += 20;
          else if (diff > 15) score -= 50;
        }

        if (!s.isPreview) score += 22;
        if (s.audioQuality === '320kbps') score += 8;

        if (score > bestScore) {
          bestScore = score;
          best = s;
        }
      }
      return best;
    },
    []
  );

  // Hydrate an exact duration-matched full 320kbps opening song (Kesariya) on first load
  const initialHydratedRef = useRef(false);
  useEffect(() => {
    if (initialHydratedRef.current) return;
    initialHydratedRef.current = true;
    let cancelled = false;

    Promise.allSettled([
      fetch('/api/lyrics?query=Kesariya').then((r) => r.json() as Promise<LyricsApiResponse>),
      fetch('/api/song?query=Kesariya').then((r) => r.json() as Promise<SongApiResponse>),
    ])
      .then(([lRes, sRes]) => {
        if (cancelled) return;
        const lData = lRes.status === 'fulfilled' ? lRes.value : null;
        const sData = sRes.status === 'fulfilled' ? sRes.value : null;
        const songs = sData?.ok && Array.isArray(sData.songs) ? sData.songs : [];
        if (!lData?.ok || !Array.isArray(lData.tracks) || lData.tracks.length === 0) return;

        const merged = lData.tracks.map((track) => {
          const match = pickMatchingSong(track.title, track.artist, songs, track.duration);
          if (!match) return track;
          return {
            ...track,
            image: track.image || match.image,
            thumbnail: track.thumbnail || match.thumbnail,
            audioUrl: match.audioUrl,
            audioQuality: match.audioQuality,
            audioSource: match.audioSource,
            isPreview: match.isPreview,
          };
        });

        const exactHero =
          merged.find((t) => t.audioUrl && !t.isPreview && t.lyrics.syncedLyrics) || merged[0];
        if (exactHero) {
          setCurrentTrack(exactHero);
          setVersionTracks(merged);
          setCurrentMs(0);
        }
      })
      .catch(() => {
        // Keep bundled tracks cleanly on error
      });

    return () => {
      cancelled = true;
    };
  }, [pickMatchingSong]);

  // Auto-resolve real audio stream for active track when missing
  useEffect(() => {
    if (localAudioName || currentTrack.audioUrl) return;

    const durKey = currentTrack.duration > 0 ? Math.round(currentTrack.duration) : 0;
    const cacheKey = `${currentTrack.title.toLowerCase()}::${currentTrack.artist.toLowerCase()}::${durKey}`;
    if (resolvedAudioCacheRef.current.has(cacheKey)) {
      const cached = resolvedAudioCacheRef.current.get(cacheKey);
      if (cached) {
        setCurrentTrack((prev) =>
          prev.id === currentTrack.id && !prev.audioUrl
            ? {
                ...prev,
                audioUrl: cached.audioUrl,
                audioQuality: cached.audioQuality,
                audioSource: cached.audioSource,
                isPreview: cached.isPreview,
              }
            : prev
        );
      }
      return;
    }

    let cancelled = false;
    setAudioLoading(true);
    const params = new URLSearchParams({
      query: currentTrack.title,
      artist: currentTrack.artist,
    });
    if (durKey > 0) params.set('duration', String(durKey));

    fetch(`/api/song?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: SongApiResponse | null) => {
        if (cancelled) return;
        const songs = data?.ok && Array.isArray(data.songs) ? data.songs : [];
        const matched = pickMatchingSong(
          currentTrack.title,
          currentTrack.artist,
          songs,
          currentTrack.duration
        );
        resolvedAudioCacheRef.current.set(cacheKey, matched);
        if (matched) {
          setCurrentTrack((prev) =>
            prev.id === currentTrack.id
              ? {
                  ...prev,
                  audioUrl: matched.audioUrl,
                  audioQuality: matched.audioQuality,
                  audioSource: matched.audioSource,
                  isPreview: matched.isPreview,
                }
              : prev
          );
        }
      })
      .catch(() => {
        resolvedAudioCacheRef.current.set(cacheKey, null);
      })
      .finally(() => {
        if (!cancelled) setAudioLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    currentTrack.id,
    currentTrack.title,
    currentTrack.artist,
    currentTrack.duration,
    currentTrack.audioUrl,
    localAudioName,
    pickMatchingSong,
  ]);

  // Mount active audio source onto <audio> element whenever remote stream changes
  const activeAudioProxySrc = useMemo(() => {
    if (localAudioName) return '';
    if (!currentTrack.audioUrl) return '';
    return `/api/audio?url=${encodeURIComponent(currentTrack.audioUrl)}`;
  }, [localAudioName, currentTrack.audioUrl]);

  useEffect(() => {
    const audioEl = audioRef.current;
    if (!audioEl || localAudioName) return;

    if (!activeAudioProxySrc) {
      audioEl.pause();
      audioEl.removeAttribute('src');
      setRemoteAudioDurationMs(0);
      return;
    }

    if (audioEl.getAttribute('data-stream-src') !== activeAudioProxySrc) {
      audioEl.setAttribute('data-stream-src', activeAudioProxySrc);
      audioEl.src = activeAudioProxySrc;
      audioEl.playbackRate = playbackRate;
      audioEl.volume = isMuted ? 0 : volume;
      audioEl.load();

      if (pendingAutoPlayRef.current || isPlaying) {
        pendingAutoPlayRef.current = false;
        const startSec = currentTrack.isPreview ? 0 : Math.max(0, currentMsRef.current / 1000);
        if (startSec > 0 && Number.isFinite(audioEl.duration)) {
          audioEl.currentTime = Math.min(startSec, Math.max(0, audioEl.duration - 1));
        }
        setAudioBuffering(true);
        audioEl
          .play()
          .then(() => {
            setAudioBuffering(false);
            setIsPlaying(true);
          })
          .catch(() => {
            setAudioBuffering(false);
          });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAudioProxySrc, localAudioName]);

  // High-efficiency playback clock: updates progress DOM directly and ONLY re-renders React when lyric line changes
  const loopLineRef = useRef<LyricLine | null>(null);
  loopLineRef.current = loopLineIndex !== null ? lines[loopLineIndex] ?? null : null;

  useEffect(() => {
    if (!isPlaying) return;

    let lastTick = performance.now();
    const timerId = window.setInterval(() => {
      const now = performance.now();
      const audioEl = audioRef.current;
      const lockedToFullAudio = hasPlayableAudio && audioEl && !currentTrack.isPreview;

      let ms = currentMsRef.current;
      if (lockedToFullAudio) {
        if (!audioEl.paused && Number.isFinite(audioEl.currentTime)) {
          ms = audioEl.currentTime * 1000;
          const loopTarget = loopLineRef.current;
          if (loopTarget && ms + offsetMs >= loopTarget.endMs) {
            const targetSec = Math.max(0, (loopTarget.startMs - offsetMs) / 1000);
            audioEl.currentTime = targetSec;
            ms = targetSec * 1000;
          }
        }
      } else {
        const dt = (now - lastTick) * playbackRate;
        ms = currentMsRef.current + dt;
        const loopTarget = loopLineRef.current;
        if (loopTarget && ms + offsetMs >= loopTarget.endMs) {
          ms = Math.max(0, loopTarget.startMs - offsetMs);
        } else if (ms >= totalDurationMs) {
          ms = 0;
          setIsPlaying(false);
          setCurrentMs(0);
          return;
        }
      }
      lastTick = now;
      currentMsRef.current = ms;
      paintProgressDom(ms);

      // Only trigger React render when the active lyric line actually advances!
      const nextIdx = getActiveLineIndex(lines, Math.max(0, ms + offsetMs));
      if (nextIdx !== lastActiveIdxRef.current) {
        lastActiveIdxRef.current = nextIdx;
        setCurrentMs(ms);
      }
    }, 100);

    return () => window.clearInterval(timerId);
  }, [
    isPlaying,
    playbackRate,
    totalDurationMs,
    hasPlayableAudio,
    currentTrack.isPreview,
    offsetMs,
    lines,
    paintProgressDom,
  ]);

  const seekToMs = useCallback(
    (targetMs: number) => {
      const clamped = Math.max(0, Math.min(totalDurationMs, targetMs));
      currentMsRef.current = clamped;
      paintProgressDom(clamped);
      setCurrentMs(clamped);
      const audioEl = audioRef.current;
      if (hasPlayableAudio && audioEl && !currentTrack.isPreview) {
        try {
          if (Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
            audioEl.currentTime = Math.min(clamped / 1000, Math.max(0, audioEl.duration - 0.1));
          } else {
            audioEl.currentTime = clamped / 1000;
          }
        } catch {
          // Ignore seek before metadata ready
        }
      }
    },
    [hasPlayableAudio, currentTrack.isPreview, totalDurationMs, paintProgressDom]
  );

  const togglePlay = useCallback(() => {
    const audioEl = audioRef.current;
    ensureAudioAnalyser();

    setIsPlaying((prev) => {
      const next = !prev;
      if (hasPlayableAudio && audioEl) {
        if (next) {
          audioEl.playbackRate = playbackRate;
          if (
            !currentTrack.isPreview &&
            currentMsRef.current > 0 &&
            Number.isFinite(audioEl.duration) &&
            Math.abs(audioEl.currentTime * 1000 - currentMsRef.current) > 1200
          ) {
            audioEl.currentTime = Math.min(
              currentMsRef.current / 1000,
              Math.max(0, audioEl.duration - 0.2)
            );
          }
          setAudioBuffering(true);
          audioEl
            .play()
            .then(() => setAudioBuffering(false))
            .catch(() => {
              setAudioBuffering(false);
            });
        } else {
          setAudioBuffering(false);
          audioEl.pause();
          setCurrentMs(currentMsRef.current);
        }
      } else if (next) {
        pendingAutoPlayRef.current = true;
      }
      return next;
    });
  }, [hasPlayableAudio, playbackRate, currentTrack.isPreview, ensureAudioAnalyser]);

  const handleSelectTrack = useCallback(
    (track: Track, newVersions?: Track[]) => {
      ensureAudioAnalyser();
      setCurrentTrack(track);
      if (newVersions && newVersions.length > 0) {
        setVersionTracks(newVersions);
      }
      setLocalAudioName(null);
      setLocalAudioDurationMs(0);
      setRemoteAudioDurationMs(0);

      const nextTimeline = buildLyricTimeline(track);
      const firstVocal = nextTimeline.lines.find((l) => !l.isBreak && l.startMs > 0);
      const startAtMs =
        track.audioUrl && !track.isPreview
          ? 0
          : firstVocal
          ? Math.max(0, firstVocal.startMs - 500)
          : 0;
      currentMsRef.current = startAtMs;
      setCurrentMs(startAtMs);
      setOffsetMs(0);
      setLoopLineIndex(null);
      pendingAutoPlayRef.current = true;
      setIsPlaying(true);
      setActiveSection('player');

      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute('data-stream-src');
        audioRef.current.currentTime = 0;
      }
    },
    [ensureAudioAnalyser]
  );

  const executeSearch = useCallback(
    async (rawQuery: string) => {
      const trimmed = rawQuery.trim();
      if (!trimmed) {
        setSearchResults([]);
        setSearchError(null);
        return;
      }

      setSearchLoading(true);
      setSearchError(null);

      try {
        const [lyricsRes, songRes] = await Promise.allSettled([
          fetch(`/api/lyrics?query=${encodeURIComponent(trimmed)}`).then(
            (r) => r.json() as Promise<LyricsApiResponse>
          ),
          fetch(`/api/song?query=${encodeURIComponent(trimmed)}`).then(
            (r) => r.json() as Promise<SongApiResponse>
          ),
        ]);

        const lyricsData = lyricsRes.status === 'fulfilled' ? lyricsRes.value : null;
        const songData = songRes.status === 'fulfilled' ? songRes.value : null;
        const songs = songData?.ok && Array.isArray(songData.songs) ? songData.songs : [];

        let mergedTracks: Track[] = [];
        if (lyricsData?.ok && Array.isArray(lyricsData.tracks)) {
          mergedTracks = lyricsData.tracks.map((track) => {
            const match = pickMatchingSong(track.title, track.artist, songs, track.duration);
            if (!match) return track;
            return {
              ...track,
              image: track.image || match.image,
              thumbnail: track.thumbnail || match.thumbnail,
              audioUrl: match.audioUrl,
              audioQuality: match.audioQuality,
              audioSource: match.audioSource,
              isPreview: match.isPreview,
            };
          });
        }

        if (mergedTracks.length === 0 && songs.length > 0) {
          mergedTracks = songs.slice(0, 8).map((s) => ({
            id: s.id,
            title: s.title,
            artist: s.artist,
            album: s.album,
            image: s.image,
            thumbnail: s.thumbnail,
            uri: '',
            duration: s.duration,
            audioUrl: s.audioUrl,
            audioQuality: s.audioQuality,
            audioSource: s.audioSource,
            isPreview: s.isPreview,
            lyrics: {
              id: s.id,
              name: s.title,
              trackName: s.title,
              artistName: s.artist,
              albumName: s.album,
              duration: s.duration,
              instrumental: false,
              hasWordSync: false,
              plainLyrics: '',
              syncedLyrics: '',
            },
          }));
        }

        setSearchSource(lyricsData?.source || 'lrclib');
        setSearchResults(mergedTracks);

        if (mergedTracks.length === 0) {
          setSearchError(`No songs or lyrics found for "${trimmed}". Try adding the artist name.`);
        } else {
          setRecentQueries((prev) => [
            trimmed,
            ...prev.filter((item) => item.toLowerCase() !== trimmed.toLowerCase()),
          ]);
        }
      } catch {
        setSearchResults([]);
        setSearchError('Network error while searching. Please try again.');
      } finally {
        setSearchLoading(false);
      }
    },
    [pickMatchingSong]
  );

  const handleSearchInputChange = (value: string) => {
    setSearchQuery(value);
    if (searchDebounceRef.current) {
      window.clearTimeout(searchDebounceRef.current);
    }
    if (!value.trim()) {
      setSearchResults([]);
      setSearchError(null);
      setSearchLoading(false);
      return;
    }
    searchDebounceRef.current = window.setTimeout(() => {
      executeSearch(value);
    }, 480);
  };

  const handleLoadLocalAudio = (file: File) => {
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    const objectUrl = URL.createObjectURL(file);
    audioUrlRef.current = objectUrl;
    setLocalAudioName(file.name);

    const audioEl = audioRef.current;
    if (audioEl) {
      ensureAudioAnalyser();
      audioEl.removeAttribute('data-stream-src');
      audioEl.src = objectUrl;
      audioEl.load();
      audioEl
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
      showToast('Local audio synced to lyrics');
    }
  };

  const handleRemoveLocalAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setLocalAudioName(null);
    setLocalAudioDurationMs(0);
    setIsPlaying(false);
  };

  const handleToggleFavorite = () => {
    setFavorites((prev) => {
      const exists = prev.some((item) => item.id === currentTrack.id);
      if (exists) {
        showToast('Removed from Library');
        return prev.filter((item) => item.id !== currentTrack.id);
      }
      showToast('Saved to Library');
      return [currentTrack, ...prev];
    });
  };

  const handleCopyFullLyrics = async () => {
    try {
      await navigator.clipboard.writeText(
        currentTrack.lyrics.plainLyrics || lines.map((l) => l.text).join('\n')
      );
      showToast('Lyrics copied');
    } catch {
      showToast('Copy unavailable in this browser');
    }
  };

  const handleDownloadLrc = () => {
    const content = buildLrcExport(currentTrack, lines);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentTrack.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.lrc`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded .LRC');
  };

  const handleOpenCardFromLine = useCallback(
    (index: number) => {
      const slice = lines
        .slice(index, index + 4)
        .filter((l) => !l.isBreak && l.text.trim())
        .map((l) => l.text);
      setCardInitialLines(slice);
      setCardModalOpen(true);
    },
    [lines]
  );

  const handleSeekToLine = useCallback(
    (line: LyricLine) => {
      seekToMs(Math.max(0, line.startMs - offsetMs));
      if (!isPlaying) setIsPlaying(true);
    },
    [seekToMs, offsetMs, isPlaying]
  );

  const handleToggleLoopLine = useCallback(
    (idx: number) => {
      setLoopLineIndex((prev) => {
        const next = prev === idx ? null : idx;
        showToast(next === null ? 'Line loop off' : 'Looping line');
        return next;
      });
    },
    [showToast]
  );

  const handleAlignLine = useCallback(
    (line: LyricLine) => {
      const delta = Math.round(line.startMs - currentMsRef.current);
      setOffsetMs(Math.max(-30000, Math.min(30000, delta)));
      showToast(`Synced (${delta >= 0 ? '+' : ''}${(delta / 1000).toFixed(2)}s)`);
    },
    [showToast]
  );

  const handleJumpLine = useCallback(
    (delta: number) => {
      if (lines.length === 0) return;
      const nextIdx = Math.max(0, Math.min(lines.length - 1, lastActiveIdxRef.current + delta));
      seekToMs(Math.max(0, lines[nextIdx].startMs - offsetMs));
    },
    [lines, offsetMs, seekToMs]
  );

  const handleCycleSpeed = () => {
    const nextIdx = (SPEED_OPTIONS.indexOf(playbackRate) + 1) % SPEED_OPTIONS.length;
    const nextRate = SPEED_OPTIONS[nextIdx];
    setPlaybackRate(nextRate);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
  };

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }

      if (isTyping || searchOpen || cardModalOpen) return;

      if (e.key === '/') {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        seekToMs(currentMsRef.current + 5000);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        seekToMs(currentMsRef.current - 5000);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        handleJumpLine(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        handleJumpLine(-1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cardModalOpen, handleJumpLine, searchOpen, seekToMs, togglePlay]);

  const scriptLabel = detectTrackScriptLabel(currentTrack);

  return (
    <div className="relative min-h-screen w-full text-[#142621] flex flex-col">
      {/* Ultra-lightweight porcelain sage-teal ambient backdrop */}
      <AmbientBackdrop />

      {/* Hidden same-origin audio player */}
      <audio
        ref={audioRef}
        preload="auto"
        playsInline
        onLoadedMetadata={(e) => {
          const dur = e.currentTarget.duration;
          if (Number.isFinite(dur) && dur > 0) {
            if (localAudioName) {
              setLocalAudioDurationMs(dur * 1000);
            } else {
              setRemoteAudioDurationMs(dur * 1000);
            }
          }
        }}
        onWaiting={() => setAudioBuffering(true)}
        onPlaying={() => setAudioBuffering(false)}
        onCanPlay={() => setAudioBuffering(false)}
        onError={() => {
          setAudioBuffering(false);
          if (currentTrack.audioUrl || localAudioName) {
            showToast('Audio unavailable — lyrics stay synced');
          }
        }}
        onEnded={() => {
          if (!currentTrack.isPreview) setIsPlaying(false);
        }}
        className="hidden"
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleLoadLocalAudio(file);
          e.target.value = '';
        }}
      />

      {/* Crisp Floating 3D Droplet TopBar */}
      <TopBar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onOpenSearch={() => setSearchOpen(true)}
      />

      {/* Mobile compact navigation */}
      <div className="sm:hidden relative z-30 px-4 pt-2">
        <div className="mx-auto max-w-[960px] flex items-center justify-around p-1 rounded-2xl droplet-inset">
          {(['player', 'discover', 'library'] as NavSection[]).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveSection(id)}
              className={`flex-1 py-1.5 rounded-xl text-xs font-semibold capitalize transition-all cursor-pointer ${
                activeSection === id
                  ? 'bg-gradient-to-b from-white to-[#f0f7f4] text-[#275648] border border-[#0f1c22]/15 shadow-[3px_5px_12px_-3px_rgba(8,16,22,0.24),0_1px_3px_rgba(0,0,0,0.12)]'
                  : 'text-[#546f66] hover:text-[#275648]'
              }`}
            >
              {id}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      <main className="relative z-10 flex-1 mx-auto w-full max-w-[960px] px-4 sm:px-6 py-5 sm:py-7">
        {/* PLAYER VIEW: Top Song Player Deck + Bottom Hero Animated Lyric Card */}
        {activeSection === 'player' && (
          <div className="space-y-5">
            {/* 1. TOP SONG PLAYER DECK (3D Droplet Glass) */}
            <section className="droplet-card rounded-[26px] p-4 sm:p-5">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                {/* Artwork + Info */}
                <div className="flex items-center gap-3.5 min-w-0 sm:w-[40%] shrink-0">
                  <div className="w-16 h-16 sm:w-[74px] sm:h-[74px] shrink-0">
                    <VinylArtwork
                      title={currentTrack.title}
                      artist={currentTrack.artist}
                      image={currentTrack.image}
                      compact
                      fill
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h1 className="font-display text-lg sm:text-[19px] font-extrabold tracking-tight text-[#142621] truncate leading-snug">
                      {currentTrack.title}
                    </h1>
                    <p className="text-xs sm:text-[13px] text-[#49665c] font-medium truncate">
                      {currentTrack.artist}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] text-[#607b72] font-medium">
                      <span>{scriptLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className={isSynced ? 'text-[#356e5d] font-semibold' : ''}>
                        {isSynced ? 'Synced' : 'Plain'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {audioLoading
                          ? 'Loading...'
                          : currentTrack.audioUrl
                          ? currentTrack.isPreview
                            ? '30s preview'
                            : currentTrack.audioQuality || '320kbps'
                          : localAudioName
                          ? 'Local'
                          : 'Timer'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Center Transport Controls */}
                <div className="flex items-center justify-center gap-2.5 sm:gap-3 shrink-0 sm:mx-auto">
                  <button
                    type="button"
                    onClick={handleCycleSpeed}
                    title="Playback speed"
                    className="droplet-pill font-mono text-[11px] font-semibold tabular-nums text-[#2c5247] px-2.5 py-1.5 rounded-xl w-11 text-center cursor-pointer"
                  >
                    {playbackRate}x
                  </button>

                  <button
                    type="button"
                    onClick={() => handleJumpLine(-1)}
                    aria-label="Previous lyric line"
                    className="droplet-pill w-9 h-9 rounded-full flex items-center justify-center text-[#244c40] cursor-pointer"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    className="droplet-btn-primary w-12 h-12 rounded-full flex items-center justify-center cursor-pointer shrink-0"
                  >
                    {audioBuffering && isPlaying ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : isPlaying ? (
                      <Pause className="w-5 h-5" fill="currentColor" />
                    ) : (
                      <Play className="w-5 h-5 ml-0.5" fill="currentColor" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleJumpLine(1)}
                    aria-label="Next lyric line"
                    className="droplet-pill w-9 h-9 rounded-full flex items-center justify-center text-[#244c40] cursor-pointer"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>

                  {/* Compact Sync Offset Popover */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setSyncMenuOpen((v) => !v)}
                      className={`droplet-pill text-[11px] font-mono font-semibold tabular-nums px-2.5 py-1.5 rounded-xl cursor-pointer whitespace-nowrap ${
                        offsetMs !== 0 || syncMenuOpen ? 'text-[#275648]' : 'text-[#49665c]'
                      }`}
                    >
                      {offsetMs !== 0
                        ? `${offsetMs > 0 ? '+' : ''}${(offsetMs / 1000).toFixed(2)}s`
                        : 'Sync'}
                    </button>

                    {syncMenuOpen && (
                      <div className="droplet-card-hero absolute right-0 top-11 z-30 w-52 p-3 rounded-2xl space-y-2.5">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-[#49665c]">
                          <span>Timing offset</span>
                          <button
                            type="button"
                            onClick={() => setOffsetMs(0)}
                            className="text-[#275648] hover:underline cursor-pointer"
                          >
                            Reset
                          </button>
                        </div>
                        <div className="grid grid-cols-4 gap-1.5">
                          {[-1000, -250, 250, 1000].map((delta) => (
                            <button
                              key={delta}
                              type="button"
                              onClick={() =>
                                setOffsetMs((v) =>
                                  Math.max(-15000, Math.min(15000, v + delta))
                                )
                              }
                              className="droplet-pill py-1.5 rounded-lg text-[11px] font-mono font-semibold tabular-nums text-[#20453a] cursor-pointer"
                            >
                              {delta > 0 ? `+${delta / 1000}` : delta / 1000}s
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Utilities: Volume + Save / Card / Upload / Copy / Download */}
                <div className="flex items-center justify-between sm:justify-end gap-1 border-t sm:border-t-0 border-[#142621]/[0.07] pt-3 sm:pt-0 shrink-0">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setIsMuted((m) => !m)}
                      aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                      className="p-2 rounded-xl text-[#49665c] hover:text-[#275648] hover:bg-[#e7f1ed] transition-colors cursor-pointer"
                    >
                      {isMuted || volume === 0 ? (
                        <VolumeX className="w-4 h-4" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </button>
                    <div className="relative w-14 h-5 flex items-center">
                      <div className="w-full h-[3px] rounded-full bg-[#d5e6df] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#6ca190] via-[#3d7967] to-[#275648]"
                          style={{
                            width: `${isMuted ? 0 : Math.round(volume * 100)}%`,
                          }}
                        />
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={isMuted ? 0 : volume}
                        onChange={(e) => {
                          const nextVol = Number(e.target.value);
                          setVolume(nextVol);
                          if (nextVol > 0 && isMuted) setIsMuted(false);
                        }}
                        aria-label="Volume"
                        className="stage-scrubber absolute inset-0 w-full h-full"
                      />
                    </div>
                  </div>

                  <div className="flex items-center">
                    <button
                      type="button"
                      onClick={handleToggleFavorite}
                      aria-label={isFavorited ? 'Remove from Library' : 'Save to Library'}
                      title={isFavorited ? 'Saved in Library' : 'Save to Library'}
                      className="p-2 rounded-xl text-[#49665c] hover:text-[#275648] hover:bg-[#e7f1ed] transition-colors cursor-pointer"
                    >
                      <Heart
                        className="w-4 h-4"
                        fill={isFavorited ? '#356e5d' : 'none'}
                        color={isFavorited ? '#356e5d' : 'currentColor'}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCardInitialLines(
                          lines
                            .slice(Math.max(0, activeIndex), Math.max(0, activeIndex) + 3)
                            .filter((l) => !l.isBreak)
                            .map((l) => l.text)
                        );
                        setCardModalOpen(true);
                      }}
                      aria-label="Export lyric card"
                      title="Export lyric card PNG"
                      className="p-2 rounded-xl text-[#49665c] hover:text-[#275648] hover:bg-[#e7f1ed] transition-colors cursor-pointer"
                    >
                      <ImagePlus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      aria-label="Sync local audio file"
                      title="Sync local audio file"
                      className="p-2 rounded-xl text-[#49665c] hover:text-[#275648] hover:bg-[#e7f1ed] transition-colors cursor-pointer"
                    >
                      <Upload className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyFullLyrics}
                      aria-label="Copy lyrics"
                      title="Copy lyrics"
                      className="p-2 rounded-xl text-[#49665c] hover:text-[#275648] hover:bg-[#e7f1ed] transition-colors cursor-pointer"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadLrc}
                      aria-label="Download LRC"
                      title="Download .LRC"
                      className="p-2 rounded-xl text-[#49665c] hover:text-[#275648] hover:bg-[#e7f1ed] transition-colors cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Ultra-clean hidden-thumb swipeable progress bar (updates via DOM ref — zero lag!) */}
              <div className="mt-3.5 pt-2.5 border-t border-[#142621]/[0.07] flex items-center gap-3">
                <span
                  ref={timeLabelRef}
                  className="font-mono text-[11px] font-medium tabular-nums text-[#546f66] w-10 shrink-0"
                >
                  {formatTimeMs(currentMs)}
                </span>
                <div
                  className="relative flex-1 h-5 flex items-center cursor-pointer"
                  title="Swipe or tap anywhere to seek"
                >
                  <div className="w-full h-[3px] rounded-full droplet-inset overflow-hidden">
                    <div
                      ref={progressBarRef}
                      className="h-full rounded-full bg-gradient-to-r from-[#6ca190] via-[#3d7967] to-[#275648] shadow-[0_0_8px_rgba(53,110,93,0.35)]"
                      style={{ width: '0%' }}
                    />
                  </div>
                  <input
                    ref={scrubberInputRef}
                    type="range"
                    min={0}
                    max={totalDurationMs}
                    step={100}
                    defaultValue={0}
                    onChange={(e) => seekToMs(Number(e.target.value))}
                    aria-label="Seek timeline"
                    className="stage-scrubber absolute inset-0 w-full h-full"
                  />
                </div>
                <span className="font-mono text-[11px] font-medium tabular-nums text-[#546f66] w-10 text-right shrink-0">
                  {formatTimeMs(totalDurationMs)}
                </span>
              </div>

              {/* Optional local audio banner */}
              {localAudioName && (
                <div className="mt-3 flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#e8f2ee] border border-[#cfe3dc] text-xs">
                  <div className="flex items-center gap-2 min-w-0 text-[#1c4a3e] font-medium">
                    <Music2 className="w-3.5 h-3.5 shrink-0 text-[#356e5d]" />
                    <span className="truncate">{localAudioName}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRemoveLocalAudio}
                    className="p-1 rounded text-[#275648] hover:bg-[#dcebe5] cursor-pointer"
                    aria-label="Remove local audio file"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </section>

            {/* 2. BOTTOM HERO 3D DROPLET LYRIC CARD */}
            <section className="droplet-card-hero rounded-[30px] overflow-hidden">
              {/* Card Top Header */}
              <div className="flex items-center justify-between gap-4 px-5 sm:px-7 py-4 border-b border-[#142621]/[0.07]">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-24 shrink-0">
                    <FrequencyVisualizer
                      isPlaying={isPlaying}
                      analyser={analyserNode}
                      bars={18}
                    />
                  </div>
                  <span className="text-xs font-bold text-[#1f4238] whitespace-nowrap">
                    {isSynced ? 'Live Lyrics Card' : 'Lyrics Card'}
                  </span>
                </div>

                <div className="flex items-center gap-2 text-xs shrink-0">
                  <span className="hidden sm:inline font-semibold text-[#546f66]">
                    Synax Music
                  </span>
                  <span className="hidden sm:inline text-[#a8c5bc]" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono font-bold text-[#275648]">@synaxbotz</span>
                </div>
              </div>

              {/* Centered Zero-Scrollbar Lyrics Stage inside the Card */}
              <SyncedLyricsView
                lines={lines}
                activeIndex={activeIndex}
                isPlaying={isPlaying}
                isSynced={isSynced}
                loopLineIndex={loopLineIndex}
                onSeekToLine={handleSeekToLine}
                onQuoteLine={handleOpenCardFromLine}
                onToggleLoopLine={handleToggleLoopLine}
                onAlignLine={handleAlignLine}
              />

              {/* Card Bottom Bar */}
              <div className="flex items-center justify-between px-5 sm:px-7 py-3.5 border-t border-[#142621]/[0.07] text-[11px] font-medium text-[#546f66]">
                <span className="truncate max-w-[65%]">
                  {currentTrack.title} · {currentTrack.artist}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCardInitialLines(
                      lines
                        .slice(Math.max(0, activeIndex), Math.max(0, activeIndex) + 3)
                        .filter((l) => !l.isBreak)
                        .map((l) => l.text)
                    );
                    setCardModalOpen(true);
                  }}
                  className="droplet-pill inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[#275648] font-semibold whitespace-nowrap cursor-pointer"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>Save card</span>
                </button>
              </div>

              {/* Hairline sage-teal glowing progress edge */}
              <div aria-hidden="true" className="h-[3px] w-full bg-[#dcebe5] overflow-hidden">
                <div
                  ref={cardProgressRef}
                  className="h-full bg-gradient-to-r from-[#6ca190] via-[#3d7967] to-[#275648]"
                  style={{ width: '0%' }}
                />
              </div>
            </section>

            {/* Hidden-scrollbar version quick switcher */}
            {versionTracks.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
                {versionTracks.slice(0, 8).map((track) => {
                  const active = track.id === currentTrack.id;
                  return (
                    <button
                      key={track.id}
                      type="button"
                      onClick={() => handleSelectTrack(track)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'droplet-btn-primary'
                          : 'droplet-pill text-[#2d5247]'
                      }`}
                    >
                      {track.title}
                      {track.duration > 0 && (
                        <span
                          className={`ml-2 font-mono text-[10px] tabular-nums ${
                            active ? 'text-[#e3f2ec]' : 'text-[#5b776e]'
                          }`}
                        >
                          {formatTimeMs(track.duration * 1000)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* DISCOVER VIEW */}
        {activeSection === 'discover' && (
          <section className="py-4 sm:py-8 space-y-10">
            <div className="droplet-card-hero rounded-[30px] p-7 sm:p-10 text-center">
              <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-[#142621] text-balance">
                Play every lyric with <span className="text-[#356e5d]">Synax Music</span>
              </h1>
              <p className="mt-3 text-sm sm:text-base text-[#49665c] max-w-xl mx-auto leading-relaxed">
                Search any song or artist for exact duration-matched audio and synced lyrics
                inside a porcelain droplet-glass card.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setSearchOpen(true);
                  if (searchQuery.trim()) executeSearch(searchQuery.trim());
                }}
                className="mt-7 max-w-xl mx-auto flex items-center gap-2 p-2 rounded-2xl droplet-inset"
              >
                <Search className="w-5 h-5 text-[#356e5d] ml-3 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Try Kesariya, Jhol, Tum Hi Ho..."
                  className="flex-1 bg-transparent text-[#142621] placeholder:text-[#6d877e] text-sm sm:text-base py-2 focus:outline-none"
                />
                <button
                  type="submit"
                  className="droplet-btn-primary px-5 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Search
                </button>
              </form>
            </div>

            <div>
              <h2 className="font-display text-lg font-bold text-[#142621] mb-4 px-1">
                Trending searches
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {FEATURED_QUERY_CHIPS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      setSearchQuery(item.label);
                      setSearchOpen(true);
                      executeSearch(item.label);
                    }}
                    className="droplet-card group p-4 rounded-2xl text-left transition-transform hover:-translate-y-0.5 cursor-pointer flex items-start justify-between gap-3"
                  >
                    <div>
                      <div className="font-display text-lg font-bold text-[#142621] group-hover:text-[#275648] transition-colors">
                        {item.label}
                      </div>
                      <div className="text-xs text-[#546f66] mt-0.5 font-medium">
                        {item.subtitle}
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-[#356e5d] shrink-0 mt-1" />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h2 className="font-display text-lg font-bold text-[#142621] mb-4 px-1">
                Featured on Synax Music
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {FEATURED_TRACKS.map((track) => (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => handleSelectTrack(track, FEATURED_TRACKS)}
                    className="droplet-card flex items-center gap-4 p-4 rounded-2xl text-left transition-transform hover:-translate-y-0.5 cursor-pointer"
                  >
                    <VinylArtwork
                      title={track.title}
                      artist={track.artist}
                      image={track.image}
                      compact
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-display text-base font-bold text-[#142621] truncate">
                        {track.title}
                      </div>
                      <div className="text-xs text-[#546f66] truncate mt-0.5">
                        {track.artist}
                      </div>
                      <div className="text-[11px] text-[#356e5d] font-semibold mt-1">
                        {detectTrackScriptLabel(track)} · Synced ·{' '}
                        {formatTimeMs(track.duration * 1000)}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* LIBRARY VIEW */}
        {activeSection === 'library' && (
          <section className="py-4 sm:py-8 space-y-6">
            <div className="droplet-card-hero rounded-[28px] p-6 sm:p-8">
              <div className="pb-5 border-b border-[#142621]/[0.07]">
                <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#142621]">
                  Library
                </h1>
                <p className="text-sm text-[#546f66] mt-1.5">
                  Your saved tracks and recent searches, stored locally on this device.
                </p>
              </div>

              {favorites.length === 0 ? (
                <div className="py-14 text-center">
                  <Sparkles className="w-8 h-8 text-[#4b8a78] mx-auto mb-3" strokeWidth={1.8} />
                  <p className="font-display text-xl font-bold text-[#142621]">
                    No saved songs yet
                  </p>
                  <p className="text-sm text-[#546f66] mt-1.5">
                    Tap the heart icon on the player to save your favorite songs here.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveSection('player')}
                    className="droplet-btn-primary mt-5 px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
                  >
                    Back to Player
                  </button>
                </div>
              ) : (
                <div className="mt-4 divide-y divide-[#142621]/[0.07]">
                  {favorites.map((track) => (
                    <div
                      key={track.id}
                      className="py-3.5 flex items-center justify-between gap-4"
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectTrack(track)}
                        className="flex items-center gap-4 text-left min-w-0 flex-1 group cursor-pointer"
                      >
                        <VinylArtwork
                          title={track.title}
                          artist={track.artist}
                          image={track.image}
                          compact
                        />
                        <div className="min-w-0">
                          <div className="font-display text-base font-bold text-[#142621] truncate group-hover:text-[#275648] transition-colors">
                            {track.title}
                          </div>
                          <div className="text-xs text-[#546f66] truncate mt-0.5">
                            {track.artist} · {detectTrackScriptLabel(track)}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setFavorites((prev) => prev.filter((item) => item.id !== track.id));
                          showToast('Removed from Library');
                        }}
                        aria-label={`Remove ${track.title}`}
                        className="droplet-pill p-2 rounded-xl text-[#546f66] hover:text-[#275648] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {recentQueries.length > 0 && (
                <div className="mt-8 pt-6 border-t border-[#142621]/[0.07]">
                  <h2 className="font-display text-base font-bold text-[#142621] mb-3">
                    Recent searches
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {recentQueries.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => {
                          setSearchQuery(q);
                          setSearchOpen(true);
                          executeSearch(q);
                        }}
                        className="droplet-pill px-3.5 py-2 rounded-xl text-xs font-semibold text-[#22473c] cursor-pointer"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      {/* Clean @synaxbotz Footer */}
      <footer className="relative z-10 py-5 px-4 sm:px-6 mt-auto">
        <div className="mx-auto max-w-[960px] flex flex-wrap items-center justify-between gap-2 text-xs text-[#546f66]">
          <span>
            <strong className="text-[#142621] font-bold">Synax Music</strong> · by{' '}
            <span className="text-[#275648] font-bold">@synaxbotz</span>
          </span>
          <span className="font-medium">Space play · ↑↓ lines · / search</span>
        </div>
      </footer>

      {/* Search Modal */}
      <SearchOverlay
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        query={searchQuery}
        onQueryChange={handleSearchInputChange}
        results={searchResults}
        loading={searchLoading}
        error={searchError}
        source={searchSource}
        recentQueries={recentQueries}
        palette={SAGE_DEFAULT_PALETTE}
        onExecuteSearch={executeSearch}
        onSelectTrack={handleSelectTrack}
      />

      {/* Lyric Card PNG Export Modal */}
      <LyricCardModal
        open={cardModalOpen}
        onClose={() => setCardModalOpen(false)}
        track={currentTrack}
        palette={SAGE_DEFAULT_PALETTE}
        availableLines={lines}
        initialSelectedText={cardInitialLines}
      />

      {/* Clean Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] droplet-card-hero inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-bold text-[#142621]"
        >
          <Check className="w-3.5 h-3.5 text-[#356e5d]" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
