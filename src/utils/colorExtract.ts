import type { AlbumPalette } from '../types/lyrics';

export const SAGE_DEFAULT_PALETTE: AlbumPalette = {
  primary: '#356e5d',
  secondary: '#dfece7',
  accent: '#2f6656',
  glow: 'rgba(53, 110, 93, 0.22)',
  isDark: false,
};

export const MINT_DEFAULT_PALETTE = SAGE_DEFAULT_PALETTE;

export function getFallbackPalette(): AlbumPalette {
  return SAGE_DEFAULT_PALETTE;
}

export async function extractAlbumPalette(): Promise<AlbumPalette> {
  return SAGE_DEFAULT_PALETTE;
}
