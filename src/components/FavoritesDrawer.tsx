import React, { useEffect } from 'react';
import { motion } from 'motion/react';
import { useResonance } from '../context/ResonanceContext';
import { CloseIcon } from './Icons';
import { SavedCardsList } from './SavedCardsList';

export const FavoritesDrawer: React.FC = () => {
  const { lang, favorites, cards, setFavoritesOpen } = useResonance();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFavoritesOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setFavoritesOpen]);

  const savedCount = favorites.filter((id) => cards.some((c) => c.id === id)).length;
  const isDe = lang === 'de';

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={isDe ? 'Gemerkte Karten' : 'Saved cards'}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="hidden md:flex fixed inset-0 z-50 justify-end"
      style={{ backgroundColor: 'var(--scrim)' }}
      onClick={() => setFavoritesOpen(false)}
    >
      <motion.aside
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', stiffness: 360, damping: 34 }}
        className="w-full max-w-md h-full flex flex-col p-5 sm:p-6 overflow-y-auto"
        style={{
          backgroundColor: 'var(--bg)',
          borderLeft: '1px solid var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between pb-4 border-b"
          style={{ borderColor: 'var(--border)' }}
        >
          <div>
            <h2 className="font-serif-card text-xl font-medium m-0">
              {isDe ? 'Gemerkte Karten' : 'Saved cards'}
            </h2>
            <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--ink-muted)' }}>
              {savedCount}{' '}
              {savedCount === 1
                ? isDe
                  ? 'Karte'
                  : 'card'
                : isDe
                  ? 'Karten'
                  : 'cards'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setFavoritesOpen(false)}
            aria-label={isDe ? 'Schließen' : 'Close'}
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--elevated)] cursor-pointer"
            style={{ color: 'var(--ink-muted)' }}
          >
            <CloseIcon size={16} />
          </button>
        </div>

        <div className="flex-1 py-4">
          <SavedCardsList variant="drawer" />
        </div>
      </motion.aside>
    </motion.div>
  );
};
