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
    <header className="sticky top-0 z-40 w-full px-4 sm:px-6 pt-3.5 pb-1">
      <div className="mx-auto max-w-[960px] droplet-card rounded-2xl px-4 sm:px-5 h-14 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => onSelectSection('player')}
          className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span className="w-8 h-8 rounded-xl droplet-btn-primary flex items-center justify-center shrink-0">
            <Disc3 className="w-4 h-4 text-white" strokeWidth={2.3} />
          </span>
          <span className="font-display text-[17px] sm:text-lg font-extrabold tracking-tight text-[#142621]">
            Synax <span className="text-[#356e5d]">Music</span>
          </span>
        </button>

        <nav
          aria-label="Primary navigation"
          className="hidden sm:flex items-center gap-1 p-1 rounded-xl droplet-inset"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`px-4 py-1.5 rounded-lg text-[13px] font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-white text-[#275648] border border-[#0f1c22]/15 shadow-[3px_5px_12px_-3px_rgba(8,16,22,0.24),0_1px_3px_rgba(0,0,0,0.12)]'
                    : 'text-[#557067] hover:text-[#142621]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={onOpenSearch}
          className="droplet-btn-primary inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          aria-label="Search songs and lyrics"
        >
          <Search className="w-3.5 h-3.5 shrink-0" strokeWidth={2.4} />
          <span>Search</span>
        </button>
      </div>
    </header>
  );
}
