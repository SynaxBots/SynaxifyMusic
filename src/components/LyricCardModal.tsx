import { useEffect, useState } from 'react';
import { Check, Download, X } from 'lucide-react';
import type { AlbumPalette, LyricLine, Track } from '../types/lyrics';
import { hasRtlScript, sanitizeHttpsUrl } from '../utils/lyricsParser';

type CardThemeId = 'sage' | 'pearl' | 'mist' | 'pine';

interface CardTheme {
  id: CardThemeId;
  label: string;
  bg: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
}

const CARD_THEMES: CardTheme[] = [
  {
    id: 'sage',
    label: 'Sage Glass',
    bg: 'linear-gradient(150deg, #ffffff 0%, #eaf3ef 58%, #d7e8e1 100%)',
    text: '#142621',
    muted: 'rgba(20, 38, 33, 0.56)',
    border: 'rgba(53, 110, 93, 0.22)',
    accent: '#2f6656',
  },
  {
    id: 'pearl',
    label: 'Pure Pearl',
    bg: 'linear-gradient(160deg, #ffffff 0%, #f4f8f6 100%)',
    text: '#142621',
    muted: 'rgba(20, 38, 33, 0.54)',
    border: 'rgba(24, 54, 45, 0.14)',
    accent: '#356e5d',
  },
  {
    id: 'mist',
    label: 'Eucalyptus',
    bg: 'linear-gradient(145deg, #e7f1ed 0%, #d4e6df 56%, #bed8ce 100%)',
    text: '#122923',
    muted: 'rgba(18, 41, 35, 0.6)',
    border: 'rgba(47, 102, 86, 0.24)',
    accent: '#275648',
  },
  {
    id: 'pine',
    label: 'Deep Pine',
    bg: 'linear-gradient(145deg, #254a3f 0%, #19362e 55%, #0f241e 100%)',
    text: '#eef5f2',
    muted: 'rgba(214, 232, 225, 0.72)',
    border: 'rgba(170, 210, 196, 0.24)',
    accent: '#9ecab9',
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
  availableLines,
  initialSelectedText,
}: LyricCardModalProps) {
  const [selectedLines, setSelectedLines] = useState<string[]>([]);
  const [themeId, setThemeId] = useState<CardThemeId>('sage');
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

  if (!open) return null;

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
      if (theme.id === 'sage') {
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.58, '#eaf3ef');
        grad.addColorStop(1, '#d7e8e1');
      } else if (theme.id === 'pearl') {
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(1, '#f4f8f6');
      } else if (theme.id === 'mist') {
        grad.addColorStop(0, '#e7f1ed');
        grad.addColorStop(0.56, '#d4e6df');
        grad.addColorStop(1, '#bed8ce');
      } else {
        grad.addColorStop(0, '#254a3f');
        grad.addColorStop(1, '#0f241e');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 3;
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
          ctx.roundRect(112, 118, 128, 128, 24);
          ctx.clip();
          ctx.drawImage(img, 112, 118, 128, 128);
          ctx.restore();
          textStartX = 272;
        } catch {
          textStartX = 112;
        }
      }

      ctx.fillStyle = theme.text;
      ctx.font = '800 42px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.direction = 'ltr';
      ctx.fillText(track.title.slice(0, 32), textStartX, 174);

      ctx.fillStyle = theme.muted;
      ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(track.artist.slice(0, 38), textStartX, 218);

      ctx.fillStyle = theme.text;
      const maxWidth = W - 224;
      ctx.font = isRtl
        ? '600 58px "Noto Nastaliq Urdu", serif'
        : '700 60px "Plus Jakarta Sans", sans-serif';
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

      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.fillStyle = theme.muted;
      ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Synax Music', 112, H - 112);

      ctx.textAlign = 'right';
      ctx.fillStyle = theme.accent;
      ctx.font = '800 28px "Plus Jakarta Sans", sans-serif';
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
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Synax Music lyric card studio"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#142621]/24 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[88vh] overflow-hidden rounded-3xl droplet-card-hero flex flex-col"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#142621]/[0.07]">
          <div>
            <h2 className="font-display text-lg font-bold text-[#142621]">
              Lyric Card Export
            </h2>
            <p className="text-xs text-[#546f66]">
              Pick up to 4 lines and download a crisp PNG stamped @synaxbotz
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-[#546f66] hover:text-[#142621] hover:bg-[#e8f2ee] transition-colors cursor-pointer"
            aria-label="Close card studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 overflow-y-auto no-scrollbar">
          <div className="lg:col-span-6 flex flex-col items-center gap-4">
            <div
              className="w-full max-w-[330px] aspect-[4/5] rounded-3xl p-7 flex flex-col justify-between transition-all duration-200"
              style={{
                background: theme.bg,
                border: `1px solid ${theme.border}`,
                boxShadow:
                  '10px 18px 36px -12px rgba(24, 54, 45, 0.2), -6px -6px 16px rgba(255, 255, 255, 0.8), inset 0 2px 3px rgba(255, 255, 255, 0.65)',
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
                    className="font-display text-base font-extrabold truncate"
                    style={{ color: theme.text }}
                  >
                    {track.title}
                  </div>
                  <div className="text-xs font-medium truncate" style={{ color: theme.muted }}>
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
                          : 'font-display text-xl sm:text-[1.35rem] font-bold leading-snug tracking-tight'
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
                <span className="font-semibold">Synax Music</span>
                <span className="font-display font-extrabold" style={{ color: theme.accent }}>
                  @synaxbotz
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              {CARD_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setThemeId(t.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    themeId === t.id
                      ? 'droplet-btn-primary'
                      : 'droplet-pill text-[#305246]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-col gap-4">
            <div className="flex items-center justify-between text-xs font-medium text-[#546f66]">
              <span>Select lines ({selectedLines.length}/4)</span>
              <button
                type="button"
                onClick={() => setSelectedLines([])}
                className="hover:text-[#275648] transition-colors cursor-pointer"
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
                    className={`w-full px-3.5 py-2.5 rounded-xl text-sm transition-all cursor-pointer flex items-center justify-between gap-2 ${
                      lineRtl ? 'text-right font-urdu' : 'text-left'
                    } ${
                      isSelected
                        ? 'bg-[#e1efe9] text-[#15352c] font-semibold border border-[#bcd6cc]'
                        : 'text-[#436157] hover:bg-white/80 hover:text-[#142621]'
                    }`}
                  >
                    <span className="truncate">{line.text}</span>
                    {isSelected && <Check className="w-4 h-4 shrink-0 text-[#2f6656]" />}
                  </button>
                );
              })}
            </div>

            <div className="pt-2 mt-auto flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="droplet-pill px-4 py-2 rounded-xl text-sm font-semibold text-[#305246] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDownloadPng}
                disabled={selectedLines.length === 0 || downloading}
                className="droplet-btn-primary inline-flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold disabled:opacity-45 cursor-pointer whitespace-nowrap"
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
      </div>
    </div>
  );
}
