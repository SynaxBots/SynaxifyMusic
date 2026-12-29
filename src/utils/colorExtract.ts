import type { AlbumPalette } from '../types/lyrics';

export const SKY_DEFAULT_PALETTE: AlbumPalette = {
  primary: '#0284c7',
  secondary: '#0b2545',
  accent: '#38bdf8',
  glow: 'rgba(56, 189, 248, 0.36)',
  isDark: true,
};

const FALLBACK_PALETTES: AlbumPalette[] = [
  SKY_DEFAULT_PALETTE,
  {
    primary: '#0369a1',
    secondary: '#0d2240',
    accent: '#7dd3fc',
    glow: 'rgba(125, 211, 252, 0.34)',
    isDark: true,
  },
  {
    primary: '#0e7490',
    secondary: '#08233a',
    accent: '#22d3ee',
    glow: 'rgba(34, 211, 238, 0.32)',
    isDark: true,
  },
  {
    primary: '#1d4ed8',
    secondary: '#091b36',
    accent: '#60a5fa',
    glow: 'rgba(96, 165, 250, 0.34)',
    isDark: true,
  },
];

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

export function getFallbackPalette(seed: string): AlbumPalette {
  return FALLBACK_PALETTES[hashString(seed) % FALLBACK_PALETTES.length];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')}`;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  switch (max) {
    case rn:
      h = (gn - bn) / d + (gn < bn ? 6 : 0);
      break;
    case gn:
      h = (bn - rn) / d + 2;
      break;
    default:
      h = (rn - gn) / d + 4;
      break;
  }
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = l * 255;
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    hue2rgb(p, q, h + 1 / 3) * 255,
    hue2rgb(p, q, h) * 255,
    hue2rgb(p, q, h - 1 / 3) * 255,
  ];
}

/**
 * Extracts a harmonious sky-biased album palette so every track feels alive
 * while preserving Synax Music's signature sky-blue atmosphere.
 */
export async function extractAlbumPalette(
  imageUrl: string,
  seed: string
): Promise<AlbumPalette> {
  const fallback = getFallbackPalette(seed);
  if (!imageUrl || typeof document === 'undefined') return fallback;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';

    const timeout = window.setTimeout(() => resolve(fallback), 2400);

    img.onload = () => {
      window.clearTimeout(timeout);
      try {
        const canvas = document.createElement('canvas');
        const size = 24;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(fallback);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        let bestSat = -1;
        let bestRgb: [number, number, number] = [56, 189, 248];
        let count = 0;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a < 180) continue;
          count++;

          const [, s, l] = rgbToHsl(r, g, b);
          if (l > 0.16 && l < 0.78) {
            const score = s * (1 - Math.abs(l - 0.5));
            if (score > bestSat) {
              bestSat = score;
              bestRgb = [r, g, b];
            }
          }
        }

        if (count === 0) {
          resolve(fallback);
          return;
        }

        // Blend extracted hue slightly toward sky blue (0.56) so theme stays cohesive
        const [rawH, s] = rgbToHsl(bestRgb[0], bestRgb[1], bestRgb[2]);
        const skyHue = 0.555;
        const isCool = rawH >= 0.44 && rawH <= 0.7;
        const h = isCool ? rawH : skyHue;
        const sat = Math.min(0.86, Math.max(0.58, s));

        const primaryRgb = hslToRgb(h, sat * 0.82, 0.34);
        const secondaryRgb = hslToRgb(0.59, 0.62, 0.14);
        const accentRgb = hslToRgb(isCool ? h : skyHue, Math.min(0.95, sat * 1.1), 0.65);

        resolve({
          primary: rgbToHex(primaryRgb[0], primaryRgb[1], primaryRgb[2]),
          secondary: rgbToHex(secondaryRgb[0], secondaryRgb[1], secondaryRgb[2]),
          accent: rgbToHex(accentRgb[0], accentRgb[1], accentRgb[2]),
          glow: `rgba(${Math.round(accentRgb[0])}, ${Math.round(accentRgb[1])}, ${Math.round(
            accentRgb[2]
          )}, 0.38)`,
          isDark: true,
        });
      } catch {
        resolve(fallback);
      }
    };

    img.onerror = () => {
      window.clearTimeout(timeout);
      resolve(fallback);
    };

    img.src = imageUrl;
  });
}
