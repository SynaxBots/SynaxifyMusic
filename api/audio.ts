import type { Request, Response } from 'express';
import { Readable } from 'stream';
import { isAllowedAudioUrl } from '../server/musicService.js';

export default async function handler(req: Request, res: Response) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');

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
}
