import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Download, X } from 'lucide-react';
import type { AlbumPalette, LyricLine, Track } from '../types/lyrics';
import { hasRtlScript, sanitizeHttpsUrl } from '../utils/lyricsParser';

type CardThemeId = 'sky' | 'ocean' | 'frost' | 'midnight';

interface CardTheme {
  id: CardThemeId;
  label: string;
  bg: (p: AlbumPalette) => string;
  text: string;
  muted: string;
  border: string;
}

const CARD_THEMES: CardTheme[] = [
  {
    id: 'sky',
    label: 'Sky Pulse',
    bg: () => 'linear-gradient(145deg, #0c4a6e 0%, #075985 42%, #030b18 100%)',
    text: '#f0f9ff',
    muted: 'rgba(186,230,253,0.72)',
    border: 'rgba(125,211,252,0.28)',
  },
  {
    id: 'ocean',
    label: 'Album Blue',
    bg: (p) => `linear-gradient(145deg, ${p.primary} 0%, ${p.secondary} 58%, #020814 100%)`,
    text: '#f0f9ff',
    muted: 'rgba(224,242,254,0.68)',
    border: 'rgba(125,211,252,0.22)',
  },
  {
    id: 'frost',
    label: 'Ice Paper',
    bg: () => 'linear-gradient(160deg, #f0f9ff 0%, #dbeafe 100%)',
    text: '#082f49',
    muted: 'rgba(8,47,73,0.6)',
    border: 'rgba(2,132,199,0.22)',
  },
  {
    id: 'midnight',
    label: 'Deep Night',
    bg: () => 'linear-gradient(160deg, #0a1930 0%, #040d1f 65%, #010409 100%)',
    text: '#f8fafc',
    muted: 'rgba(148,163,184,0.74)',
    border: 'rgba(56,189,248,0.18)',
  },
];

