import React from 'react';
import { SavedCardsList } from '../components/SavedCardsList';
import { useResonance } from '../context/ResonanceContext';

export const SavedPage: React.FC = () => {
  const { lang, favorites, cards } = useResonance();

  const savedCount = favorites.filter((id) => cards.some((c) => c.id === id)).length;
  const isDe = lang === 'de';

  return (
    <main className="candlelight-halo max-w-3xl w-full mx-auto px-4 sm:px-6 lg:px-10 pt-4 pb-32 md:py-6 md:pb-12 space-y-5">
      <header className="space-y-1">
        <h1 className="font-serif-card text-[1.45rem] sm:text-[1.7rem] font-medium tracking-[-0.015em] leading-[1.15] m-0">
          {isDe ? 'Gemerkte Karten' : 'Saved cards'}
        </h1>
        <p className="text-xs m-0" style={{ color: 'var(--ink-muted)' }}>
          {savedCount}{' '}
          {savedCount === 1
            ? isDe
              ? 'Karte'
              : 'card'
            : isDe
              ? 'Karten'
              : 'cards'}
        </p>
      </header>

      <SavedCardsList variant="page" />
    </main>
  );
};
