import { useEffect, useRef } from 'react';
import type { AlbumPalette } from '../types/lyrics';

interface FrequencyVisualizerProps {
  isPlaying: boolean;
  palette: AlbumPalette;
  analyser: AnalyserNode | null;
  bars?: number;
  className?: string;
}

export function FrequencyVisualizer({
  isPlaying,
  palette,
  analyser,
  bars = 36,
  className = '',
}: FrequencyVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    const levels = new Float32Array(bars);
    const freqBuffer = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;

    const render = (now: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = canvas.clientWidth || 260;
      const height = canvas.clientHeight || 36;
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      if (analyser && freqBuffer && isPlaying) {
        analyser.getByteFrequencyData(freqBuffer);
      }

      const gap = 3;
      const barWidth = Math.max(2, (width - gap * (bars - 1)) / bars);
      const t = now * 0.003;

      const grad = ctx.createLinearGradient(0, 0, width, 0);
      grad.addColorStop(0, '#0ea5e9');
      grad.addColorStop(0.5, palette.accent || '#38bdf8');
      grad.addColorStop(1, '#7dd3fc');

      for (let i = 0; i < bars; i++) {
        let target = 0.1;
        const centerWeight = 1 - Math.abs(i / (bars - 1) - 0.5) * 1.4;
        const envelope = Math.max(0.24, centerWeight);

        if (isPlaying && !prefersReduced) {
          if (analyser && freqBuffer) {
            const bin = Math.min(
              freqBuffer.length - 1,
              Math.floor((i / bars) * (freqBuffer.length * 0.72))
            );
            target = Math.max(0.1, (freqBuffer[bin] / 255) * 0.96);
          } else {
            const w1 = Math.sin(t * 2.0 + i * 0.45);
            const w2 = Math.cos(t * 1.25 - i * 0.28);
            const w3 = Math.sin(t * 3.1 + i * 0.85) * 0.32;
            target = (0.3 + 0.5 * Math.abs(w1 * 0.58 + w2 * 0.42 + w3)) * envelope;
          }
        } else {
          target = 0.09 + 0.08 * envelope;
        }

        levels[i] += (target - levels[i]) * (isPlaying ? 0.2 : 0.1);
        const h = Math.max(3, levels[i] * (height - 4));
        const x = i * (barWidth + gap);
        const y = (height - h) / 2;

        ctx.fillStyle = grad;
        ctx.globalAlpha = Math.min(1, 0.32 + levels[i] * 0.68);
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, h, barWidth / 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (!prefersReduced) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, palette.accent, analyser, bars]);

  return (
    <canvas
      ref={canvasRef}
      className={`w-full h-9 block ${className}`}
      aria-hidden="true"
    />
  );
}