interface LyricCardModalProps {
  open: boolean;
  onClose: () => void;
  track: Track;
  palette: AlbumPalette;
  availableLines: LyricLine[];
  initialSelectedText: string[];
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function LyricCardModal({
  open,
  onClose,
  track,
  palette,
  availableLines,
  initialSelectedText,
}: LyricCardModalProps) {
  const [selectedLines, setSelectedLines] = useState<string[]>([]);
  const [themeId, setThemeId] = useState<CardThemeId>('sky');
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  const vocalLines = availableLines.filter((l) => !l.isBreak && l.text.trim());

  useEffect(() => {
    if (open) {
      const cleaned = initialSelectedText.map((s) => s.trim()).filter(Boolean).slice(0, 4);
      if (cleaned.length > 0) {
        setSelectedLines(cleaned);
      } else {
        setSelectedLines(vocalLines.slice(0, 3).map((l) => l.text));
      }
      setDownloaded(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialSelectedText]);

  const theme = CARD_THEMES.find((t) => t.id === themeId) ?? CARD_THEMES[0];
  const isRtl = hasRtlScript(selectedLines.join(' '));

  const toggleLine = (text: string) => {
    setSelectedLines((prev) => {
      if (prev.includes(text)) {
        return prev.filter((item) => item !== text);
      }
      if (prev.length >= 4) return [...prev.slice(1), text];
      return [...prev, text];
    });
  };

  const handleDownloadPng = async () => {
    if (selectedLines.length === 0) return;
    setDownloading(true);
    try {
      const canvas = document.createElement('canvas');
      const W = 1080;
      const H = 1350;
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const grad = ctx.createLinearGradient(0, 0, W, H);
      if (theme.id === 'sky') {
        grad.addColorStop(0, '#0c4a6e');
        grad.addColorStop(0.45, '#075985');
        grad.addColorStop(1, '#030b18');
      } else if (theme.id === 'ocean') {
        grad.addColorStop(0, palette.primary);
        grad.addColorStop(0.6, palette.secondary);
        grad.addColorStop(1, '#020814');
      } else if (theme.id === 'frost') {
        grad.addColorStop(0, '#f0f9ff');
        grad.addColorStop(1, '#dbeafe');
      } else {
        grad.addColorStop(0, '#0a1930');
        grad.addColorStop(1, '#010409');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 2;
      ctx.strokeRect(56, 56, W - 112, H - 112);

      let textStartX = 112;
      const safeArt = sanitizeHttpsUrl(track.image);
      if (safeArt) {
        try {
          const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new Image();
            el.crossOrigin = 'anonymous';
            el.referrerPolicy = 'no-referrer';
            el.onload = () => resolve(el);
            el.onerror = reject;
            el.src = safeArt;
          });
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(112, 118, 128, 128, 22);
          ctx.clip();
          ctx.drawImage(img, 112, 118, 128, 128);
          ctx.restore();
          textStartX = 272;
        } catch {
          textStartX = 112;
        }
      }

      ctx.fillStyle = theme.text;
      ctx.font = '700 42px "Bricolage Grotesque", sans-serif';
      ctx.textAlign = 'left';
      ctx.direction = 'ltr';
      ctx.fillText(track.title.slice(0, 32), textStartX, 174);

      ctx.fillStyle = theme.muted;
      ctx.font = '500 28px "Manrope", sans-serif';
      ctx.fillText(track.artist.slice(0, 38), textStartX, 218);

      ctx.fillStyle = theme.text;
      const maxWidth = W - 224;
      const lineFont = isRtl
        ? '600 58px "Noto Nastaliq Urdu", serif'
        : '600 62px "Bricolage Grotesque", sans-serif';
      ctx.font = lineFont;
      ctx.textAlign = isRtl ? 'right' : 'left';
      ctx.direction = isRtl ? 'rtl' : 'ltr';

      const wrapped: string[] = [];
      for (const raw of selectedLines) {
        wrapped.push(...wrapCanvasText(ctx, raw, maxWidth));
      }
      const lineHeight = isRtl ? 120 : 84;
      const blockHeight = wrapped.length * lineHeight;
      let y = Math.max(420, (H - blockHeight) / 2 + 40);

      for (const line of wrapped.slice(0, 9)) {
        ctx.fillText(line, isRtl ? W - 112 : 112, y);
        y += lineHeight;
      }

      // Synax Music + @synaxbotz watermark (no external branding)
      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.fillStyle = theme.muted;
      ctx.font = '600 24px "Manrope", sans-serif';
      ctx.fillText('Synax Music', 112, H - 112);

      ctx.textAlign = 'right';
      ctx.fillStyle = theme.id === 'frost' ? '#0284c7' : '#7dd3fc';
      ctx.font = '700 28px "Bricolage Grotesque", sans-serif';
      ctx.fillText('@synaxbotz', W - 112, H - 112);

      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `${track.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-synax-card.png`;
      a.click();
      setDownloaded(true);
      window.setTimeout(() => setDownloaded(false), 2200);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Synax Music lyric card studio"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#020814]/82 backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[88vh] overflow-hidden rounded-3xl bg-[#071529]/95 border border-sky-300/20 shadow-[0_32px_90px_rgba(0,0,0,0.7)] flex flex-col"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-sky-200/[0.1]">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Lyric Card Export
                </h2>
                <p className="text-xs text-sky-200/60">
                  Pick up to 4 lines and save a shareable PNG stamped @synaxbotz
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl text-sky-200/65 hover:text-white hover:bg-sky-300/10 transition-colors cursor-pointer"
                aria-label="Close card studio"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 overflow-y-auto no-scrollbar">
              {/* Live Card Preview */}
              <div className="lg:col-span-6 flex flex-col items-center gap-4">
                <div
                  className="w-full max-w-[330px] aspect-[4/5] rounded-2xl p-7 flex flex-col justify-between shadow-2xl transition-all duration-300"
                  style={{
                    background: theme.bg(palette),
                    border: `1px solid ${theme.border}`,
                  }}
                >
                  <div className="flex items-center gap-3.5">
                    {sanitizeHttpsUrl(track.image) && (
                      <img
                        src={sanitizeHttpsUrl(track.image)}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-xl object-cover shadow-md shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <div
                        className="font-display text-base font-bold truncate"
                        style={{ color: theme.text }}
                      >
                        {track.title}
                      </div>
                      <div className="text-xs truncate" style={{ color: theme.muted }}>
                        {track.artist}
                      </div>
                    </div>
                  </div>

                  <div
                    dir={isRtl ? 'rtl' : 'ltr'}
                    className={`my-auto py-4 space-y-2 ${isRtl ? 'text-right' : 'text-left'}`}
                  >
                    {selectedLines.length === 0 ? (
                      <p className="text-sm opacity-60" style={{ color: theme.text }}>
                        Select lines on the right to preview your card.
                      </p>
                    ) : (
                      selectedLines.map((line, i) => (
                        <p
                          key={`${line}-${i}`}
                          className={
                            isRtl
                              ? 'font-urdu text-xl leading-[2]'
                              : 'font-display text-xl sm:text-[1.35rem] font-semibold leading-snug tracking-tight'
                          }
                          style={{ color: theme.text }}
                        >
                          {line}
                        </p>
                      ))
                    )}
                  </div>

                  <div
                    className="flex items-center justify-between text-xs pt-3 border-t"
                    style={{ borderColor: theme.border, color: theme.muted }}
                  >
                    <span>Synax Music</span>
                    <span
                      className="font-display font-bold"
                      style={{ color: theme.id === 'frost' ? '#0284c7' : '#7dd3fc' }}
                    >
                      @synaxbotz
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {CARD_THEMES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setThemeId(t.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        themeId === t.id
                          ? 'bg-sky-400 text-[#030b18] font-semibold'
                          : 'bg-sky-300/[0.08] text-sky-100/80 hover:bg-sky-300/[0.15]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Line Selector */}
              <div className="lg:col-span-6 flex flex-col gap-4">
                <div className="flex items-center justify-between text-xs text-sky-200/65">
                  <span>Select lines ({selectedLines.length}/4)</span>
                  <button
                    type="button"
                    onClick={() => setSelectedLines([])}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Clear selection
                  </button>
                </div>

                <div className="max-h-[300px] overflow-y-auto no-scrollbar space-y-1 pr-1">
                  {vocalLines.map((line) => {
                    const isSelected = selectedLines.includes(line.text);
                    const lineRtl = hasRtlScript(line.text);
                    return (
                      <button
                        key={line.id}
                        type="button"
                        onClick={() => toggleLine(line.text)}
                        dir={lineRtl ? 'rtl' : 'ltr'}
                        className={`w-full px-3.5 py-2.5 rounded-xl text-sm transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                          lineRtl ? 'text-right font-urdu' : 'text-left'
                        } ${
                          isSelected
                            ? 'bg-sky-400/20 text-white font-medium ring-1 ring-sky-300/30'
                            : 'text-sky-100/65 hover:bg-sky-300/[0.08] hover:text-white'
                        }`}
                      >
                        <span className="truncate">{line.text}</span>
                        {isSelected && (
                          <Check className="w-3.5 h-3.5 shrink-0 text-sky-300" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2 mt-auto flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-xl text-sm font-medium text-sky-100/70 hover:text-white hover:bg-sky-300/10 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadPng}
                    disabled={selectedLines.length === 0 || downloading}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold bg-sky-400 text-[#030b18] hover:bg-sky-300 disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap shadow-[0_6px_22px_rgba(56,189,248,0.3)]"
                  >
                    {downloaded ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Saved PNG</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-4 h-4" />
                        <span>{downloading ? 'Exporting...' : 'Download PNG'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
