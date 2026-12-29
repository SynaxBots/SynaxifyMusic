import type { LyricsApiResponse, SongApiResponse, SongResult, Track } from '../src/types/lyrics.js';
import {
  artistMatches,
  compareTitles,
  meaningfulArtistTokens,
  pickStrictMatchingSong,
  scoreLyricsRelevance,
  scoreStrictSongMatch,
  versionTagsCompatible,
} from '../src/utils/trackMatcher.js';

const SYNAX_LYRICS_BASE_URL = 'https://all-downloader-by.synaxbots.workers.dev/lyrics';
const SYNAX_SONG_BASE_URL = 'https://all-downloader-by.synaxbots.workers.dev/song';
const ALLOWED_SYNAX_HOSTS = new Set(['all-downloader-by.synaxbots.workers.dev']);
export const ALLOWED_AUDIO_HOSTS = new Set([
  'aac.saavncdn.com',
  'audio-ssl.itunes.apple.com',
]);

interface CacheEntry<T> {
  expiresAt: number;
  payload: T;
}

const lyricsCache = new Map<string, CacheEntry<LyricsApiResponse>>();
const songCache = new Map<string, CacheEntry<SongApiResponse>>();
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 120;

function setBoundedCache<T>(map: Map<string, CacheEntry<T>>, key: string, payload: T) {
  if (map.size >= MAX_CACHE_ENTRIES) {
    const firstKey = map.keys().next().value;
    if (firstKey) map.delete(firstKey);
  }
  map.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, payload });
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_m, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 0 && n < 65536 ? String.fromCharCode(n) : '';
    });
}

export function sanitizeHttpsUrl(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

export function isAllowedAudioUrl(value: string): URL | null {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:') return null;
    if (!ALLOWED_AUDIO_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    return parsed;
  } catch {
    return null;
  }
}

function getSafeSynaxUrl(envVar: string, fallback: string): string {
  const configured = process.env[envVar]?.trim();
  if (!configured) return fallback;
  try {
    const parsed = new URL(configured);
    if (parsed.protocol === 'https:' && ALLOWED_SYNAX_HOSTS.has(parsed.hostname)) {
      return parsed.toString();
    }
    return fallback;
  } catch {
    return fallback;
  }
}

async function fetchWithTimeout(
  url: string,
  timeoutMs = 10000,
  extraHeaders?: Record<string, string>,
  redirect: 'follow' | 'manual' = 'follow'
): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      redirect,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'SynaxMusic/1.0',
        ...extraHeaders,
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

function getPrimaryArtist(artist: string): string {
  return artist.split(/[,&|/]|feat\.?|ft\.?/i)[0]?.trim() || '';
}

function pickBestMediaLink(
  list: unknown,
  preferredQualities: string[]
): { url: string; quality: string } {
  if (!Array.isArray(list)) return { url: '', quality: '' };
  const normalized = list
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const item = entry as Record<string, unknown>;
      const rawUrl = sanitizeHttpsUrl(item.link ?? item.url);
      if (!rawUrl) return null;
      return { url: rawUrl, quality: String(item.quality || '') };
    })
    .filter((x): x is { url: string; quality: string } => Boolean(x));

  for (const pref of preferredQualities) {
    const found = normalized.find((n) => n.quality.toLowerCase() === pref.toLowerCase());
    if (found) return found;
  }
  return normalized[normalized.length - 1] ?? { url: '', quality: '' };
}

function normalizeSaavnSongList(
  rawResults: unknown[],
  source: 'synax' | 'jiosaavn'
): SongResult[] {
  const out: SongResult[] = [];
  for (const raw of rawResults) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const bestAudio = pickBestMediaLink(item.downloadUrl, [
      '320kbps',
      '160kbps',
      '96kbps',
      '48kbps',
      '12kbps',
    ]);
    if (!bestAudio.url || !isAllowedAudioUrl(bestAudio.url)) continue;

    const bestImage = pickBestMediaLink(item.image, ['500x500', '150x150', '50x50']);
    const thumbImage = pickBestMediaLink(item.image, ['150x150', '50x50', '500x500']);

    let artist = '';
    if (typeof item.primaryArtists === 'string' && item.primaryArtists.trim()) {
      artist = item.primaryArtists.trim();
    } else if (
      item.artists &&
      typeof item.artists === 'object' &&
      Array.isArray((item.artists as Record<string, unknown>).primary)
    ) {
      artist = ((item.artists as Record<string, unknown>).primary as Array<Record<string, unknown>>)
        .map((a) => String(a?.name || '').trim())
        .filter(Boolean)
        .join(', ');
    }

    const albumObj = (item.album ?? {}) as Record<string, unknown>;
    const title = decodeHtmlEntities(String(item.name || item.title || 'Untitled').trim());
    const album = decodeHtmlEntities(String(albumObj.name || title).trim());
    const duration = Number(item.duration) || 0;

    out.push({
      id: `${source}-${String(item.id ?? out.length)}`,
      title,
      artist: decodeHtmlEntities(artist || 'Unknown Artist'),
      album,
      image: bestImage.url,
      thumbnail: thumbImage.url || bestImage.url,
      duration,
      audioUrl: bestAudio.url,
      audioQuality: bestAudio.quality || '160kbps',
      audioSource: source,
      isPreview: false,
      language: typeof item.language === 'string' ? item.language : undefined,
      year:
        typeof item.year === 'string' || typeof item.year === 'number'
          ? String(item.year)
          : undefined,
      playCount: item.playCount !== undefined ? String(item.playCount) : undefined,
    });
  }
  return out;
}

