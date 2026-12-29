import { AnimatePresence, motion } from 'framer-motion';
import type { AlbumPalette } from '../types/lyrics';
import { sanitizeHttpsUrl } from '../utils/lyricsParser';

interface AmbientBackdropProps {
  image: string;
  trackKey: string;
  palette: AlbumPalette;
  isPlaying: boolean;
}

export function AmbientBackdrop({
  image,
  trackKey,
  palette,
  isPlaying,
}: AmbientBackdropProps) {
  const safeImage = sanitizeHttpsUrl(image);

  return (
    <div
      className="fixed inset-0 z-0 overflow-hidden pointer-events-none select-none bg-[#030b18]"
      aria-hidden="true"
    >
      {/* Subtle blurred album-art veil tinted with midnight sky */}
      <AnimatePresence mode="wait">
        {safeImage && (
          <motion.img
            key={trackKey}
            src={safeImage}
            alt=""
            referrerPolicy="no-referrer"
            initial={{ opacity: 0, scale: 1.18 }}
            animate={{
              opacity: isPlaying ? 0.22 : 0.14,
              scale: isPlaying ? 1.24 : 1.18,
            }}
            exit={{ opacity: 0, scale: 1.12 }}
            transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0 w-full h-full object-cover blur-[100px] saturate-125"
          />
        )}
      </AnimatePresence>

      {/* Primary drifting sky-blue aurora orb */}
      <div
        className="aurora-a absolute -top-[22%] -left-[10%] w-[64vw] h-[64vw] rounded-full blur-[130px] transition-[background-color,opacity] duration-1000"
        style={{
          backgroundColor: '#0284c7',
          opacity: isPlaying ? 0.42 : 0.3,
        }}
      />

      {/* Secondary deep-cyan / cobalt aurora orb */}
      <div
        className="aurora-b absolute -bottom-[24%] -right-[8%] w-[60vw] h-[60vw] rounded-full blur-[140px] transition-[background-color,opacity] duration-1000"
        style={{
          backgroundColor: '#0369a1',
          opacity: isPlaying ? 0.45 : 0.32,
        }}
      />

      {/* Central luminous sky halo directly behind the lyric player card */}
      <motion.div
        animate={{
          opacity: isPlaying ? [0.16, 0.24, 0.16] : 0.12,
          scale: isPlaying ? [1, 1.08, 1] : 1,
        }}
        transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[54vw] h-[54vw] max-w-[780px] max-h-[780px] rounded-full blur-[140px]"
        style={{
          backgroundColor: palette.accent || '#38bdf8',
        }}
      />

      {/* Deep midnight sky gradient wash */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#041126]/72 via-[#030b18]/58 to-[#020814]/92" />

      {/* Fine analog grain */}
      <div className="stage-grain absolute inset-0 opacity-[0.028] mix-blend-overlay" />
    </div>
  );
}
