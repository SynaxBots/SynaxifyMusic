import { motion } from 'framer-motion';
import { Disc3, Search } from 'lucide-react';
import type { NavSection } from '../types/lyrics';

interface TopBarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  onOpenSearch: () => void;
}

const NAV_ITEMS: Array<{ id: NavSection; label: string }> = [
  { id: 'player', label: 'Player' },
  { id: 'discover', label: 'Discover' },
  { id: 'library', label: 'Library' },
];

export function TopBar({
  activeSection,
  onSelectSection,
  onOpenSearch,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-sky-200/[0.08] bg-[#030b18]/72 backdrop-blur-xl">
      <div className="mx-auto max-w-[1180px] px-4 sm:px-7 h-16 flex items-center justify-between gap-4">
        {/* Zone 1: Synax Music wordmark */}
        <button
          type="button"
          onClick={() => onSelectSection('player')}
          className="inline-flex items-center gap-2.5 text-left hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-400 to-blue-600 flex items-center justify-center shadow-[0_6px_20px_rgba(56,189,248,0.35)]">
            <Disc3 className="w-4.5 h-4.5 text-[#030b18]" strokeWidth={2.3} />
          </span>
          <span className="font-display text-lg sm:text-xl font-bold tracking-tight text-white">
            Synax <span className="text-sky-400">Music</span>
          </span>
        </button>

        {/* Zone 2: Clean 3-link navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden sm:flex items-center gap-6"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive ? 'text-sky-300' : 'text-sky-100/55 hover:text-white'
                }`}
              >
                {item.label}
                {isActive && (
                  <motion.span
                    layoutId="synax-nav-underline"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute left-0 right-0 bottom-0 h-[2px] rounded-full bg-gradient-to-r from-sky-400 to-cyan-300"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Sky-blue Search trigger */}
        <button
          type="button"
          onClick={onOpenSearch}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-400 text-[#030b18] text-sm font-semibold shadow-[0_6px_22px_rgba(56,189,248,0.3)] hover:bg-sky-300 active:scale-[0.97] transition-all whitespace-nowrap shrink-0 cursor-pointer"
          aria-label="Search songs and lyrics"
        >
          <Search className="w-4 h-4 shrink-0" strokeWidth={2.4} />
          <span>Search</span>
        </button>
      </div>
    </header>
  );
}