function scoreSongCandidate(
  song: SongResult,
  targetTitle: string,
  targetArtist: string,
  targetDuration = 0
): number {
  const strict = scoreStrictSongMatch(song, targetTitle, targetArtist, targetDuration);
  if (strict !== null) return 1000 + strict;

  // Fallback ranking score for search results display when no exact lyric duration is given
  let score = 0;
  const titleSim = compareTitles(song.title, targetTitle);
  score += titleSim.score;
  if (!versionTagsCompatible(`${song.title} ${song.album}`, targetTitle)) {
    score -= 120;
  }
  if (meaningfulArtistTokens(targetArtist).length > 0) {
    score += artistMatches(song.artist, targetArtist) ? 55 : -110;
  }
  if (targetDuration > 0 && song.duration > 0 && !song.isPreview) {
    const diff = Math.abs(song.duration - targetDuration);
    if (diff <= 3) score += 75;
    else if (diff <= 8) score += 35;
    else if (diff > 12) score -= 140;
  }
  if (!song.isPreview) score += 20;
  if (song.audioQuality === '320kbps') score += 8;
  return score;
}

function scoreLyricsQuality(track: Track, query = '', targetDuration = 0): number {
  let score = query ? scoreLyricsRelevance(track.title, track.artist, query) : 0;
  const synced = track.lyrics.syncedLyrics || '';
  if (synced) {
    score += 75;
    const rawLines = synced
      .split(/\r?\n/)
      .map((l) => l.replace(/\[[^\]]+\]/g, '').trim())
      .filter(Boolean);
    if (rawLines.length >= 6) {
      const avgWords =
        rawLines.reduce((acc, l) => acc + l.split(/\s+/).length, 0) / rawLines.length;
      if (avgWords >= 3.2) score += 30;
      else if (avgWords >= 2.2) score += 16;
      else if (avgWords < 1.6) score -= 28;
    } else if (rawLines.length < 3) {
      score -= 40;
    }
  } else if (track.lyrics.plainLyrics) {
    score += 8;
  }

  if (targetDuration > 0 && track.duration > 0) {
    const diff = Math.abs(track.duration - targetDuration);
    if (diff <= 2) score += 85;
    else if (diff <= 5) score += 55;
    else if (diff <= 10) score += 20;
    else if (diff > 12) score -= 90;
  }

  // Strongly prefer tracks verified against real catalog artwork + artist metadata
  // so obscure unrelated same-title uploads never hijack the top slot
  if (track.image) {
    score += 65;
  }
  return score;
}

interface ItunesResult {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
  releaseDate?: string;
}

