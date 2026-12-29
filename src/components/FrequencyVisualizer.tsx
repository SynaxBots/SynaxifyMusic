import { useEffect, useRef } from 'react';

interface FrequencyVisualizerProps {
  isPlaying: boolean;
  analyser: AnalyserNode | null;
  bars?: number;
  className?: string;
}

export function FrequencyVisualizer({
  isPlaying,
  analyser,
  bars = 18,
  className = '',
}: FrequencyVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth || 96;
    const height = canvas.clientHeight || 20;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const gap = 2.5;
    const barWidth = Math.max(2, (width - gap * (bars - 1)) / bars);
    const levels = new Float32Array(bars);
    const freqBuffer = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;

    const drawStatic = () => {
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = '#7ba89a';
      for (let i = 0; i < bars; i++) {
        const envelope = Math.max(0.28, 1 - Math.abs(i / (bars - 1) - 0.5) * 1.35);
        const h = Math.max(3, 0.28 * envelope * (height - 2));
        const x = i * (barWidth + gap);
        const y = (height - h) / 2;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, h, barWidth / 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    if (!isPlaying) {
      drawStatic();
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      drawStatic();
      return;
    }

    let rafId = 0;
    let lastDraw = 0;

    const render = (now: number) => {
      if (now - lastDraw >= 35) {
        lastDraw = now;
        ctx.clearRect(0, 0, width, height);
        if (analyser && freqBuffer) {
          analyser.getByteFrequencyData(freqBuffer);
        }
        const t = now * 0.003;

        for (let i = 0; i < bars; i++) {
          const envelope = Math.max(0.28, 1 - Math.abs(i / (bars - 1) - 0.5) * 1.35);
          let target = 0.2;
          if (analyser && freqBuffer) {
            const bin = Math.min(
              freqBuffer.length - 1,
              Math.floor((i / bars) * (freqBuffer.length * 0.65))
            );
            target = Math.max(0.14, (freqBuffer[bin] / 255) * 0.96);
          } else {
            const w = Math.abs(Math.sin(t * 2 + i * 0.55) * 0.65 + Math.cos(t * 1.3 - i * 0.3) * 0.35);
            target = (0.24 + 0.62 * w) * envelope;
          }

          levels[i] += (target - levels[i]) * 0.35;
          const h = Math.max(3, levels[i] * (height - 2));
          const x = i * (barWidth + gap);
          const y = (height - h) / 2;

          ctx.fillStyle = levels[i] > 0.58 ? '#2f6656' : '#5e9685';
          ctx.globalAlpha = 0.5 + levels[i] * 0.5;
          ctx.beginPath();
          ctx.roundRect(x, y, barWidth, h, barWidth / 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, analyser, bars]);

  return (
    <canvas
      ref={canvasRef}
      className={`w-full h-5 block ${className}`}
      aria-hidden="true"
    />
  );
}
