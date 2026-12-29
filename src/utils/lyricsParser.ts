import type { LyricLine, Track } from '../types/lyrics';

export function sanitizeHttpsUrl(value: string | undefined | null): string {
  if (!value || typeof value !== 'string') return '';
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

export function hasRtlScript(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
}

export function detectTrackScriptLabel(track: Track): string {
  const sample = `${track.lyrics.plainLyrics || ''} ${track.lyrics.syncedLyrics || ''}`.slice(0, 400);
  if (hasRtlScript(sample)) return 'Urdu · Nastaliq';
  if (/[\u0900-\u097F]/.test(sample)) return 'Devanagari';
  if (/[\u0A00-\u0A7F]/.test(sample)) return 'Gurmukhi';
  if (/[\u3040-\u30FF\u4E00-\u9FFF]/.test(sample)) return 'CJK Script';
  if (/[\uAC00-\uD7AF]/.test(sample)) return 'Hangul';
  return 'Latin · Roman';
}

export function formatTimeMs(ms: number): string {
  const clamped = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatLrcTimestamp(ms: number): string {
  const clamped = Math.max(0, Math.floor(ms));
  const mins = Math.floor(clamped / 60000);
  const secs = Math.floor((clamped % 60000) / 1000);
  const centis = Math.floor((clamped % 1000) / 10);
  return `[${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${centis
    .toString()
    .padStart(2, '0')}]`;
}

function unquoteYamlString(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  ) {
    const inner = trimmed.slice(1, -1);
    return trimmed.startsWith("'") ? inner.replace(/''/g, "'") : inner.replace(/\\"/g, '"');
  }
  return trimmed;
}

export function parseLyricsFileYaml(yaml: string, fallbackDurationMs: number): LyricLine[] {
  if (!yaml) return [];
  const linesSectionIndex = yaml.indexOf('\nlines:');
  if (linesSectionIndex === -1) return [];

  let body = yaml.slice(linesSectionIndex + 7);
  const plainIdx = body.indexOf('\nplain:');
  if (plainIdx !== -1) body = body.slice(0, plainIdx);

  const rawRows = body.split(/\r?\n/);
  const parsed: LyricLine[] = [];
  let current: { text?: string; startMs?: number; endMs?: number } | null = null;

  const commit = () => {
    if (!current || typeof current.startMs !== 'number') return;
    const text = (current.text ?? '').trim();
    parsed.push({
      id: `yaml-${parsed.length}-${current.startMs}`,
      text,
      startMs: current.startMs,
      endMs: typeof current.endMs === 'number' ? current.endMs : current.startMs + 3500,
      isBreak: text.length === 0,
    });
  };

  for (const row of rawRows) {
    const trimmed = row.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('- text:')) {
      commit();
      current = { text: unquoteYamlString(trimmed.slice(7)) };
    } else if (current && trimmed.startsWith('text:')) {
      current.text = unquoteYamlString(trimmed.slice(5));
    } else if (current && trimmed.startsWith('start_ms:')) {
      const val = Number(trimmed.slice(9).trim());
      if (Number.isFinite(val)) current.startMs = val;
    } else if (current && trimmed.startsWith('end_ms:')) {
      const val = Number(trimmed.slice(7).trim());
      if (Number.isFinite(val)) current.endMs = val;
    }
  }
  commit();

  // Fill any missing end times from subsequent line
  for (let i = 0; i < parsed.length; i++) {
    const next = parsed[i + 1];
    if (next && parsed[i].endMs <= parsed[i].startMs) {
      parsed[i].endMs = next.startMs;
    } else if (!next && fallbackDurationMs > parsed[i].startMs && parsed[i].endMs <= parsed[i].startMs) {
      parsed[i].endMs = Math.min(fallbackDurationMs, parsed[i].startMs + 4000);
    }
  }

  return parsed.filter((line, idx, arr) => {
    if (!line.isBreak) return true;
    // Keep meaningful instrumental breaks (> 2s)
    const next = arr[idx + 1];
    if (!next) return false;
    return next.startMs - line.startMs > 2200;
  });
}

export function parseSyncedLrc(lrc: string, durationSec: number): LyricLine[] {
  if (!lrc) return [];
  const durationMs = Math.max(durationSec * 1000, 1000);
  const rawRows = lrc.split(/\r?\n/);
  const timestampRegex = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

  const temp: Array<{ startMs: number; text: string }> = [];

  for (const row of rawRows) {
    let match: RegExpExecArray | null;
    const timestamps: number[] = [];
    timestampRegex.lastIndex = 0;
    while ((match = timestampRegex.exec(row)) !== null) {
      const mins = Number(match[1]);
      const secs = Number(match[2]);
      const fracRaw = match[3] || '0';
      const fracMs =
        fracRaw.length === 1
          ? Number(fracRaw) * 100
          : fracRaw.length === 2
          ? Number(fracRaw) * 10
          : Number(fracRaw.slice(0, 3));
      timestamps.push(mins * 60000 + secs * 1000 + fracMs);
    }
    if (timestamps.length === 0) continue;
    const text = row.replace(timestampRegex, '').trim();
    for (const startMs of timestamps) {
      temp.push({ startMs, text });
    }
  }

  temp.sort((a, b) => a.startMs - b.startMs);

  const lines: LyricLine[] = temp.map((item, idx) => {
    const next = temp[idx + 1];
    const endMs = next
      ? Math.max(item.startMs + 600, next.startMs)
      : Math.max(item.startMs + 3500, durationMs);
    return {
      id: `lrc-${idx}-${item.startMs}`,
      text: item.text,
      startMs: item.startMs,
      endMs,
      isBreak: item.text.length === 0,
    };
  });

  return lines.filter((line, idx, arr) => {
    if (!line.isBreak) return true;
    const next = arr[idx + 1];
    if (!next) return false;
    return next.startMs - line.startMs > 2200;
  });
}

export function buildLyricTimeline(track: Track): { lines: LyricLine[]; isSynced: boolean } {
  const durationMs = Math.max((track.duration || track.lyrics.duration || 210) * 1000, 30000);

  if (track.lyrics.lyricsfile) {
    const fromYaml = parseLyricsFileYaml(track.lyrics.lyricsfile, durationMs);
    if (fromYaml.some((l) => !l.isBreak)) {
      return { lines: fromYaml, isSynced: true };
    }
  }

  if (track.lyrics.syncedLyrics) {
    const fromLrc = parseSyncedLrc(track.lyrics.syncedLyrics, durationMs / 1000);
    if (fromLrc.some((l) => !l.isBreak)) {
      return { lines: fromLrc, isSynced: true };
    }
  }

  // Fallback evenly timed lines from plainLyrics
  const rawLines = (track.lyrics.plainLyrics || '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (rawLines.length === 0) {
    return { lines: [], isSynced: false };
  }

  const perLine = durationMs / Math.max(rawLines.length, 1);
  return {
    isSynced: false,
    lines: rawLines.map((text, idx) => ({
      id: `plain-${idx}`,
      text,
      startMs: Math.round(idx * perLine),
      endMs: Math.round((idx + 1) * perLine),
      isBreak: false,
    })),
  };
}

export function splitPlainStanzas(plain: string): string[][] {
  if (!plain) return [];
  return plain
    .split(/\r?\n\s*\r?\n/)
    .map((block) =>
      block
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
    )
    .filter((stanza) => stanza.length > 0);
}

export function getActiveLineIndex(lines: LyricLine[], currentMs: number): number {
  if (lines.length === 0) return -1;
  let low = 0;
  let high = lines.length - 1;
  let best = -1;

  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lines[mid].startMs <= currentMs) {
      best = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return best;
}

export function buildLrcExport(track: Track, lines: LyricLine[]): string {
  const header = [
    `[ti:${track.title}]`,
    `[ar:${track.artist}]`,
    `[al:${track.album}]`,
    `[length:${formatTimeMs(track.duration * 1000)}]`,
    '',
  ];
  const body = lines.map((l) => `${formatLrcTimestamp(l.startMs)} ${l.text}`);
  return [...header, ...body].join('\n');
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}