async function fetchItunesSongs(query: string): Promise<ItunesResult[]> {
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&limit=8`;
    const res = await fetchWithTimeout(url, 6000);
    if (!res.ok) return [];
    const json = (await res.json()) as { results?: ItunesResult[] };
    return Array.isArray(json.results) ? json.results : [];
  } catch {
    return [];
  }
}

function normalizeItunesPreviewSongs(rows: ItunesResult[]): SongResult[] {
  const out: SongResult[] = [];
  for (const row of rows) {
    const rawPreview = sanitizeHttpsUrl(row.previewUrl);
    if (!rawPreview || !isAllowedAudioUrl(rawPreview)) continue;
    const artBase = sanitizeHttpsUrl(row.artworkUrl100);
    const image = artBase ? artBase.replace('100x100bb', '600x600bb') : '';
    out.push({
      id: `itunes-${row.trackId ?? out.length}`,
      title: String(row.trackName || 'Untitled').trim(),
      artist: String(row.artistName || 'Unknown Artist').trim(),
      album: String(row.collectionName || row.trackName || '').trim(),
      image,
      thumbnail: artBase,
      duration: row.trackTimeMillis ? Math.round(row.trackTimeMillis / 1000) : 30,
      audioUrl: rawPreview,
      audioQuality: '30s preview',
      audioSource: 'itunes-preview',
      isPreview: true,
      year: typeof row.releaseDate === 'string' ? row.releaseDate.slice(0, 4) : undefined,
    });
  }
  return out;
}

function matchArtwork(
  title: string,
  artist: string,
  artworks: ItunesResult[]
): { image: string; thumbnail: string; uri: string } {
  const best = artworks.find((a) => {
    const t = a.trackName || '';
    const ar = a.artistName || '';
    return compareTitles(t, title).compatible && artistMatches(ar, artist);
  });

  const baseArt = sanitizeHttpsUrl(best?.artworkUrl100);
  return {
    image: baseArt ? baseArt.replace('100x100bb', '600x600bb') : '',
    thumbnail: baseArt || '',
    uri: best?.trackId ? `itunes:${best.trackId}` : '',
  };
}

function normalizeSynaxLyricsTracks(rawData: unknown[]): Track[] {
  const normalized: Track[] = [];
  for (let i = 0; i < rawData.length; i++) {
    const item = rawData[i] as Record<string, unknown> | null;
    if (!item || typeof item !== 'object') continue;
    const lyrics = (item.lyrics ?? {}) as Record<string, unknown>;
    const title = String(item.title || lyrics.trackName || lyrics.name || 'Untitled').trim();
    const artist = String(item.artist || lyrics.artistName || 'Unknown Artist').trim();
    const album = String(lyrics.albumName || title).trim();
    const duration = Number(lyrics.duration) || 0;
    const uri = typeof item.uri === 'string' ? item.uri : '';
    const lyricsId = lyrics.id ?? `${title}-${artist}-${i}`;
    const image = sanitizeHttpsUrl(item.image);
    const thumbnail = sanitizeHttpsUrl(item.thumbnail) || image;
    const syncedLyrics = typeof lyrics.syncedLyrics === 'string' ? lyrics.syncedLyrics : '';
    const plainLyrics = typeof lyrics.plainLyrics === 'string' ? lyrics.plainLyrics : '';
    if (!syncedLyrics && !plainLyrics) continue;

    normalized.push({
      id: `${String(lyricsId)}-${uri || i}`,
      title,
      artist,
      album,
      image,
      thumbnail,
      uri,
      duration,
      lyrics: {
        id: typeof lyrics.id === 'number' || typeof lyrics.id === 'string' ? lyrics.id : `${i}`,
        name: String(lyrics.name || title),
        trackName: String(lyrics.trackName || title),
        artistName: String(lyrics.artistName || artist),
        albumName: album,
        duration,
        instrumental: Boolean(lyrics.instrumental),
        hasWordSync: Boolean(lyrics.hasWordSync),
        plainLyrics,
        syncedLyrics,
        lyricsfile: typeof lyrics.lyricsfile === 'string' ? lyrics.lyricsfile : undefined,
      },
    });
  }
  return normalized;
}

async function fetchSynaxLyrics(query: string, apiKey: string): Promise<Track[] | null> {
  try {
    const endpoint = new URL(getSafeSynaxUrl('SYNAX_API_BASE_URL', SYNAX_LYRICS_BASE_URL));
    endpoint.searchParams.set('api_key', apiKey);
    endpoint.searchParams.set('query', query);
    const res = await fetchWithTimeout(endpoint.toString(), 9000);
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: unknown };
    if (!Array.isArray(json.data) || json.data.length === 0) return null;
    const tracks = normalizeSynaxLyricsTracks(json.data);
    return tracks.length > 0 ? tracks : null;
  } catch {
    return null;
  }
}

async function fetchSynaxSongs(query: string, apiKey: string): Promise<SongResult[] | null> {
  try {
    const endpoint = new URL(getSafeSynaxUrl('SYNAX_SONG_API_BASE_URL', SYNAX_SONG_BASE_URL));
    endpoint.searchParams.set('api_key', apiKey);
    endpoint.searchParams.set('song', query);
    const res = await fetchWithTimeout(endpoint.toString(), 9000);
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: { results?: unknown } };
    const results = json?.data?.results;
    if (!Array.isArray(results) || results.length === 0) return null;
    const normalized = normalizeSaavnSongList(results, 'synax');
    return normalized.length > 0 ? normalized : null;
  } catch {
    return null;
  }
}

async function fetchSaavnFallbackSongs(query: string): Promise<SongResult[]> {
  try {
    const url = `https://saavn.sumit.co/api/search/songs?query=${encodeURIComponent(query)}&limit=10`;
    const res = await fetchWithTimeout(url, 8000);
    if (!res.ok) return [];
    const json = (await res.json()) as { data?: { results?: unknown } };
    const results = json?.data?.results;
    if (!Array.isArray(results)) return [];
    return normalizeSaavnSongList(results, 'jiosaavn');
  } catch {
    return [];
  }
}

