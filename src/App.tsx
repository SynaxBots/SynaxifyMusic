import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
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
  AlbumPalette,
  LyricLine,
  LyricsApiResponse,
  NavSection,
  SongApiResponse,
  SongResult,
  Track,
} from './types/lyrics';
import { FEATURED_QUERY_CHIPS, FEATURED_TRACKS } from './data/featuredTracks';
import { SKY_DEFAULT_PALETTE, extractAlbumPalette } from './utils/colorExtract';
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
  const [palette, setPalette] = useState<AlbumPalette>(SKY_DEFAULT_PALETTE);

  // Timing offset & compact popover
  const [offsetMs, setOffsetMs] = useState<number>(0);
  const [syncMenuOpen, setSyncMenuOpen] = useState<boolean>(false);

  // Playback engine state
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentMs, setCurrentMs] = useState<number>(0);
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
  const isFavorited = useMemo(
    () => favorites.some((f) => f.id === currentTrack.id),
    [favorites, currentTrack.id]
  );

  // Extract sky-harmonized album palette whenever track changes
  useEffect(() => {
    let cancelled = false;
    setPalette(SKY_DEFAULT_PALETTE);
    extractAlbumPalette(currentTrack.image, currentTrack.id).then((extracted) => {
      if (!cancelled) setPalette(extracted);
    });
    return () => {
      cancelled = true;
    };
  }, [currentTrack.id, currentTrack.image]);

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
          analyser.fftSize = 128;
          analyser.smoothingTimeConstant = 0.82;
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
        const startSec = currentTrack.isPreview ? 0 : Math.max(0, currentMs / 1000);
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

  // Playback RAF clock locked strictly to real <audio> when full stream is active
  const lastFrameRef = useRef<number | null>(null);
  const loopLineRef = useRef<LyricLine | null>(null);
  loopLineRef.current = loopLineIndex !== null ? lines[loopLineIndex] ?? null : null;

  useEffect(() => {
    if (!isPlaying) {
      lastFrameRef.current = null;
      return;
    }

    let rafId = 0;

    const tick = (now: number) => {
      const audioEl = audioRef.current;
      const lockedToFullAudio = hasPlayableAudio && audioEl && !currentTrack.isPreview;

      if (lockedToFullAudio) {
        if (!audioEl.paused && Number.isFinite(audioEl.currentTime)) {
          const ms = audioEl.currentTime * 1000;
          const loopTarget = loopLineRef.current;
          if (loopTarget && ms + offsetMs >= loopTarget.endMs) {
            const targetSec = Math.max(0, (loopTarget.startMs - offsetMs) / 1000);
            audioEl.currentTime = targetSec;
            setCurrentMs(targetSec * 1000);
          } else {
            setCurrentMs(ms);
          }
        }
      } else {
        if (lastFrameRef.current === null) {
          lastFrameRef.current = now;
        }
        const dt = (now - lastFrameRef.current) * playbackRate;
        lastFrameRef.current = now;

        setCurrentMs((prev) => {
          const next = prev + dt;
          const loopTarget = loopLineRef.current;
          if (loopTarget && next + offsetMs >= loopTarget.endMs) {
            return Math.max(0, loopTarget.startMs - offsetMs);
          }
          if (next >= totalDurationMs) {
            setIsPlaying(false);
            return 0;
          }
          return next;
        });
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, playbackRate, totalDurationMs, hasPlayableAudio, currentTrack.isPreview, offsetMs]);

  const seekToMs = useCallback(
    (targetMs: number) => {
      const clamped = Math.max(0, Math.min(totalDurationMs, targetMs));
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
    [hasPlayableAudio, currentTrack.isPreview, totalDurationMs]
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
            currentMs > 0 &&
            Number.isFinite(audioEl.duration) &&
            Math.abs(audioEl.currentTime * 1000 - currentMs) > 1200
          ) {
            audioEl.currentTime = Math.min(currentMs / 1000, Math.max(0, audioEl.duration - 0.2));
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
        }
      } else if (next) {
        pendingAutoPlayRef.current = true;
      }
      return next;
    });
  }, [hasPlayableAudio, playbackRate, currentMs, currentTrack.isPreview, ensureAudioAnalyser]);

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

  const handleOpenCardFromLine = (index: number) => {
    const slice = lines
      .slice(index, index + 4)
      .filter((l) => !l.isBreak && l.text.trim())
      .map((l) => l.text);
    setCardInitialLines(slice);
    setCardModalOpen(true);
  };

  const handleJumpLine = useCallback(
    (delta: number) => {
      if (lines.length === 0) return;
      const nextIdx = Math.max(0, Math.min(lines.length - 1, activeIndex + delta));
      seekToMs(Math.max(0, lines[nextIdx].startMs - offsetMs));
    },
    [activeIndex, lines, offsetMs, seekToMs]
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
        seekToMs(currentMs + 5000);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        seekToMs(currentMs - 5000);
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
  }, [cardModalOpen, currentMs, handleJumpLine, searchOpen, seekToMs, togglePlay]);

  const progressPct = Math.max(0, Math.min(100, (currentMs / totalDurationMs) * 100));
  const scriptLabel = detectTrackScriptLabel(currentTrack);

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen w-full text-[#eef6ff] flex flex-col">
        {/* Animated Sky-Blue Aurora Backdrop */}
        <AmbientBackdrop
          image={currentTrack.image}
          trackKey={currentTrack.id}
          palette={palette}
          isPlaying={isPlaying}
        />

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

        {/* Clean 3-Zone Top Bar */}
        <TopBar
          activeSection={activeSection}
          onSelectSection={setActiveSection}
          onOpenSearch={() => setSearchOpen(true)}
        />

        {/* Mobile section switcher */}
        <div className="sm:hidden relative z-30 flex items-center justify-around border-b border-sky-200/[0.08] bg-[#030b18]/65 backdrop-blur-md px-2 h-11">
          {(['player', 'discover', 'library'] as NavSection[]).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveSection(id)}
              className={`relative px-4 py-2 text-xs font-medium capitalize transition-colors whitespace-nowrap cursor-pointer ${
                activeSection === id ? 'text-sky-300' : 'text-sky-100/55'
              }`}
            >
              {id}
              {activeSection === id && (
                <motion.span
                  layoutId="synax-mobile-nav-underline"
                  className="absolute left-3 right-3 bottom-0 h-[2px] rounded-full bg-sky-400"
                />
              )}
            </button>
          ))}
        </div>

        {/* Main Content Canvas */}
        <main className="relative z-10 flex-1 mx-auto w-full max-w-[1180px] px-4 sm:px-7 py-6 sm:py-9 flex flex-col justify-center">
          <AnimatePresence mode="wait">
            {/* TOP SONG PLAYER + BOTTOM ANIMATED LYRIC CARD */}
            {activeSection === 'player' && (
              <motion.div
                key="player"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                className="w-full max-w-[960px] mx-auto space-y-5"
              >
                {/* 1. TOP SONG PLAYER DECK */}
                <section className="relative rounded-[26px] bg-[#061529]/78 border border-sky-300/20 backdrop-blur-2xl shadow-[0_22px_60px_-14px_rgba(2,132,199,0.34)] p-4 sm:p-5">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5">
                    {/* Album Artwork Thumbnail + Title/Artist/Meta */}
                    <div className="flex items-center gap-4 min-w-0 sm:w-[40%] shrink-0">
                      <div className="relative w-16 h-16 sm:w-20 sm:h-20 shrink-0">
                        <motion.div
                          aria-hidden="true"
                          animate={{
                            opacity: isPlaying ? [0.4, 0.72, 0.4] : 0.2,
                            scale: isPlaying ? [0.96, 1.06, 0.96] : 0.96,
                          }}
                          transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
                          className="absolute -inset-1.5 rounded-2xl blur-lg pointer-events-none"
                          style={{
                            background: `radial-gradient(circle, ${palette.glow || 'rgba(56,189,248,0.45)'} 0%, transparent 72%)`,
                          }}
                        />
                        <div className="relative w-full h-full rounded-2xl overflow-hidden bg-[#07182e] ring-1 ring-sky-200/20 shadow-lg">
                          <VinylArtwork
                            title={currentTrack.title}
                            artist={currentTrack.artist}
                            image={currentTrack.image}
                            palette={palette}
                            isPlaying={isPlaying}
                            compact
                            fill
                          />
                        </div>
                      </div>

                      <div className="min-w-0 flex-1">
                        <motion.h1
                          key={currentTrack.id}
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.22 }}
                          className="font-display text-lg sm:text-xl font-bold tracking-tight text-white truncate"
                        >
                          {currentTrack.title}
                        </motion.h1>
                        <p className="text-xs sm:text-sm text-sky-200/75 font-medium truncate">
                          {currentTrack.artist}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] text-sky-200/50">
                          <span>{scriptLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className={isSynced ? 'text-sky-300 font-medium' : ''}>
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
                        className="font-mono text-[11px] tabular-nums text-sky-200/65 hover:text-white px-2 py-1.5 rounded-lg hover:bg-sky-300/10 transition-colors w-11 text-center cursor-pointer"
                      >
                        {playbackRate}x
                      </button>

                      <button
                        type="button"
                        onClick={() => handleJumpLine(-1)}
                        aria-label="Previous lyric line"
                        className="p-2 rounded-full text-sky-100/75 hover:text-white hover:bg-sky-300/12 transition-colors cursor-pointer"
                      >
                        <SkipBack className="w-4 h-4" />
                      </button>

                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.06 }}
                        whileTap={{ scale: 0.94 }}
                        onClick={togglePlay}
                        aria-label={isPlaying ? 'Pause' : 'Play'}
                        className="w-12 h-12 rounded-full bg-gradient-to-br from-sky-300 via-sky-400 to-blue-500 text-[#030b18] flex items-center justify-center shadow-[0_8px_24px_rgba(56,189,248,0.45)] cursor-pointer shrink-0"
                      >
                        {audioBuffering && isPlaying ? (
                          <Loader2 className="w-5 h-5 animate-spin" />
                        ) : isPlaying ? (
                          <Pause className="w-5 h-5" fill="currentColor" />
                        ) : (
                          <Play className="w-5 h-5 ml-0.5" fill="currentColor" />
                        )}
                      </motion.button>

                      <button
                        type="button"
                        onClick={() => handleJumpLine(1)}
                        aria-label="Next lyric line"
                        className="p-2 rounded-full text-sky-100/75 hover:text-white hover:bg-sky-300/12 transition-colors cursor-pointer"
                      >
                        <SkipForward className="w-4 h-4" />
                      </button>

                      {/* Compact Sync Offset Popover */}
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setSyncMenuOpen((v) => !v)}
                          className={`text-[11px] font-mono tabular-nums px-2 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                            offsetMs !== 0 || syncMenuOpen
                              ? 'bg-sky-400/20 text-sky-200'
                              : 'text-sky-200/60 hover:text-white hover:bg-sky-300/10'
                          }`}
                        >
                          {offsetMs !== 0
                            ? `${offsetMs > 0 ? '+' : ''}${(offsetMs / 1000).toFixed(2)}s`
                            : 'Sync'}
                        </button>

                        <AnimatePresence>
                          {syncMenuOpen && (
                            <motion.div
                              initial={{ opacity: 0, y: 6, scale: 0.96 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{ opacity: 0, y: 4, scale: 0.96 }}
                              transition={{ duration: 0.15 }}
                              className="absolute right-0 top-10 z-30 w-52 p-3 rounded-2xl bg-[#07182f]/96 border border-sky-300/20 backdrop-blur-xl shadow-2xl space-y-2.5"
                            >
                              <div className="flex items-center justify-between text-[11px] text-sky-200/65">
                                <span>Timing offset</span>
                                <button
                                  type="button"
                                  onClick={() => setOffsetMs(0)}
                                  className="text-sky-300 hover:text-white cursor-pointer"
                                >
                                  Reset
                                </button>
                              </div>
                              <div className="grid grid-cols-4 gap-1">
                                {[-1000, -250, 250, 1000].map((delta) => (
                                  <button
                                    key={delta}
                                    type="button"
                                    onClick={() =>
                                      setOffsetMs((v) =>
                                        Math.max(-15000, Math.min(15000, v + delta))
                                      )
                                    }
                                    className="py-1.5 rounded-lg bg-sky-300/[0.08] hover:bg-sky-300/[0.18] text-[11px] font-mono tabular-nums text-sky-100 transition-colors cursor-pointer"
                                  >
                                    {delta > 0 ? `+${delta / 1000}` : delta / 1000}s
                                  </button>
                                ))}
                              </div>
                              <p className="text-[10px] text-sky-200/45 leading-snug">
                                Or hover a lyric line below to snap sync immediately.
                              </p>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>

                    {/* Right Actions: Volume (hidden-bar swipe), Save, Card PNG, Upload, Copy, LRC */}
                    <div className="flex items-center justify-between sm:justify-end gap-1 border-t sm:border-t-0 border-sky-200/[0.08] pt-2.5 sm:pt-0 shrink-0">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setIsMuted((m) => !m)}
                          aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                          className="p-2 rounded-xl text-sky-200/65 hover:text-white hover:bg-sky-300/10 transition-colors cursor-pointer"
                        >
                          {isMuted || volume === 0 ? (
                            <VolumeX className="w-4 h-4" />
                          ) : (
                            <Volume2 className="w-4 h-4" />
                          )}
                        </button>
                        <div className="relative w-14 h-5 flex items-center">
                          <div className="w-full h-[2px] rounded-full bg-sky-200/15 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-sky-300"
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
                          className="p-2 rounded-xl text-sky-200/65 hover:text-white hover:bg-sky-300/10 transition-colors cursor-pointer"
                        >
                          <Heart
                            className="w-4 h-4"
                            fill={isFavorited ? '#38bdf8' : 'none'}
                            color={isFavorited ? '#38bdf8' : 'currentColor'}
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
                          className="p-2 rounded-xl text-sky-200/65 hover:text-white hover:bg-sky-300/10 transition-colors cursor-pointer"
                        >
                          <ImagePlus className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          aria-label="Sync local audio file"
                          title="Sync local audio file"
                          className="p-2 rounded-xl text-sky-200/65 hover:text-white hover:bg-sky-300/10 transition-colors cursor-pointer"
                        >
                          <Upload className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={handleCopyFullLyrics}
                          aria-label="Copy lyrics"
                          title="Copy lyrics"
                          className="p-2 rounded-xl text-sky-200/65 hover:text-white hover:bg-sky-300/10 transition-colors cursor-pointer"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadLrc}
                          aria-label="Download LRC"
                          title="Download .LRC"
                          className="p-2 rounded-xl text-sky-200/65 hover:text-white hover:bg-sky-300/10 transition-colors cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Hidden-bar swipeable timeline + compact timestamps */}
                  <div className="mt-3.5 pt-2.5 border-t border-sky-200/[0.07] flex items-center gap-3">
                    <span className="font-mono text-[11px] tabular-nums text-sky-200/55 w-10 shrink-0">
                      {formatTimeMs(currentMs)}
                    </span>
                    <div
                      className="relative flex-1 h-5 flex items-center cursor-pointer"
                      title="Swipe or tap anywhere to seek"
                    >
                      <div className="w-full h-[2px] rounded-full bg-sky-200/[0.15] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-sky-400 to-cyan-300 shadow-[0_0_10px_rgba(56,189,248,0.65)] transition-[width] duration-75"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={totalDurationMs}
                        step={100}
                        value={Math.min(currentMs, totalDurationMs)}
                        onChange={(e) => seekToMs(Number(e.target.value))}
                        aria-label="Seek timeline"
                        className="stage-scrubber absolute inset-0 w-full h-full"
                      />
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-sky-200/55 w-10 text-right shrink-0">
                      {formatTimeMs(totalDurationMs)}
                    </span>
                  </div>

                  {/* Optional local audio banner */}
                  {localAudioName && (
                    <div className="mt-3 flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-sky-400/10 border border-sky-300/20 text-xs">
                      <div className="flex items-center gap-2 min-w-0 text-sky-100">
                        <Music2 className="w-3.5 h-3.5 shrink-0 text-sky-400" />
                        <span className="truncate">{localAudioName}</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleRemoveLocalAudio}
                        className="p-1 rounded text-sky-200/60 hover:text-white cursor-pointer"
                        aria-label="Remove local audio file"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </section>

                {/* 2. BOTTOM HERO ANIMATED LYRIC CARD (Live Synced Lyrics Play Right Inside This Card) */}
                <section className="card-shimmer-ring p-[1px] rounded-[30px] bg-gradient-to-br from-sky-300/40 via-blue-500/22 to-cyan-300/35 shadow-[0_36px_100px_-18px_rgba(2,132,199,0.48)]">
                  <div className="relative rounded-[29px] bg-gradient-to-br from-[#071f3d]/88 via-[#051428]/90 to-[#030b18]/92 backdrop-blur-2xl overflow-hidden">
                    {/* Animated sky-blue breathing glow orbs inside the Lyric Card */}
                    <motion.div
                      aria-hidden="true"
                      animate={{
                        opacity: isPlaying ? [0.22, 0.36, 0.22] : 0.14,
                        scale: isPlaying ? [1, 1.12, 1] : 1,
                      }}
                      transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut' }}
                      className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full blur-[90px]"
                      style={{ backgroundColor: '#0ea5e9' }}
                    />
                    <motion.div
                      aria-hidden="true"
                      animate={{
                        opacity: isPlaying ? [0.18, 0.32, 0.18] : 0.12,
                        scale: isPlaying ? [1.05, 0.96, 1.05] : 1,
                      }}
                      transition={{ duration: 5.6, repeat: Infinity, ease: 'easeInOut' }}
                      className="pointer-events-none absolute -bottom-24 -right-20 w-72 h-72 rounded-full blur-[95px]"
                      style={{ backgroundColor: palette.accent || '#38bdf8' }}
                    />

                    {/* Card Top Bar */}
                    <div className="relative z-10 flex items-center justify-between gap-4 px-5 sm:px-7 pt-5 pb-3 border-b border-sky-200/[0.08]">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-28 shrink-0">
                          <FrequencyVisualizer
                            isPlaying={isPlaying}
                            palette={palette}
                            analyser={analyserNode}
                            bars={22}
                            className="h-6"
                          />
                        </div>
                        <span className="text-xs font-medium text-sky-200/75 whitespace-nowrap">
                          {isSynced ? 'Live Lyrics Card' : 'Auto-Scrolling Lyrics'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-xs text-sky-200/60 shrink-0">
                        <span className="hidden sm:inline font-medium text-sky-200/75">
                          Synax Music
                        </span>
                        <span className="hidden sm:inline" aria-hidden="true">·</span>
                        <span className="font-mono text-sky-300/90 font-semibold">
                          @synaxbotz
                        </span>
                      </div>
                    </div>

                    {/* Live Synced Lyrics Stage inside the Card */}
                    <div className="relative z-10">
                      <SyncedLyricsView
                        lines={lines}
                        activeIndex={activeIndex}
                        currentMs={effectiveMs}
                        isPlaying={isPlaying}
                        isSynced={isSynced}
                        palette={palette}
                        loopLineIndex={loopLineIndex}
                        onSeekToLine={(line) => {
                          seekToMs(Math.max(0, line.startMs - offsetMs));
                          if (!isPlaying) setIsPlaying(true);
                        }}
                        onQuoteLine={handleOpenCardFromLine}
                        onToggleLoopLine={(idx) => {
                          setLoopLineIndex((prev) => (prev === idx ? null : idx));
                          showToast(loopLineIndex === idx ? 'Line loop off' : 'Looping line');
                        }}
                        onAlignLine={(line) => {
                          const delta = Math.round(line.startMs - currentMs);
                          setOffsetMs(Math.max(-30000, Math.min(30000, delta)));
                          showToast(
                            `Synced (${delta >= 0 ? '+' : ''}${(delta / 1000).toFixed(2)}s)`
                          );
                        }}
                      />
                    </div>

                    {/* Card Bottom Identity Strip + Hairline Progress Glow */}
                    <div className="relative z-10 flex items-center justify-between px-5 sm:px-7 py-3.5 border-t border-sky-200/[0.08] text-[11px] text-sky-200/55">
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
                        className="inline-flex items-center gap-1.5 text-sky-300/85 hover:text-sky-200 font-medium transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <ImagePlus className="w-3.5 h-3.5" />
                        <span>Save card</span>
                      </button>
                    </div>

                    {/* Subtle glowing edge progress indicator along bottom of the card */}
                    <div
                      aria-hidden="true"
                      className="h-[2px] w-full bg-sky-200/[0.08] overflow-hidden"
                    >
                      <div
                        className="h-full bg-gradient-to-r from-sky-400 via-cyan-300 to-blue-400 shadow-[0_0_12px_rgba(56,189,248,0.8)] transition-[width] duration-100"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>
                </section>

                {/* Quiet hidden-scrollbar horizontal version switcher below the card */}
                {versionTracks.length > 1 && (
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
                    {versionTracks.slice(0, 8).map((track) => {
                      const active = track.id === currentTrack.id;
                      return (
                        <button
                          key={track.id}
                          type="button"
                          onClick={() => handleSelectTrack(track)}
                          className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer border ${
                            active
                              ? 'bg-sky-400/20 text-white border-sky-300/40 shadow-[0_4px_16px_rgba(56,189,248,0.2)]'
                              : 'bg-[#061529]/55 text-sky-100/65 border-sky-200/[0.08] hover:text-white hover:border-sky-300/25'
                          }`}
                        >
                          {track.title}
                          {track.duration > 0 && (
                            <span className="ml-2 font-mono text-[10px] text-sky-200/50 tabular-nums">
                              {formatTimeMs(track.duration * 1000)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            )}

            {/* DISCOVER SECTION */}
            {activeSection === 'discover' && (
              <motion.section
                key="discover"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                className="py-6 sm:py-10 max-w-4xl mx-auto w-full"
              >
                <div className="text-center max-w-2xl mx-auto">
                  <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white text-balance">
                    Play every lyric with <span className="text-sky-400">Synax Music</span>
                  </h1>
                  <p className="mt-3 text-sm sm:text-base text-sky-100/60 leading-relaxed">
                    Search any song or artist for exact duration-matched audio and synced lyrics
                    inside one animated glass card.
                  </p>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      setSearchOpen(true);
                      if (searchQuery.trim()) executeSearch(searchQuery.trim());
                    }}
                    className="mt-7 flex items-center gap-2 p-2 rounded-2xl bg-[#07182f]/75 border border-sky-300/20 backdrop-blur-xl shadow-[0_16px_45px_rgba(2,132,199,0.2)]"
                  >
                    <Search className="w-5 h-5 text-sky-300 ml-3 shrink-0" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Try Kesariya, Jhol, Tum Hi Ho..."
                      className="flex-1 bg-transparent text-white placeholder:text-sky-200/40 text-base py-2.5 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-xl bg-sky-400 text-[#030b18] text-sm font-semibold hover:bg-sky-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Search
                    </button>
                  </form>
                </div>

                <div className="mt-12">
                  <h2 className="font-display text-lg font-semibold text-white mb-4">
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
                        className="group p-4 rounded-2xl bg-[#07182f]/60 hover:bg-[#0a2342]/75 border border-sky-200/[0.1] hover:border-sky-300/30 text-left transition-all cursor-pointer flex items-start justify-between gap-3 backdrop-blur-md"
                      >
                        <div>
                          <div className="font-display text-lg font-semibold text-white">
                            {item.label}
                          </div>
                          <div className="text-xs text-sky-200/55 mt-0.5">{item.subtitle}</div>
                        </div>
                        <ArrowUpRight className="w-4 h-4 text-sky-300/60 group-hover:text-sky-200 transition-colors shrink-0 mt-1" />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-12 pt-8 border-t border-sky-200/[0.08]">
                  <h2 className="font-display text-lg font-semibold text-white mb-4">
                    Featured on Synax Music
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {FEATURED_TRACKS.map((track) => (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => handleSelectTrack(track, FEATURED_TRACKS)}
                        className="flex items-center gap-4 p-4 rounded-2xl bg-[#07182f]/60 hover:bg-[#0a2342]/75 border border-sky-200/[0.1] text-left transition-all cursor-pointer backdrop-blur-md"
                      >
                        <VinylArtwork
                          title={track.title}
                          artist={track.artist}
                          image={track.image}
                          palette={SKY_DEFAULT_PALETTE}
                          isPlaying={false}
                          compact
                        />
                        <div className="min-w-0 flex-1">
                          <div className="font-display text-base font-semibold text-white truncate">
                            {track.title}
                          </div>
                          <div className="text-xs text-sky-200/60 truncate mt-0.5">
                            {track.artist}
                          </div>
                          <div className="text-[11px] text-sky-300/70 mt-1">
                            {detectTrackScriptLabel(track)} · Synced ·{' '}
                            {formatTimeMs(track.duration * 1000)}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </motion.section>
            )}

            {/* LIBRARY SECTION */}
            {activeSection === 'library' && (
              <motion.section
                key="library"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                className="py-6 sm:py-10 max-w-4xl mx-auto w-full"
              >
                <div className="pb-5 border-b border-sky-200/[0.1]">
                  <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                    Library
                  </h1>
                  <p className="text-sm text-sky-200/60 mt-1.5">
                    Your saved tracks and recent searches, stored locally on this device.
                  </p>
                </div>

                {favorites.length === 0 ? (
                  <div className="py-16 text-center">
                    <Sparkles className="w-8 h-8 text-sky-400/70 mx-auto mb-3" strokeWidth={1.5} />
                    <p className="font-display text-xl text-white">No saved songs yet</p>
                    <p className="text-sm text-sky-200/55 mt-1.5">
                      Tap the heart icon inside the Lyric Card to save songs here.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveSection('player')}
                      className="mt-5 px-5 py-2.5 rounded-xl bg-sky-400 text-[#030b18] text-sm font-semibold hover:bg-sky-300 transition-colors cursor-pointer"
                    >
                      Back to Player
                    </button>
                  </div>
                ) : (
                  <div className="mt-5 divide-y divide-sky-200/[0.08]">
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
                            palette={SKY_DEFAULT_PALETTE}
                            isPlaying={false}
                            compact
                          />
                          <div className="min-w-0">
                            <div className="font-display text-base font-semibold text-white truncate group-hover:text-sky-300 transition-colors">
                              {track.title}
                            </div>
                            <div className="text-xs text-sky-200/55 truncate mt-0.5">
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
                          className="p-2 rounded-xl text-sky-200/45 hover:text-sky-200 hover:bg-sky-300/10 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {recentQueries.length > 0 && (
                  <div className="mt-10 pt-7 border-t border-sky-200/[0.08]">
                    <h2 className="font-display text-base font-semibold text-white mb-3.5">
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
                          className="px-3.5 py-2 rounded-xl bg-sky-300/[0.08] hover:bg-sky-300/[0.15] text-xs font-medium text-sky-100 transition-colors cursor-pointer"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </motion.section>
            )}
          </AnimatePresence>
        </main>

        {/* Quiet @synaxbotz Footer (zero platform branding) */}
        <footer className="relative z-10 border-t border-sky-200/[0.07] py-4 px-4 sm:px-7">
          <div className="mx-auto max-w-[1180px] flex flex-wrap items-center justify-between gap-2 text-xs text-sky-200/50">
            <span>
              <strong className="text-sky-300 font-semibold">Synax Music</strong> · by{' '}
              <span className="text-sky-200/85 font-medium">@synaxbotz</span>
            </span>
            <span>Space play · ↑↓ lines · / search</span>
          </div>
        </footer>

        {/* Command Search Overlay */}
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
          palette={palette}
          onExecuteSearch={executeSearch}
          onSelectTrack={handleSelectTrack}
        />

        {/* Lyric Card PNG Export Modal */}
        <LyricCardModal
          open={cardModalOpen}
          onClose={() => setCardModalOpen(false)}
          track={currentTrack}
          palette={palette}
          availableLines={lines}
          initialSelectedText={cardInitialLines}
        />

        {/* Toast Notification */}
        <AnimatePresence>
          {toast && (
            <motion.div
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#071c36]/95 border border-sky-300/25 backdrop-blur-md text-xs font-medium text-sky-50 shadow-2xl"
            >
              <Check className="w-3.5 h-3.5 text-sky-400" />
              <span>{toast}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
