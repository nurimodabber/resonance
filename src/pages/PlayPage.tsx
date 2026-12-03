import React, { useEffect, useMemo } from 'react';
import { motion } from 'motion/react';
import { CardDeck } from '../components/CardDeck';
import { ChevronLeftIcon, ConcentricLogo, EmbossedNonagonPaper } from '../components/Icons';
import { useResonance } from '../context/ResonanceContext';
import type { QuoteSubdeck } from '../types/deck';
import { triggerHaptic } from '../utils/audio';
import { HomePage } from './HomePage';

export const PlayPage: React.FC = () => {
  const {
    lang,
    toggleLang,
    stackMap,
    playMode,
    hasActiveSession,
    sessionQueue,
    sessionIndex,
    sessionResonatedCount,
    transitionMeta,
    startPlay,
    advanceCard,
    undoCard,
    reshuffleSession,
    resetToSetup,
    recordImplicitResonance,
    isFavorite,
    toggleFavorite,
  } = useResonance();

  const activeCard = sessionQueue[sessionIndex] ?? null;
  const remainingCount = Math.max(0, sessionQueue.length - sessionIndex);

  const isQuoteFocus = useMemo(() => {
    return (
      (playMode.type === 'stacks' || playMode.type === 'guided') &&
      playMode.stackIds.length === 1 &&
      playMode.stackIds[0] === 'quotes'
    );
  }, [playMode]);

  const activeSubdeck: QuoteSubdeck | 'all' =
    (playMode.type === 'stacks' || playMode.type === 'guided') && playMode.quoteSubdeck
      ? playMode.quoteSubdeck
      : 'all';

  const handleAdvance = (vote: -1 | 0 | 1) => {
    if (!activeCard) return;
    triggerHaptic(10);
    advanceCard(vote);
  };

  const handleUndo = () => {
    if (sessionIndex <= 0) return;
    triggerHaptic(6);
    undoCard();
  };

  const handleToggleFavoriteWithSignal = (cardId: string) => {
    if (!isFavorite(cardId)) {
      recordImplicitResonance(cardId);
    }
    toggleFavorite(cardId);
  };

  // Keyboard ergonomics on desktop while a session is active
  useEffect(() => {
    if (!hasActiveSession) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea, select')) return;
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        if (activeCard) handleAdvance(0);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleUndo();
      } else if (e.key.toLowerCase() === 'l') {
        toggleLang();
      } else if (e.key.toLowerCase() === 'f' && activeCard) {
        handleToggleFavoriteWithSignal(activeCard.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!hasActiveSession) {
    return <HomePage />;
  }

  const setQuoteFilter = (subdeck: QuoteSubdeck | 'all') => {
    if (playMode.type === 'guided') {
      startPlay({
        ...playMode,
        stackIds: ['quotes'],
        quoteSubdeck: subdeck,
        ruhiChapter: 'all',
      });
      return;
    }
    startPlay({
      type: 'stacks',
      stackIds: ['quotes'],
      quoteSubdeck: subdeck,
      ruhiChapter: 'all',
    });
  };

  const isDe = lang === 'de';
  const currentPosition = Math.min(sessionIndex + 1, sessionQueue.length);

  return (
    <main className="candlelight-halo min-h-[calc(100dvh-60px)] w-full px-3 sm:px-6 lg:px-10 pt-2 pb-[96px] md:pt-2 md:pb-6 flex flex-col justify-between gap-3">
      {/* Quiet Sub-Header */}
      <div className="relative z-30 shrink-0 w-full max-w-[min(95vw,1040px)] mx-auto flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={resetToSetup}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium transition-colors hover:bg-[var(--elevated)] cursor-pointer"
          style={{ color: 'var(--ink-muted)' }}
        >
          <ChevronLeftIcon size={14} />
          <span>{isDe ? 'Neue Runde' : 'New round'}</span>
        </button>

        {/* Quotes Subfolder Switcher (only visible inside Quotes-only mode) */}
        {isQuoteFocus ? (
          <div
            className="inline-flex p-0.5 rounded-full text-xs"
            style={{ backgroundColor: 'var(--subtle)', border: '1px solid var(--border)' }}
          >
            {(
              [
                ['all', isDe ? 'Alle' : 'All'],
                ['general', isDe ? 'Allgemein' : 'General'],
                ['ruhi', isDe ? 'Ruhi Buch 1' : 'Ruhi Book 1'],
              ] as const
            ).map(([key, label]) => {
              const active = activeSubdeck === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setQuoteFilter(key)}
                  className="relative px-3 py-1 rounded-full font-medium transition-colors cursor-pointer"
                  style={{
                    color: active ? 'var(--accent-ink)' : 'var(--ink-muted)',
                  }}
                >
                  {active && (
                    <motion.span
                      layoutId="quotes-subdeck-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-full"
                      style={{ backgroundColor: 'var(--accent)' }}
                    />
                  )}
                  <span className="relative z-10">{label}</span>
                </button>
              );
            })}
          </div>
        ) : (
          activeCard && (
            <span
              className="text-xs tabular-nums px-3 py-1 rounded-full"
              style={{
                color: 'var(--ink-soft)',
                backgroundColor: 'var(--subtle)',
                border: '1px solid var(--border)',
              }}
            >
              {currentPosition} / {sessionQueue.length}
            </span>
          )
        )}
      </div>

      {/* Main Stack Stage */}
      <div className="flex-1 min-h-0 flex flex-col justify-center w-full">
        {activeCard ? (
          <CardDeck
            card={activeCard}
            nextCard={sessionQueue[sessionIndex + 1] ?? null}
            remainingCount={remainingCount}
            lang={lang}
            canUndo={sessionIndex > 0}
            isFavorite={isFavorite(activeCard.id)}
            showPhaseIndicator={!isQuoteFocus}
            transitionMeta={transitionMeta}
            stackMap={stackMap}
            onAdvance={handleAdvance}
            onUndo={handleUndo}
            onToggleFavorite={() => handleToggleFavoriteWithSignal(activeCard.id)}
            onDigDeeper={() => recordImplicitResonance(activeCard.id)}
          />
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="max-w-[min(94vw,600px)] mx-auto w-full"
          >
            <div
              className="noble-bezel p-1.5 rounded-[28px]"
              style={{ borderColor: 'var(--deck-edge-border-strong)' }}
            >
              <div className="noble-card relative overflow-hidden rounded-[22px] p-8 sm:p-11 text-center space-y-5">
                <EmbossedNonagonPaper
                  className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-0 w-[340px] h-[340px] opacity-[0.6]"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-3 sm:inset-3.5 z-[1] rounded-[15px] border"
                  style={{ borderColor: 'var(--gold-hairline)' }}
                />

                <div className="relative z-10 flex justify-center">
                  <ConcentricLogo size={42} />
                </div>

                <div className="relative z-10 space-y-2">
                  <h2 className="font-serif-card text-2xl sm:text-[1.75rem] font-medium m-0">
                    {isDe ? 'Ein schöner Abschluss' : 'A good place to pause'}
                  </h2>
                  <p
                    className="text-sm leading-relaxed max-w-md mx-auto m-0 text-pretty"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {sessionResonatedCount > 0
                      ? isDe
                        ? `${sessionResonatedCount} ${
                            sessionResonatedCount === 1 ? 'Karte hat euch bewegt' : 'Karten haben euch bewegt'
                          }. Nehmt mit, was nachklingt – oder startet eine neue Runde.`
                        : `${sessionResonatedCount} ${
                            sessionResonatedCount === 1 ? 'card resonated' : 'cards resonated'
                          }. Carry forward what lingers, or start a fresh round.`
                      : isDe
                        ? 'Nehmt mit, was aus eurem Gespräch nachklingt – oder startet eine neue Runde.'
                        : 'Carry forward what lingered from your conversation, or start a fresh round.'}
                  </p>
                </div>

                <div className="relative z-10 pt-2 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={resetToSetup}
                    className="px-5 py-2.5 rounded-full text-xs sm:text-sm font-medium cursor-pointer transition-colors hover:opacity-85"
                    style={{ backgroundColor: 'var(--elevated)', color: 'var(--ink)' }}
                  >
                    {isDe ? 'Neue Runde' : 'New round'}
                  </button>
                  <button
                    type="button"
                    onClick={reshuffleSession}
                    className="px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold cursor-pointer transition-opacity hover:opacity-90"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                  >
                    {isDe ? 'Noch einmal mischen' : 'Shuffle another round'}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </div>
    </main>
  );
};
