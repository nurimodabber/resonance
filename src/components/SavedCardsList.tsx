import React from 'react';
import { useResonance } from '../context/ResonanceContext';
import { getStackMetaSafe } from '../data/stacks';
import { BookmarkIcon } from './Icons';

interface SavedCardsListProps {
  variant?: 'drawer' | 'page';
}

export const SavedCardsList: React.FC<SavedCardsListProps> = ({ variant = 'drawer' }) => {
  const {
    lang,
    favorites,
    stackMap,
    cards,
    toggleFavorite,
    openCardDirectly,
    navigate,
  } = useResonance();

  const savedCards = favorites
    .map((id) => cards.find((c) => c.id === id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));

  const isDe = lang === 'de';

  if (savedCards.length === 0) {
    if (variant === 'page') {
      return (
        <div className="noble-bezel p-1.5 rounded-[24px]">
          <div className="noble-card rounded-[18px] px-6 py-10 flex flex-col items-center text-center gap-3">
            <span
              className="w-11 h-11 rounded-full flex items-center justify-center"
              style={{ backgroundColor: 'var(--gold-soft)', color: 'var(--gold)' }}
            >
              <BookmarkIcon size={22} />
            </span>
            <p className="text-sm max-w-sm m-0" style={{ color: 'var(--ink-muted)' }}>
              {isDe
                ? 'Noch keine Karten gemerkt. Tippt beim Spielen auf das Lesezeichen-Symbol, um Lieblingskarten hier zu sammeln.'
                : 'No saved cards yet. Tap the bookmark icon while playing to keep favorites here.'}
            </p>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="mt-1 px-4 py-2 rounded-full text-xs font-medium transition-opacity hover:opacity-85 cursor-pointer"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-ink)',
              }}
            >
              {isDe ? 'Gespräch beginnen' : 'Start a conversation'}
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="py-12 text-center text-sm" style={{ color: 'var(--ink-muted)' }}>
        {isDe
          ? 'Noch keine Karten gemerkt. Tippt beim Spielen auf das Lesezeichen-Symbol, um Lieblingskarten hier zu sammeln.'
          : 'No saved cards yet. Tap the bookmark icon while playing to keep favorites here.'}
      </div>
    );
  }

  return (
    <div className={variant === 'page' ? 'grid grid-cols-1 md:grid-cols-2 gap-3.5' : 'space-y-3'}>
      {savedCards.map((card) => {
        const stack = getStackMetaSafe(stackMap, card.stackId);
        return (
          <div key={card.id} className="noble-bezel p-1 rounded-2xl">
            <div className="noble-card rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span
                  className="inline-flex items-center gap-1.5 text-xs"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: stack.accent }}
                  />
                  {isDe ? stack.nameDe : stack.nameEn}
                </span>
                <button
                  type="button"
                  onClick={() => toggleFavorite(card.id)}
                  aria-label={isDe ? 'Aus gemerkten Karten entfernen' : 'Remove saved card'}
                  className="p-1 rounded-full hover:bg-[var(--elevated)] cursor-pointer"
                  style={{ color: 'var(--gold)' }}
                >
                  <BookmarkIcon size={14} filled />
                </button>
              </div>

              <button
                type="button"
                onClick={() => openCardDirectly(card.id)}
                className="text-left w-full font-serif-card text-base leading-snug hover:opacity-80 cursor-pointer"
                style={{ color: 'var(--ink)' }}
              >
                {isDe ? card.de : card.en}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};
