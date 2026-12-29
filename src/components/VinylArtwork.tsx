import { useState, type MouseEvent } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { Disc3 } from 'lucide-react';
import type { AlbumPalette } from '../types/lyrics';
import { sanitizeHttpsUrl } from '../utils/lyricsParser';

interface VinylArtworkProps {
  title: string;
  artist: string;
  image: string;
  palette: AlbumPalette;
  isPlaying: boolean;
  compact?: boolean;
  fill?: boolean;
}

export function VinylArtwork({
  title,
  artist,
  image,
  palette,
  isPlaying,
  compact = false,
  fill = false,
}: VinylArtworkProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const safeImage = sanitizeHttpsUrl(image);

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const rotateX = useSpring(useTransform(mouseY, [-0.5, 0.5], [7, -7]), {
    stiffness: 240,
    damping: 22,
  });
  const rotateY = useSpring(useTransform(mouseX, [-0.5, 0.5], [-7, 7]), {
    stiffness: 240,
    damping: 22,
  });

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set((e.clientX - rect.left) / rect.width - 0.5);
    mouseY.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handleMouseLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  const showFallback = !safeImage || imgFailed;

  return (
    <div
      className={`relative select-none ${
        fill
          ? 'w-full h-full'
          : compact
          ? 'w-12 h-12 shrink-0'
          : 'w-full max-w-[260px] sm:max-w-[290px] aspect-square'
      }`}
      style={compact ? undefined : { perspective: 1000 }}
      onMouseMove={compact ? undefined : handleMouseMove}
      onMouseLeave={compact ? undefined : handleMouseLeave}
    >
      {/* Soft breathing sky-blue halo behind sleeve */}
      {!compact && (
        <motion.div
          aria-hidden="true"
          animate={{
            opacity: isPlaying ? [0.45, 0.72, 0.45] : 0.25,
            scale: isPlaying ? [0.96, 1.04, 0.96] : 0.96,
          }}
          transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -inset-3 rounded-3xl blur-2xl pointer-events-none"
          style={{
            background: `radial-gradient(circle, ${palette.glow || 'rgba(56,189,248,0.4)'} 0%, transparent 72%)`,
          }}
        />
      )}

      {/* Sleek album artwork card with subtle 3D spring tilt */}
      <motion.div
        style={compact ? undefined : { rotateX, rotateY, transformStyle: 'preserve-3d' }}
        animate={
          compact
            ? undefined
            : { scale: isPlaying ? 1.02 : 0.98 }
        }
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className={`relative z-10 w-full h-full overflow-hidden bg-[#07182e] ${
          compact
            ? 'rounded-xl ring-1 ring-sky-300/15'
            : 'rounded-2xl shadow-[0_22px_55px_-12px_rgba(2,132,199,0.45)] ring-1 ring-sky-200/20'
        }`}
      >
        {showFallback ? (
          <div
            className="w-full h-full flex flex-col items-center justify-center p-5 text-center"
            style={{
              background: `linear-gradient(145deg, ${palette.primary}, ${palette.secondary})`,
            }}
          >
            <Disc3
              className={`${compact ? 'w-5 h-5' : 'w-12 h-12 mb-3'} text-sky-200/85`}
              strokeWidth={1.4}
            />
            {!compact && (
              <>
                <span className="font-display text-lg font-semibold text-white line-clamp-2 text-balance">
                  {title}
                </span>
                <span className="text-xs text-sky-100/70 mt-1 line-clamp-1">
                  {artist}
                </span>
              </>
            )}
          </div>
        ) : (
          <motion.img
            key={safeImage}
            src={safeImage}
            alt={`${title} by ${artist} album artwork`}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            initial={{ opacity: 0, scale: 1.05 }}
            animate={{ opacity: 1, scale: isPlaying && !compact ? 1.03 : 1 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="w-full h-full object-cover"
          />
        )}

        <div
          className="absolute inset-0 pointer-events-none bg-gradient-to-tr from-[#030b18]/35 via-transparent to-sky-200/[0.12]"
          aria-hidden="true"
        />
      </motion.div>
    </div>
  );
}
