import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDownToLine, LocateFixed, Quote, Repeat } from 'lucide-react';
import type { AlbumPalette, LyricLine } from '../types/lyrics';
import { formatTimeMs, hasRtlScript } from '../utils/lyricsParser';

interface SyncedLyricsViewProps {
  lines: LyricLine[];
  activeIndex: number;
  currentMs: number;
  isPlaying: boolean;
  isSynced: boolean;
  palette: AlbumPalette;
  loopLineIndex: number | null;
  onSeekToLine: (line: LyricLine, index: number) => void;
  onQuoteLine: (index: number) => void;
  onToggleLoopLine: (index: number) => void;
  onAlignLine: (line: LyricLine) => void;
}

export function SyncedLyricsView({
  lines,
  activeIndex,
  currentMs,
  isPlaying,
  isSynced,
  palette,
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

      const containerRect = container.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const focalRatio = 0.44;
      const offsetDelta =
        elRect.top - containerRect.top - container.clientHeight * focalRatio + el.clientHeight / 2;

      programmaticScrollRef.current = true;
      container.scrollTo({
        top: Math.max(0, container.scrollTop + offsetDelta),
        behavior,
      });

      window.setTimeout(() => {
        programmaticScrollRef.current = false;
      }, behavior === 'smooth' ? 500 : 80);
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
    setUserScrolling(true);
    if (scrollTimeoutRef.current) {
      window.clearTimeout(scrollTimeoutRef.current);
    }
    scrollTimeoutRef.current = window.setTimeout(() => {
      setUserScrolling(false);
    }, 4200);
  };

  useEffect(() => {
    return () => {
      if (scrollTimeoutRef.current) window.clearTimeout(scrollTimeoutRef.current);
    };
  }, []);

  if (lines.length === 0) {
    return (
      <div className="h-[340px] sm:h-[400px] flex flex-col items-center justify-center text-center px-6">
        <p className="font-display text-xl text-white/90">No lyrics found for this track</p>
        <p className="text-sm text-sky-100/55 mt-1.5 max-w-sm">
          Search another song or version to play live synced lyrics inside this card.
        </p>
      </div>
    );
  }

  return (
    <div className="relative flex flex-col">
      {/* Quiet intro cue before first vocal line */}
      <AnimatePresence>
        {isSynced && activeIndex === -1 && currentMs < (lines[0]?.startMs ?? 0) && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 text-xs text-sky-200/75 pointer-events-none"
          >
            <div className="flex items-center gap-1" aria-hidden="true">
              {[0, 1, 2].map((dot) => (
                <motion.span
                  key={dot}
                  animate={
                    isPlaying
                      ? { opacity: [0.25, 1, 0.25], scale: [0.85, 1.18, 0.85] }
                      : { opacity: 0.45, scale: 1 }
                  }
                  transition={{
                    duration: 1.35,
                    repeat: Infinity,
                    delay: dot * 0.2,
                    ease: 'easeInOut',
                  }}
                  className="w-1.5 h-1.5 rounded-full bg-sky-400"
                />
              ))}
            </div>
            <span>Intro</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {formatTimeMs(lines[0].startMs)}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Fully swipeable centered lyrics stage inside the bottom card — zero visible scrollbar */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="relative overflow-y-auto overflow-x-hidden no-scrollbar lyrics-mask scroll-smooth px-5 sm:px-10 h-[360px] sm:h-[420px] lg:h-[460px] touch-pan-y"
      >
        <div className="py-[145px] sm:py-[175px] max-w-2xl mx-auto">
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
                  className={`py-4 flex items-center justify-center gap-1.5 cursor-pointer transition-opacity duration-300 ${
                    isActive ? 'opacity-95' : 'opacity-28 hover:opacity-65'
                  }`}
                >
                  {[0, 1, 2].map((d) => (
                    <motion.span
                      key={d}
                      animate={
                        isActive && isPlaying
                          ? { opacity: [0.3, 1, 0.3], scale: [0.85, 1.25, 0.85] }
                          : { opacity: 0.45, scale: 1 }
                      }
                      transition={{ duration: 1.3, repeat: Infinity, delay: d * 0.2 }}
                      className="w-1.5 h-1.5 rounded-full bg-sky-400"
                    />
                  ))}
                </div>
              );
            }

            const targetOpacity = isActive
              ? 1
              : userScrolling
              ? Math.max(0.4, 0.85 - distance * 0.08)
              : distance === 1
              ? 0.44
              : distance === 2
              ? 0.24
              : 0.12;

            return (
              <motion.div
                key={line.id}
                ref={(el) => {
                  lineRefs.current[index] = el;
                }}
                initial={false}
                animate={{
                  opacity: targetOpacity,
                  scale: isActive ? 1.045 : 0.98,
                  y: isActive ? 0 : distance > 0 ? 1 : 0,
                }}
                transition={{
                  duration: 0.38,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className={`group relative rounded-2xl px-4 py-2.5 my-1 text-center transition-colors duration-200 ${
                  isActive
                    ? 'bg-sky-400/[0.09] ring-1 ring-sky-300/20 shadow-[0_8px_30px_rgba(14,165,233,0.16)]'
                    : 'hover:bg-sky-300/[0.045]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSeekToLine(line, index)}
                  dir={isRtl ? 'rtl' : 'ltr'}
                  className={`cursor-pointer w-full text-center transition-colors duration-200 ${
                    isRtl
                      ? 'font-urdu font-semibold text-[1.45rem] sm:text-[1.85rem]'
                      : 'font-display font-semibold text-[1.32rem] sm:text-[1.72rem] lg:text-[1.96rem]'
                  } ${isActive ? 'active-lyric-glow' : ''}`}
                  style={{
                    lineHeight: isRtl ? 2.0 : 1.32,
                    letterSpacing: isRtl ? '0' : '-0.022em',
                    color: isActive
                      ? '#ffffff'
                      : isPast
                      ? 'rgba(186, 230, 253, 0.65)'
                      : 'rgba(224, 242, 254, 0.85)',
                  }}
                >
                  {line.text}
                </button>

                {/* Quiet floating hover actions on right edge (no layout shift) */}
                <div
                  className={`hidden sm:flex items-center gap-0.5 absolute right-2 top-1/2 -translate-y-1/2 px-1 py-0.5 rounded-xl bg-[#041226]/85 backdrop-blur-md border border-sky-300/15 transition-opacity duration-150 ${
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
                    className="p-1.5 rounded-lg text-sky-200/60 hover:text-white hover:bg-sky-300/15 transition-colors cursor-pointer"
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
                        ? 'bg-sky-400/25 text-sky-200'
                        : 'text-sky-200/60 hover:text-white hover:bg-sky-300/15'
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
                    className="p-1.5 rounded-lg text-sky-200/60 hover:text-white hover:bg-sky-300/15 transition-colors cursor-pointer"
                  >
                    <Quote className="w-3.5 h-3.5" />
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Floating return button when manually scrolling away */}
      <AnimatePresence>
        {userScrolling && activeIndex >= 0 && (
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={() => {
              setUserScrolling(false);
              scrollToActive('smooth');
            }}
            className="absolute bottom-4 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#071c36]/92 border border-sky-300/25 backdrop-blur-md text-xs font-medium text-sky-100 shadow-xl hover:bg-[#0b2647] transition-colors cursor-pointer"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" style={{ color: palette.accent || '#38bdf8' }} />
            <span>Back to live line</span>
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
