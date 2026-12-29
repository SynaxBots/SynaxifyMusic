import type { SongResult } from '../types/lyrics.js';

export const VERSION_TAGS = [
  'lofi',
  'lo-fi',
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
  'bengali',
  'marathi',
  'gujarati',
  'punjabi',
  'mashup',
  'cover',
  'flip',
  'reprise',
  'reprised',
  'female',
  'male',
  'sad',
  'dj',
  'sped',
  'extended',
  'club',
  'edit',
  'duet',
  'piano',
  'guitar',
  'stripped',
  'orchestral',
  'symphony',
  'dubstep',
  'trap',
  'bootleg',
] as const;

const ARTIST_STOP_WORDS = new Set([
  'the',
  'and',
  'feat',
  'ft',
  'featuring',
  'with',
  'official',
  'music',
  'various',
  'artists',
  'artist',
  'original',
  'soundtrack',
  'ost',
  'movie',
  'film',
  'prod',
  'by',
  'aka',
  'vs',
]);

const TITLE_STOP_WORDS = new Set([
  'from',
  'feat',
  'ft',
  'featuring',
  'original',
  'motion',
  'picture',
  'soundtrack',
  'official',
  'audio',
  'video',
  'lyric',
  'lyrics',
  'song',
  'full',
  'hd',
  'mp3',
  'the',
  'a',
  'an',
  'in',
  'of',
  'to',
]);

export function tokenizeText(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

/**
 * Strip parenthetical soundtrack metadata like `(From "Brahmastra")` or `- Official Audio`
 * while keeping meaningful title words intact.
 */
export function normalizeCoreTitle(rawTitle: string): string {
  let cleaned = rawTitle
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&quot;|"/g, '')
    .replace(/\([^)]*\b(from|feat|ft|ost|original|motion|soundtrack|official|audio|video|lyric|lyrics|movie|film|theme)\b[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*\b(from|feat|ft|ost|original|motion|soundtrack|official|audio|video|lyric|lyrics|movie|film)\b[^\]]*\]/gi, ' ')
    .replace(/\s*[-–|]\s*(from|feat|ft|original motion|official|audio|lyric|lyrics)\b.*$/i, ' ')
    .replace(/\s*\(\s*\)\s*/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Also strip standalone trailing "from <album>" suffix
  cleaned = cleaned.replace(/\s+from\s+[a-z0-9\s]{2,35}$/i, '').trim();
  return cleaned;
}

export function extractVersionTags(text: string): Set<string> {
  const normalized = text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/lo[\s-]?fi/g, 'lofi')
    .replace(/slowed\s*(?:and|&|\+)?\s*reverb/g, 'slowed reverb')
    .replace(/sped\s*up/g, 'sped');

  const found = new Set<string>();
  for (const tag of VERSION_TAGS) {
    if (tag === 'lo-fi') continue;
    if (new RegExp(`\\b${tag}\\b`, 'i').test(normalized)) {
      found.add(tag);
    }
  }
  return found;
}

export function meaningfulArtistTokens(artist: string): string[] {
  return tokenizeText(artist).filter((w) => !ARTIST_STOP_WORDS.has(w));
}

export function meaningfulTitleTokens(title: string): string[] {
  const core = normalizeCoreTitle(title);
  const raw = tokenizeText(core).filter((w) => !TITLE_STOP_WORDS.has(w));
  return raw.length > 0 ? raw : tokenizeText(core);
}

export function artistMatches(candidateArtist: string, targetArtist: string): boolean {
  const targetTokens = meaningfulArtistTokens(targetArtist);
  if (targetTokens.length === 0) return true;
  const candTokens = new Set(meaningfulArtistTokens(candidateArtist));
  return targetTokens.some((t) => candTokens.has(t));
}

export function artistOverlapRatio(candidateArtist: string, targetArtist: string): number {
  const targetTokens = meaningfulArtistTokens(targetArtist);
  if (targetTokens.length === 0) return 1;
  const candTokens = new Set(meaningfulArtistTokens(candidateArtist));
  const hits = targetTokens.filter((t) => candTokens.has(t)).length;
  return hits / targetTokens.length;
}

export function versionTagsCompatible(
  candidateText: string,
  targetText: string
): boolean {
  const candTags = extractVersionTags(candidateText);
  const targetTags = extractVersionTags(targetText);
  if (candTags.size !== targetTags.size) return false;
  for (const tag of candTags) {
    if (!targetTags.has(tag)) return false;
  }
  return true;
}

export interface TitleSimilarity {
  exact: boolean;
  overlapRatio: number;
  score: number;
  compatible: boolean;
}

