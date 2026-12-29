import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { fileURLToPath } from 'url';
import { isAllowedAudioUrl, searchLyrics, searchSongs } from './server/musicService.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  app.get('/api/lyrics', async (req: Request, res: Response) => {
    const rawQuery = typeof req.query.query === 'string' ? req.query.query : '';
    const targetDuration = Number(req.query.duration) || 0;
    if (!rawQuery.trim()) {
      res.status(400).json({ ok: false, source: 'lrclib', query: '', tracks: [], error: 'Please enter a song title or artist name.' });
      return;
    }
    try {
      const payload = await searchLyrics(rawQuery, targetDuration);
      res.json(payload);
    } catch {
      res.status(502).json({ ok: false, source: 'lrclib', query: rawQuery, tracks: [], error: 'Could not reach the lyrics service right now.' });
    }
  });

  app.get('/api/song', async (req: Request, res: Response) => {
    const rawQuery = typeof req.query.query === 'string' ? req.query.query : '';
    const rawArtist = typeof req.query.artist === 'string' ? req.query.artist : '';
    const targetDuration = Number(req.query.duration) || 0;
    if (!rawQuery.trim()) {
      res.status(400).json({ ok: false, source: 'jiosaavn', query: '', songs: [], error: 'Please enter a song name to stream.' });
      return;
    }
    try {
      const payload = await searchSongs(rawQuery, rawArtist, targetDuration);
      res.json(payload);
    } catch {
      res.status(502).json({ ok: false, source: 'jiosaavn', query: rawQuery, songs: [], error: 'Could not reach the music streaming service right now.' });
    }
  });

  app.get('/api/audio', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const parsedUrl = isAllowedAudioUrl(rawUrl);
    if (!parsedUrl) {
      res.status(400).json({ ok: false, error: 'Unsupported audio stream source.' });
      return;
    }

    const forwardHeaders: Record<string, string> = { Accept: '*/*' };
    const rangeHeader = req.headers.range;
    if (typeof rangeHeader === 'string' && /^bytes=\d*-\d*$/.test(rangeHeader)) {
      forwardHeaders.Range = rangeHeader;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    req.on('close', () => controller.abort());

    try {
      let targetUrl = parsedUrl.toString();
      let upstream = await fetch(targetUrl, {
        headers: forwardHeaders,
        redirect: 'manual',
        signal: controller.signal,
      });

      if (upstream.status >= 300 && upstream.status < 400) {
        const loc = upstream.headers.get('location');
        if (!loc) {
          res.status(502).end();
          return;
        }
        const redirected = isAllowedAudioUrl(new URL(loc, targetUrl).toString());
        if (!redirected) {
          res.status(403).end();
          return;
        }
        targetUrl = redirected.toString();
        upstream = await fetch(targetUrl, {
          headers: forwardHeaders,
          redirect: 'manual',
          signal: controller.signal,
        });
      }

      clearTimeout(timer);
      if (!upstream.ok && upstream.status !== 206) {
        res.status(upstream.status === 404 ? 404 : 502).end();
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'audio/mp4';
      const contentLength = upstream.headers.get('content-length');
      const contentRange = upstream.headers.get('content-range');
      const acceptRanges = upstream.headers.get('accept-ranges') || 'bytes';

      res.status(upstream.status);
      res.setHeader(
        'Content-Type',
        contentType.includes('audio') || contentType.includes('mp4') ? contentType : 'audio/mp4'
      );
      res.setHeader('Accept-Ranges', acceptRanges);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      if (contentLength) res.setHeader('Content-Length', contentLength);
      if (contentRange) res.setHeader('Content-Range', contentRange);

      if (!upstream.body) {
        res.end();
        return;
      }

      const nodeStream = Readable.fromWeb(
        upstream.body as unknown as import('stream/web').ReadableStream
      );
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(502);
        res.end();
      });
      nodeStream.pipe(res);
    } catch {
      clearTimeout(timer);
      if (!res.headersSent) {
        res.status(502).json({ ok: false, error: 'Audio stream interrupted.' });
      } else {
        res.end();
      }
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Synax Music running on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start Synax Music server:', err);
  process.exit(1);
});
