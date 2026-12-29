import { useState } from 'react';
import { Disc3 } from 'lucide-react';
import { sanitizeHttpsUrl } from '../utils/lyricsParser';

interface VinylArtworkProps {
  title: string;
  artist: string;
  image: string;
  isPlaying?: boolean;
  compact?: boolean;
  fill?: boolean;
}

export function VinylArtwork({
  title,
  artist,
  image,
  compact = false,
  fill = false,
}: VinylArtworkProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const safeImage = sanitizeHttpsUrl(image);
  const showFallback = !safeImage || imgFailed;

  return (
    <div
      className={`relative select-none overflow-hidden bg-[#e3eee9] ${
        fill
          ? 'w-full h-full rounded-2xl'
          : compact
          ? 'w-12 h-12 shrink-0 rounded-xl'
          : 'w-full aspect-square rounded-2xl'
      }`}
      style={{
        boxShadow:
          '5px 8px 18px -6px rgba(24, 54, 45, 0.22), -3px -3px 10px rgba(255, 255, 255, 0.92), 0 0 0 1px rgba(255, 255, 255, 0.9)',
      }}
    >
      {showFallback ? (
        <div
          className="w-full h-full flex items-center justify-center"
          style={{
            background: 'linear-gradient(145deg, #e7f2ed 0%, #cfe2da 100%)',
          }}
        >
          <Disc3
            className={`${compact || fill ? 'w-6 h-6' : 'w-12 h-12'} text-[#356e5d]`}
            strokeWidth={1.8}
          />
        </div>
      ) : (
        <img
          src={safeImage}
          alt={`${title} by ${artist} cover`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-transparent to-white/22"
      />
    </div>
  );
}