export function compareTitles(candidateTitle: string, targetTitle: string): TitleSimilarity {
  const cCore = normalizeCoreTitle(candidateTitle);
  const tCore = normalizeCoreTitle(targetTitle);
  if (!cCore || !tCore) {
    return { exact: false, overlapRatio: 0, score: 0, compatible: false };
  }

  // Strip version tags from core title words when checking word-by-word identity
  const stripTags = (tokens: string[]) =>
    tokens.filter((t) => !extractVersionTags(t).size);
  const cWords = stripTags(meaningfulTitleTokens(cCore));
  const tWords = stripTags(meaningfulTitleTokens(tCore));
  const cBase = cWords.join(' ');
  const tBase = tWords.join(' ');

  if (cCore === tCore || (cBase && cBase === tBase)) {
    return { exact: true, overlapRatio: 1, score: 90, compatible: true };
  }

  if (cWords.length === 0 || tWords.length === 0) {
    return { exact: false, overlapRatio: 0, score: 0, compatible: false };
  }

  const cSet = new Set(cWords);
  const tSet = new Set(tWords);
  const intersection = tWords.filter((w) => cSet.has(w)).length;
  const maxLen = Math.max(cSet.size, tSet.size);
  const jaccard = intersection / maxLen;
  const recall = intersection / tSet.size;
  const precision = intersection / cSet.size;

  // Allow e.g. "Kesariya" vs "Kesariya Tera" only when high overlap,
  // reject completely different titles that happen to share 1 generic word (e.g. "Dil" or "Tera").
  const compatible =
    (jaccard >= 0.65 && recall >= 0.75) ||
    (tSet.size >= 2 && recall === 1 && precision >= 0.6) ||
    (cSet.size >= 2 && precision === 1 && recall >= 0.7);

  let score = 0;
  if (compatible) {
    score = 50 + Math.round(jaccard * 32);
  } else if (cBase.startsWith(tBase) && tBase.length >= 5) {
    score = 18;
  } else {
    score = -80;
  }

  return {
    exact: false,
    overlapRatio: jaccard,
    score,
    compatible,
  };
}

/**
 * Score how strictly a candidate audio song matches a specific lyric track.
 * Returns null if rejected (wrong song, wrong version tag, wrong artist, or large duration gap).
 */
export function scoreStrictSongMatch(
  song: SongResult,
  targetTitle: string,
  targetArtist: string,
  targetDuration = 0
): number | null {
  if (!song.audioUrl) return null;

  // 1. Version tags MUST strictly match (never put Remix/Lofi/Acoustic/Kannada audio on original lyrics)
  const candVersionSource = `${song.title} ${song.album}`;
  if (!versionTagsCompatible(candVersionSource, targetTitle)) {
    return null;
  }

  // 2. Core title MUST genuinely match
  const titleSim = compareTitles(song.title, targetTitle);
  if (!titleSim.compatible) {
    return null;
  }

  // 3. Artist MUST match when targetArtist is supplied
  const hasArtist = meaningfulArtistTokens(targetArtist).length > 0;
  const artistRatio = hasArtist ? artistOverlapRatio(song.artist, targetArtist) : 1;
  if (hasArtist && artistRatio === 0) {
    return null;
  }

  // 4. For full (non-preview) streams, duration MUST be very close when known
  let durationScore = 0;
  if (!song.isPreview && targetDuration > 0 && song.duration > 0) {
    const diff = Math.abs(song.duration - targetDuration);
    if (diff > 12) {
      return null;
    }
    if (diff <= 1.5) durationScore = 100;
    else if (diff <= 3) durationScore = 82;
    else if (diff <= 5) durationScore = 62;
    else if (diff <= 8) durationScore = 36;
    else durationScore = 12;
  } else if (song.isPreview) {
    // Only allow 30s preview if exact/very strong title AND artist match
    if (!titleSim.exact && titleSim.overlapRatio < 0.8) return null;
    durationScore = -25;
  }

  let score = titleSim.score + durationScore + Math.round(artistRatio * 45);
  if (!song.isPreview) score += 35;
  if (song.audioQuality === '320kbps') score += 10;
  else if (song.audioQuality === '160kbps') score += 5;

  return score >= 85 ? score : null;
}

/**
 * Pick the single best STRICTLY matching audio stream for a lyric track,
 * or return null rather than playing another song's audio.
 */
export function pickStrictMatchingSong(
  targetTitle: string,
  targetArtist: string,
  songs: SongResult[],
  targetDuration = 0
): SongResult | null {
  let best: SongResult | null = null;
  let bestScore = -Infinity;

  for (const song of songs) {
    const score = scoreStrictSongMatch(song, targetTitle, targetArtist, targetDuration);
    if (score !== null && score > bestScore) {
      bestScore = score;
      best = song;
    }
  }
  return best;
}

/**
 * Score how well a lyrics track matches the user's search query.
 */
export function scoreLyricsRelevance(
  trackTitle: string,
  trackArtist: string,
  query: string
): number {
  const cleanQuery = query.trim();
  if (!cleanQuery) return 0;

  const qCore = normalizeCoreTitle(cleanQuery);
  const tCore = normalizeCoreTitle(trackTitle);
  const combined = `${tCore} ${meaningfulArtistTokens(trackArtist).join(' ')}`;

  const qTags = extractVersionTags(cleanQuery);
  const tTags = extractVersionTags(trackTitle);
  let score = 0;

  if (qCore && tCore === qCore) {
    score += 180;
  } else {
    const qTokens = meaningfulTitleTokens(qCore);
    if (qTokens.length > 0) {
      const cTokens = new Set(tokenizeText(combined));
      const tTokens = new Set(meaningfulTitleTokens(tCore));
      const allHits = qTokens.filter((tok) => cTokens.has(tok)).length;
      const titleHits = qTokens.filter((tok) => tTokens.has(tok)).length;

      if (titleHits === qTokens.length) score += 140;
      else if (allHits === qTokens.length) score += 110;
      else if (titleHits > 0) score += Math.round((titleHits / qTokens.length) * 80);
      else if (allHits > 0) score += Math.round((allHits / qTokens.length) * 45);
      else score -= 120;
    }
  }

  // Prefer original version when user didn't ask for remix/lofi/acoustic/etc.
  for (const tag of tTags) {
    score += qTags.has(tag) ? 35 : -30;
  }
  for (const tag of qTags) {
    if (!tTags.has(tag)) score -= 45;
  }

  return score;
}
