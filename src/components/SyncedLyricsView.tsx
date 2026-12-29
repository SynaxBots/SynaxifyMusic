import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, LocateFixed, Quote, Repeat } from 'lucide-react';
import type { LyricLine } from '../types/lyrics';
import { formatTimeMs, hasRtlScript } from '../utils/lyricsParser';

interface SyncedLyricsViewProps {
  lines: LyricLine[];
  activeIndex: number;
  isPlaying: boolean;
  isSynced: boolean;
  loopLineIndex: number | null;
  onSeekToLine: (line: LyricLine, index: number) => void;
  onQuoteLine: (index: number) => void;
  onToggleLoopLine: (index: number) => void;
  onAlignLine: (line: LyricLine) => void;
}

export const SyncedLyricsView = memo(function SyncedLyricsView({
  lines,
  activeIndex,
  isPlaying,
  isSynced,
  loopLineIndex,
  onSeekToLine,
  onQuoteLine,
  onToggleLoopLine,
  onAlignLine,
}: SyncedLyricsViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [userScrolling, setUserScrolling] = useState(false);
  const scrollTimeoutRef = useRef<number | null>(null);
  const programmaticScrollRef = useRef(false);

  const scrollToActive = useCallback(
    (behavior: ScrollBehavior = 'smooth') => {
      const container = containerRef.current;
      if (!container) return;
      const targetIndex = Math.max(0, activeIndex);
      const el = lineRefs.current[targetIndex];
      if (!el) return;

      const offsetTop =
        el.offsetTop - container.clientHeight * 0.44 + el.clientHeight / 2;

      programmaticScrollRef.current = true;
      container.scrollTo({
        top: Math.max(0, offsetTop),
        behavior,
      });

      window.setTimeout(() => {
        programmaticScrollRef.current = false;
      }, behavior === 'smooth' ? 420 : 80);
    },
    [activeIndex]
  );

  useEffect(() => {
    if (userScrolling || activeIndex < 0) return;
    scrollToActive('smooth');
  }, [activeIndex, userScrolling, scrollToActive]);

  const firstLineId = lines[0]?.id ?? '';
  useEffect(() => {
    setUserScrolling(false);
    const container = containerRef.current;
    if (container) {
      container.scrollTo({ top: 0, behavior: 'auto' });
    }
    lineRefs.current = [];
  }, [firstLineId]);

  const handleScroll = () => {
    if (programmaticScrollRef.current) return;
    if (!userScrolling) setUserScrolling(true);
    if (scrollTimeoutRef.current) {
      window.clearTimeout(scrollTimeoutRef.current);
    }
    scrollTimeoutRef.current = window.setTimeout(() => {
      setUserScrolling(false);
    }, 3800);
  };

  useEffect(() => {
    return () => {
      if (scrollTimeoutRef.current) window.clearTimeout(scrollTimeoutRef.current);
    };
  }, []);

  if (lines.length === 0) {
    return (
      <div className="h-[340px] sm:h-[400px] flex flex-col items-center justify-center text-center px-6">
        <p className="font-display text-lg font-bold text-[#142621]">
          No lyrics found for this track
        </p>
        <p className="text-sm text-[#546f66] mt-1.5 max-w-sm">
          Try searching another song or version to play synced lyrics here.
        </p>
      </div>
    );
  }

  return (
    <div className="relative flex flex-col">
      {isSynced && activeIndex === -1 && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 text-xs font-medium text-[#356e5d] pointer-events-none">
          <span
            className={`w-1.5 h-1.5 rounded-full bg-[#438270] ${
              isPlaying ? 'opacity-100' : 'opacity-45'
            }`}
          />
          <span>Intro</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {formatTimeMs(lines[0]?.startMs ?? 0)}
          </span>
        </div>
      )}

      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="relative overflow-y-auto overflow-x-hidden no-scrollbar lyrics-mask scroll-smooth px-4 sm:px-8 h-[370px] sm:h-[430px] lg:h-[470px] touch-pan-y"
      >
        <div className="py-[150px] sm:py-[180px] max-w-2xl mx-auto">
          {lines.map((line, index) => {
            const isActive = index === activeIndex;
            const isPast = activeIndex >= 0 && index < activeIndex;
            const distance = activeIndex === -1 ? Math.min(index, 3) : Math.abs(index - activeIndex);
            const isRtl = hasRtlScript(line.text);
            const isLooped = loopLineIndex === index;

            if (line.isBreak) {
              return (
                <div
                  key={line.id}
                  ref={(el) => {
                    lineRefs.current[index] = el;
                  }}
                  onClick={() => onSeekToLine(line, index)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSeekToLine(line, index);
                    }
                  }}
                  aria-label={`Instrumental break at ${formatTimeMs(line.startMs)}`}
                  className={`py-4 flex items-center justify-center gap-1.5 cursor-pointer transition-opacity duration-200 ${
                    isActive ? 'opacity-90' : 'opacity-30 hover:opacity-65'
                  }`}
                >
                  {[0, 1, 2].map((d) => (
                    <span
                      key={d}
                      className={`w-1.5 h-1.5 rounded-full ${
                        isActive ? 'bg-[#356e5d]' : 'bg-[#7ba89a]'
                      }`}
                    />
                  ))}
                </div>
              );
            }

            const opacityClass = isActive
              ? 'opacity-100'
              : userScrolling
              ? distance <= 2
                ? 'opacity-80'
                : 'opacity-50'
              : distance === 1
              ? 'opacity-52'
              : distance === 2
              ? 'opacity-32'
              : 'opacity-18';

            return (
              <div
                key={line.id}
                ref={(el) => {
                  lineRefs.current[index] = el;
                }}
                className={`group relative rounded-2xl px-4 py-2.5 my-1.5 text-center transition-all duration-200 ease-out will-change-transform ${opacityClass} ${
                  isActive
                    ? 'droplet-active-lyric scale-[1.03]'
                    : 'hover:bg-white/55 scale-100'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSeekToLine(line, index)}
                  dir={isRtl ? 'rtl' : 'ltr'}
                  className={`cursor-pointer w-full text-center transition-colors duration-200 ${
                    isRtl
                      ? 'font-urdu font-semibold text-[1.4rem] sm:text-[1.8rem]'
                      : isActive
                      ? 'font-display font-bold text-[1.3rem] sm:text-[1.66rem] lg:text-[1.84rem] active-lyric-glow'
                      : 'font-display font-semibold text-[1.16rem] sm:text-[1.44rem] lg:text-[1.58rem]'
                  }`}
                  style={{
                    lineHeight: isRtl ? 2.0 : 1.32,
                    letterSpacing: isRtl ? '0' : '-0.02em',
                    color: isActive
                      ? '#1c4a3e'
                      : isPast
                      ? '#4c6d62'
                      : '#223e36',
                  }}
                >
                  {line.text}
                </button>

                <div
                  className={`hidden sm:flex items-center gap-0.5 absolute right-2 top-1/2 -translate-y-1/2 px-1 py-0.5 rounded-xl bg-white/95 border border-[#d6e7e0] shadow-sm transition-opacity duration-150 ${
                    isLooped
                      ? 'opacity-100'
                      : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAlignLine(line);
                    }}
                    title="Sync to this line now"
                    aria-label="Sync to this line now"
                    className="p-1.5 rounded-lg text-[#546f66] hover:text-[#275648] hover:bg-[#edf5f2] transition-colors cursor-pointer"
                  >
                    <LocateFixed className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleLoopLine(index);
                    }}
                    title={isLooped ? 'Stop looping line' : 'Loop this line'}
                    aria-label={isLooped ? 'Stop looping line' : 'Loop this line'}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      isLooped
                        ? 'bg-[#dfece7] text-[#275648]'
                        : 'text-[#546f66] hover:text-[#275648] hover:bg-[#edf5f2]'
                    }`}
                  >
                    <Repeat className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onQuoteLine(index);
                    }}
                    title="Export lyric card"
                    aria-label="Export lyric card"
                    className="p-1.5 rounded-lg text-[#546f66] hover:text-[#275648] hover:bg-[#edf5f2] transition-colors cursor-pointer"
                  >
                    <Quote className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {userScrolling && activeIndex >= 0 && (
        <button
          type="button"
          onClick={() => {
            setUserScrolling(false);
            scrollToActive('smooth');
          }}
          className="absolute bottom-4 left-1/2 -translate-x-1/2 droplet-pill inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-[#275648] cursor-pointer"
        >
          <ArrowDownToLine className="w-3.5 h-3.5" />
          <span>Back to live line</span>
        </button>
      )}
    </div>
  );
});
