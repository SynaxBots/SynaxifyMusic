import type { LyricsApiResponse, SongApiResponse, SongResult, Track } from '../src/types/lyrics.js';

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

const VERSION_TAGS = [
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
  'punjabi',
  'mashup',
  'cover',
  'flip',
];

function extractVersionTags(text: string): Set<string> {
  const lower = text.toLowerCase();
  const found = new Set<string>();
  for (const tag of VERSION_TAGS) {
    if (new RegExp(`\\b${tag}\\b`, 'i').test(lower)) {
      found.add(tag);
    }
  }
  return found;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

function artistMatches(candidateArtist: string, targetArtist: string): boolean {
  if (!targetArtist.trim()) return true;
  const candTokens = new Set(tokenize(candidateArtist));
  const targetTokens = tokenize(targetArtist);
  if (targetTokens.length === 0) return true;
  return targetTokens.some((t) => candTokens.has(t));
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
  let score = 0;
  const st = song.title.toLowerCase();
  const tt = targetTitle.toLowerCase().trim();
  if (tt) {
    if (st === tt) score += 65;
    else if (st.startsWith(tt)) score += 38;
    else if (st.includes(tt) || tt.includes(st)) score += 22;
  }

  const candTags = extractVersionTags(`${song.title} ${song.album}`);
  const targetTags = extractVersionTags(tt);
  for (const tag of candTags) {
    score += targetTags.has(tag) ? 30 : -60;
  }
  for (const tag of targetTags) {
    if (!candTags.has(tag)) score -= 45;
  }

  if (targetArtist.trim()) {
    if (artistMatches(song.artist, targetArtist)) {
      const candTok = new Set(tokenize(song.artist));
      const targTok = tokenize(targetArtist);
      const overlap = targTok.filter((t) => candTok.has(t)).length;
      score += 35 + Math.min(30, overlap * 10);
    } else {
      score -= 55;
    }
  }

  if (targetDuration > 0 && song.duration > 0 && !song.isPreview) {
    const diff = Math.abs(song.duration - targetDuration);
    if (diff <= 2) score += 85;
    else if (diff <= 5) score += 55;
    else if (diff <= 10) score += 22;
    else if (diff > 15) score -= 50;
  }

  if (!song.isPreview) score += 25;
  if (song.audioQuality === '320kbps') score += 8;
  return score;
}

function scoreLyricsQuality(track: Track, targetDuration = 0): number {
  let score = 0;
  const synced = track.lyrics.syncedLyrics || '';
  if (synced) {
    score += 100;
    const rawLines = synced
      .split(/\r?\n/)
      .map((l) => l.replace(/\[[^\]]+\]/g, '').trim())
      .filter(Boolean);
    if (rawLines.length > 0) {
      const avgWords =
        rawLines.reduce((acc, l) => acc + l.split(/\s+/).length, 0) / rawLines.length;
      if (avgWords >= 3.5) score += 45;
      else if (avgWords >= 2.5) score += 25;
      else if (avgWords < 1.8) score -= 35;
    }
  } else if (track.lyrics.plainLyrics) {
    score += 10;
  }

  if (targetDuration > 0 && track.duration > 0) {
    const diff = Math.abs(track.duration - targetDuration);
    if (diff <= 2) score += 75;
    else if (diff <= 5) score += 45;
    else if (diff > 15) score -= 40;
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
  const lowerTitle = title.toLowerCase();
  const lowerArtist = artist.toLowerCase();

  let best = artworks.find((a) => {
    const t = (a.trackName || '').toLowerCase();
    const ar = (a.artistName || '').toLowerCase();
    return (
      (t.includes(lowerTitle) || lowerTitle.includes(t)) &&
      (ar.includes(lowerArtist.split(/[,&]/)[0].trim()) || lowerArtist.includes(ar))
    );
  });

  if (!best) {
    best = artworks.find((a) => {
      const t = (a.trackName || '').toLowerCase();
      return t && (t.includes(lowerTitle) || lowerTitle.includes(t));
    });
  }
  if (!best && artworks.length > 0) best = artworks[0];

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

async function fetchLrclibLyrics(query: string): Promise<Track[]> {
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
    const dedupeKey = `${title.toLowerCase()}::${artist.toLowerCase()}::${Boolean(
      syncedLyrics
    )}::${plainLyrics.slice(0, 32)}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const duration = Number(row.duration) || 0;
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
    if (tracks.length >= 12) break;
  }

  tracks.sort((a, b) => scoreLyricsQuality(b) - scoreLyricsQuality(a));
  return tracks;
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
        (a, b) => scoreLyricsQuality(b, targetDuration) - scoreLyricsQuality(a, targetDuration)
      );
      const payload: LyricsApiResponse = { ok: true, source: 'synax', query: cleanQuery, tracks: synaxTracks };
      setBoundedCache(lyricsCache, cacheKey, payload);
      return payload;
    }
  }

  const fallbackTracks = await fetchLrclibLyrics(cleanQuery);
  if (targetDuration > 0) {
    fallbackTracks.sort(
      (a, b) => scoreLyricsQuality(b, targetDuration) - scoreLyricsQuality(a, targetDuration)
    );
  }
  const payload: LyricsApiResponse = { ok: true, source: 'lrclib', query: cleanQuery, tracks: fallbackTracks };
  if (fallbackTracks.length > 0) setBoundedCache(lyricsCache, cacheKey, payload);
  return payload;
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
  const combinedQuery = cleanArtist ? `${cleanQuery} ${cleanArtist.split(/[,&]/)[0].trim()}` : cleanQuery;

  let songs: SongResult[] = [];
  let source: SongApiResponse['source'] = 'jiosaavn';

  if (synaxApiKey) {
    const synaxSongs = await fetchSynaxSongs(cleanQuery, synaxApiKey);
    if (synaxSongs && synaxSongs.length > 0) {
      songs = synaxSongs;
      source = 'synax';
    }
  }

  if (songs.length === 0) {
    const saavnSongs = await fetchSaavnFallbackSongs(cleanQuery);
    if (saavnSongs.length > 0) {
      songs = saavnSongs;
      source = 'jiosaavn';
    }
  }

  if (songs.length > 0) {
    songs.sort(
      (a, b) =>
        scoreSongCandidate(b, cleanQuery, cleanArtist, targetDuration) -
        scoreSongCandidate(a, cleanQuery, cleanArtist, targetDuration)
    );
  }

  const topMatchesArtist =
    !cleanArtist || (songs.length > 0 && artistMatches(songs[0].artist, cleanArtist));

  if (songs.length === 0 || !topMatchesArtist) {
    const itunesRaw = await fetchItunesSongs(combinedQuery);
    const previews = normalizeItunesPreviewSongs(itunesRaw);
    previews.sort(
      (a, b) =>
        scoreSongCandidate(b, cleanQuery, cleanArtist, targetDuration) -
        scoreSongCandidate(a, cleanQuery, cleanArtist, targetDuration)
    );
    if (previews.length > 0 && (!cleanArtist || artistMatches(previews[0].artist, cleanArtist))) {
      const payload: SongApiResponse = {
        ok: true,
        source: 'itunes-preview',
        query: cleanQuery,
        songs: [...previews, ...songs].slice(0, 12),
      };
      setBoundedCache(songCache, cacheKey, payload);
      return payload;
    }
  }

  const payload: SongApiResponse = { ok: true, source, query: cleanQuery, songs };
  if (songs.length > 0) setBoundedCache(songCache, cacheKey, payload);
  return payload;
}
