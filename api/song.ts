import type { Request, Response } from 'express';
import { searchSongs } from '../server/musicService.js';

export default async function handler(req: Request, res: Response) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');

  const rawQuery = typeof req.query.query === 'string' ? req.query.query : '';
  const rawArtist = typeof req.query.artist === 'string' ? req.query.artist : '';
  const targetDuration = Number(req.query.duration) || 0;

  if (!rawQuery.trim()) {
    res.status(400).json({ ok: false, source: 'jiosaavn', query: '', songs: [], error: 'Missing query.' });
    return;
  }

  try {
    const payload = await searchSongs(rawQuery, rawArtist, targetDuration);
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    res.status(payload.ok ? 200 : 400).json(payload);
  } catch {
    res.status(502).json({
      ok: false,
      source: 'jiosaavn',
      query: rawQuery,
      songs: [],
      error: 'Could not reach the music streaming service right now.',
    });
  }
}