async function fetchLrclibLyrics(query: string, targetDuration = 0): Promise<Track[]> {
  const [lrclibRes, artworks] = await Promise.all([
    fetchWithTimeout(`https://lrclib.net/api/search?q=${encodeURIComponent(query)}`, 9000),
    fetchItunesSongs(query),
  ]);
  if (!lrclibRes.ok) throw new Error('Upstream lyrics catalog unavailable');

  const rows = (await lrclibRes.json()) as Array<Record<string, unknown>>;
  if (!Array.isArray(rows)) return [];

  const tracks: Track[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const syncedLyrics = typeof row.syncedLyrics === 'string' ? row.syncedLyrics : '';
    const plainLyrics = typeof row.plainLyrics === 'string' ? row.plainLyrics : '';
    if (!syncedLyrics && !plainLyrics) continue;

    const title = String(row.trackName || row.name || 'Untitled').trim();
    const artist = String(row.artistName || 'Unknown Artist').trim();
    const album = String(row.albumName || title).trim();
    const duration = Number(row.duration) || 0;
    const dedupeKey = `${title.toLowerCase()}::${artist.toLowerCase()}::${Math.round(
      duration / 2
    )}::${Boolean(syncedLyrics)}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const art = matchArtwork(title, artist, artworks);

    tracks.push({
      id: `lrc-${String(row.id ?? tracks.length)}`,
      title,
      artist,
      album,
      image: art.image,
      thumbnail: art.thumbnail,
      uri: art.uri,
      duration,
      lyrics: {
        id: typeof row.id === 'number' || typeof row.id === 'string' ? row.id : tracks.length,
        name: title,
        trackName: title,
        artistName: artist,
        albumName: album,
        duration,
        instrumental: Boolean(row.instrumental),
        hasWordSync: false,
        plainLyrics,
        syncedLyrics,
      },
    });
  }

  tracks.sort(
    (a, b) =>
      scoreLyricsQuality(b, query, targetDuration) -
      scoreLyricsQuality(a, query, targetDuration)
  );
  return tracks.slice(0, 12);
}

export async function searchLyrics(query: string, targetDuration = 0): Promise<LyricsApiResponse> {
  const cleanQuery = query.trim().replace(/\s+/g, ' ').slice(0, 120);
  if (!cleanQuery) {
    return { ok: false, source: 'lrclib', query: '', tracks: [], error: 'Please enter a song title or artist name.' };
  }

  const cacheKey = `${cleanQuery.toLowerCase()}::${targetDuration > 0 ? Math.round(targetDuration) : 0}`;
  const cached = lyricsCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.payload;

  const synaxApiKey = process.env.SYNAX_API_KEY?.trim() || '';
  if (synaxApiKey) {
    const synaxTracks = await fetchSynaxLyrics(cleanQuery, synaxApiKey);
    if (synaxTracks && synaxTracks.length > 0) {
      synaxTracks.sort(
        (a, b) =>
          scoreLyricsQuality(b, cleanQuery, targetDuration) -
          scoreLyricsQuality(a, cleanQuery, targetDuration)
      );
      const payload: LyricsApiResponse = {
        ok: true,
        source: 'synax',
        query: cleanQuery,
        tracks: synaxTracks.slice(0, 12),
      };
      setBoundedCache(lyricsCache, cacheKey, payload);
      return payload;
    }
  }

  const fallbackTracks = await fetchLrclibLyrics(cleanQuery, targetDuration);
  const payload: LyricsApiResponse = { ok: true, source: 'lrclib', query: cleanQuery, tracks: fallbackTracks };
  if (fallbackTracks.length > 0) setBoundedCache(lyricsCache, cacheKey, payload);
  return payload;
}

function dedupeSongs(list: SongResult[]): SongResult[] {
  const seen = new Set<string>();
  const out: SongResult[] = [];
  for (const s of list) {
    const key = `${s.audioUrl}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}

export async function searchSongs(
  query: string,
  targetArtist = '',
  targetDuration = 0
): Promise<SongApiResponse> {
  const cleanQuery = query.trim().replace(/\s+/g, ' ').slice(0, 120);
  const cleanArtist = targetArtist.trim().replace(/\s+/g, ' ').slice(0, 120);
  if (!cleanQuery) {
    return { ok: false, source: 'jiosaavn', query: '', songs: [], error: 'Please enter a song name to stream.' };
  }

  const cacheKey = `${cleanQuery.toLowerCase()}::${cleanArtist.toLowerCase()}::${
    targetDuration > 0 ? Math.round(targetDuration) : 0
  }`;
  const cached = songCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.payload;

  const synaxApiKey = process.env.SYNAX_API_KEY?.trim() || '';
  const primaryArtist = getPrimaryArtist(cleanArtist);
  const combinedQuery = primaryArtist ? `${cleanQuery} ${primaryArtist}` : cleanQuery;

  let songs: SongResult[] = [];
  let source: SongApiResponse['source'] = 'jiosaavn';

  // Prefer searching with title + primary artist when we know the artist to avoid wrong same-title songs
  if (synaxApiKey) {
    const synaxPrimary = await fetchSynaxSongs(combinedQuery, synaxApiKey);
    if (synaxPrimary && synaxPrimary.length > 0) {
      songs = synaxPrimary;
      source = 'synax';
    }
    if (
      combinedQuery !== cleanQuery &&
      !pickStrictMatchingSong(cleanQuery, cleanArtist, songs, targetDuration)
    ) {
      const synaxTitleOnly = await fetchSynaxSongs(cleanQuery, synaxApiKey);
      if (synaxTitleOnly && synaxTitleOnly.length > 0) {
        songs = dedupeSongs([...songs, ...synaxTitleOnly]);
        source = 'synax';
      }
    }
  }

  if (!pickStrictMatchingSong(cleanQuery, cleanArtist, songs, targetDuration)) {
    const saavnPrimary = await fetchSaavnFallbackSongs(combinedQuery);
    if (saavnPrimary.length > 0) {
      songs = dedupeSongs([...songs, ...saavnPrimary]);
      if (source !== 'synax') source = 'jiosaavn';
    }
  }

  if (
    combinedQuery !== cleanQuery &&
    !pickStrictMatchingSong(cleanQuery, cleanArtist, songs, targetDuration)
  ) {
    const saavnTitleOnly = await fetchSaavnFallbackSongs(cleanQuery);
    if (saavnTitleOnly.length > 0) {
      songs = dedupeSongs([...songs, ...saavnTitleOnly]);
      if (source !== 'synax') source = 'jiosaavn';
    }
  }

  songs.sort(
    (a, b) =>
      scoreSongCandidate(b, cleanQuery, cleanArtist, targetDuration) -
      scoreSongCandidate(a, cleanQuery, cleanArtist, targetDuration)
  );

  // Only fall back to 30s iTunes preview when no strict full-length audio match exists
  const strictFullMatch = pickStrictMatchingSong(
    cleanQuery,
    cleanArtist,
    songs.filter((s) => !s.isPreview),
    targetDuration
  );

  if (!strictFullMatch) {
    const itunesRaw = await fetchItunesSongs(combinedQuery);
    const previews = normalizeItunesPreviewSongs(itunesRaw);
    const strictPreview = pickStrictMatchingSong(
      cleanQuery,
      cleanArtist,
      previews,
      targetDuration
    );
    if (strictPreview) {
      const merged = dedupeSongs([strictPreview, ...previews, ...songs]);
      merged.sort(
        (a, b) =>
          scoreSongCandidate(b, cleanQuery, cleanArtist, targetDuration) -
          scoreSongCandidate(a, cleanQuery, cleanArtist, targetDuration)
      );
      const payload: SongApiResponse = {
        ok: true,
        source: songs.length > 0 ? source : 'itunes-preview',
        query: cleanQuery,
        songs: merged.slice(0, 12),
      };
      setBoundedCache(songCache, cacheKey, payload);
      return payload;
    }
  }

  const payload: SongApiResponse = {
    ok: true,
    source,
    query: cleanQuery,
    songs: songs.slice(0, 12),
  };
  if (songs.length > 0) setBoundedCache(songCache, cacheKey, payload);
  return payload;
}
