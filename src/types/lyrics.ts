export interface LyricLine {
  id: string;
  text: string;
  startMs: number;
  endMs: number;
  isBreak: boolean;
}

export interface TrackLyrics {
  id: number | string;
  name: string;
  trackName: string;
  artistName: string;
  albumName: string;
  duration: number;
  instrumental: boolean;
  hasWordSync: boolean;
  plainLyrics: string;
  syncedLyrics: string;
  lyricsfile?: string;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  image: string;
  thumbnail: string;
  uri: string;
  duration: number;
  audioUrl?: string;
  audioQuality?: string;
  audioSource?: 'synax' | 'jiosaavn' | 'itunes-preview' | 'local';
  isPreview?: boolean;
  language?: string;
  year?: string;
  lyrics: TrackLyrics;
}

export interface SongResult {
  id: string;
  title: string;
  artist: string;
  album: string;
  image: string;
  thumbnail: string;
  duration: number;
  audioUrl: string;
  audioQuality: string;
  audioSource: 'synax' | 'jiosaavn' | 'itunes-preview';
  isPreview: boolean;
  language?: string;
  year?: string;
  playCount?: string;
}

export interface LyricsApiResponse {
  ok: boolean;
  source: 'synax' | 'lrclib' | 'featured';
  query: string;
  tracks: Track[];
  error?: string;
}

export interface SongApiResponse {
  ok: boolean;
  source: 'synax' | 'jiosaavn' | 'itunes-preview';
  query: string;
  songs: SongResult[];
  error?: string;
}

export interface AlbumPalette {
  primary: string;
  secondary: string;
  accent: string;
  glow: string;
  isDark: boolean;
}

export type NavSection = 'player' | 'discover' | 'library';
