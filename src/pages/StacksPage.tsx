import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckIcon,
  ChevronRightIcon,
  EmbossedNonagonPaper,
  StackArtwork,
} from '../components/Icons';
import { useResonance } from '../context/ResonanceContext';
import type { StackId } from '../types/deck';

const STACK_SPRING = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 26,
};

const ENTRANCE_SPRING = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 28,
};

const gridVariants = {
  hidden: {},
  show: {
    transition: {
      staggerChildren: 0.04,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 14, scale: 0.98 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: ENTRANCE_SPRING,
  },
};

const layer3Variants = {
  rest: { y: 0, rotate: 0, transition: STACK_SPRING },
  hover: { y: -3, rotate: -1.2, transition: STACK_SPRING },
  tap: { y: -1, rotate: -0.6, transition: STACK_SPRING },
};

const layer2Variants = {
  rest: { y: 0, rotate: 0, transition: STACK_SPRING },
  hover: { y: -2, rotate: 0.9, transition: STACK_SPRING },
  tap: { y: -1, rotate: 0.4, transition: STACK_SPRING },
};

const layer1Variants = {
  rest: { y: 0, transition: STACK_SPRING },
  hover: { y: -1, transition: STACK_SPRING },
  tap: { y: 0, transition: STACK_SPRING },
};

const frontCardVariants = {
  rest: { y: 0, scale: 1, transition: STACK_SPRING },
  hover: { y: -6, scale: 1, transition: STACK_SPRING },
  tap: { y: -2, scale: 0.985, transition: STACK_SPRING },
};

export const StacksPage: React.FC = () => {
  const { lang, stacks, cards, startPlay } = useResonance();
  const [selectedStacks, setSelectedStacks] = useState<StackId[]>([]);

  const isDe = lang === 'de';

  const visibleStacks = useMemo(
    () => stacks.filter((s) => !s.archived).slice().sort((a, b) => a.ring - b.ring),
    [stacks],
  );

  const stackCounts = useMemo(() => {
    const counts: Record<StackId, number> = {};
    for (const s of visibleStacks) counts[s.id] = 0;
    for (const c of cards) {
      if (!c.archived && c.kind !== 'wildcard') {
        counts[c.stackId] = (counts[c.stackId] || 0) + 1;
      }
    }
    return counts;
  }, [visibleStacks, cards]);

  const toggleSelect = (id: StackId, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSelectedStacks((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleOpenStack = (id: StackId) => {
    if (selectedStacks.length > 0) {
      toggleSelect(id);
      return;
    }
    startPlay({
      type: 'stacks',
      stackIds: [id],
      quoteSubdeck: id === 'quotes' ? 'all' : undefined,
      ruhiChapter: 'all',
    });
  };

  const handleStartMix = () => {
    if (selectedStacks.length === 0) return;
    startPlay({
      type: 'stacks',
      stackIds: selectedStacks,
      quoteSubdeck: selectedStacks.includes('quotes') ? 'all' : undefined,
      ruhiChapter: 'all',
    });
  };

  return (
    <main className="candlelight-halo max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-10 pt-4 pb-32 md:py-5 md:pb-10 space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3 px-1">
        <h1 className="font-serif-card text-[1.45rem] sm:text-[1.75rem] font-medium tracking-[-0.015em] leading-[1.15] m-0">
          {isDe ? 'Alle Stapel' : 'All stacks'}
        </h1>
        <p className="text-xs sm:text-sm m-0" style={{ color: 'var(--ink-muted)' }}>
          {isDe
            ? 'Direkt öffnen oder mehrere Stapel kombinieren.'
            : 'Open any stack directly, or combine several.'}
        </p>
      </header>

      <motion.div
        variants={gridVariants}
        initial="hidden"
        animate="show"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-5 pt-1"
      >
        {visibleStacks.map((stack) => {
          const selected = selectedStacks.includes(stack.id);
          const count = stackCounts[stack.id] || 0;

          return (
            <motion.div key={stack.id} variants={itemVariants}>
              <motion.div
                className="relative pt-3.5 pb-1.5"
                initial="rest"
                animate="rest"
                whileHover="hover"
                whileTap="tap"
              >
                {/* 3 Physical Layered Card Edges Above */}
                <motion.div
                  aria-hidden="true"
                  variants={layer3Variants}
                  className="pointer-events-none absolute top-0 inset-x-7 h-5 rounded-t-[16px]"
                  style={{
                    backgroundColor: 'var(--deck-edge-2)',
                    border: '1px solid var(--deck-edge-border)',
                    opacity: 0.78,
                  }}
                />
                <motion.div
                  aria-hidden="true"
                  variants={layer2Variants}
                  className="pointer-events-none absolute top-1.5 inset-x-4.5 h-5 rounded-t-[18px]"
                  style={{
                    backgroundColor: 'var(--deck-edge-1)',
                    border: '1px solid var(--deck-edge-border)',
                    opacity: 0.9,
                  }}
                />
                <motion.div
                  aria-hidden="true"
                  variants={layer1Variants}
                  className="pointer-events-none absolute top-3 inset-x-2.5 h-5 rounded-t-[20px]"
                  style={{
                    backgroundColor: 'var(--deck-bezel)',
                    border: '1px solid var(--deck-edge-border-strong)',
                    opacity: 0.98,
                  }}
                />

                {/* Bottom Layered Deck Thickness Hint */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-0 inset-x-3 h-4 rounded-b-[20px]"
                  style={{
                    backgroundColor: 'var(--deck-edge-1)',
                    border: '1px solid var(--deck-edge-border)',
                    opacity: 0.88,
                  }}
                />

                {/* Double-Bezel Front Deck Card */}
                <motion.div
                  variants={frontCardVariants}
                  onClick={() => handleOpenStack(stack.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleOpenStack(stack.id);
                    }
                  }}
                  className="relative noble-bezel p-1 rounded-[24px] cursor-pointer"
                  style={{
                    borderColor: selected ? 'var(--accent)' : undefined,
                    boxShadow: selected
                      ? '0 0 0 1px var(--accent), var(--shadow-card)'
                      : undefined,
                  }}
                >
                  <div className="noble-card relative overflow-hidden rounded-[20px] p-5 sm:p-5 lg:p-6 min-h-[212px] flex flex-col justify-between">
                    {/* Corner Mix-Selection Toggle */}
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.1 }}
                      whileTap={{ scale: 0.88 }}
                      transition={STACK_SPRING}
                      onClick={(e) => toggleSelect(stack.id, e)}
                      aria-label={
                        selected
                          ? isDe
                            ? `${stack.nameDe} abwählen`
                            : `Deselect ${stack.nameEn}`
                          : isDe
                            ? `${stack.nameDe} zum Kombinieren auswählen`
                            : `Select ${stack.nameEn} to combine`
                      }
                      className="absolute top-4 right-4 z-20 w-6 h-6 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      style={{
                        backgroundColor: selected ? 'var(--accent)' : 'var(--elevated)',
                        color: selected ? 'var(--accent-ink)' : 'var(--ink-muted)',
                        border: `1px solid ${selected ? 'var(--accent)' : 'var(--border-strong)'}`,
                      }}
                    >
                      {selected && <CheckIcon size={12} />}
                    </motion.button>

                    {/* Upper/Middle Icon Stage */}
                    <div
                      className="relative flex-1 w-full flex items-center justify-center min-h-[72px]"
                      style={{ color: 'var(--gold)' }}
                    >
                      <EmbossedNonagonPaper
                        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-0 w-[216px] h-[216px] sm:w-[236px] sm:h-[236px]"
                      />
                      <StackArtwork
                        stackId={stack.id}
                        iconId={stack.iconId}
                        size={42}
                        className="relative z-10 w-9 h-9 lg:w-11 lg:h-11"
                      />
                    </div>

                    {/* Hairline Frame */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-2.5 z-[1] rounded-[14px] border"
                      style={{ borderColor: 'var(--gold-hairline)' }}
                    />

                    {/* Editorial Footer */}
                    <div className="relative z-10 w-full flex items-center justify-between gap-3 pt-1 text-left">
                      <h2 className="font-serif-card text-[clamp(1.02rem,1.25vw,1.24rem)] font-medium leading-tight text-balance m-0 min-w-0">
                        {isDe ? stack.nameDe : stack.nameEn}
                      </h2>
                      <span
                        className="shrink-0 font-serif-card text-lg lg:text-xl tabular-nums leading-none"
                        style={{ color: 'var(--gold)' }}
                      >
                        {count}
                      </span>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            </motion.div>
          );
        })}
      </motion.div>

      {/* Floating Multi-Stack Mix Action Pill */}
      <AnimatePresence>
        {selectedStacks.length > 0 && (
          <motion.div
            key="mix-pill"
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.95 }}
            transition={STACK_SPRING}
            className="fixed bottom-[92px] md:bottom-6 left-1/2 -translate-x-1/2 z-30"
          >
            <div
              className="inline-flex items-center gap-2 p-1.5 rounded-full"
              style={{
                backgroundColor: 'var(--subtle)',
                border: '1px solid var(--border-strong)',
                boxShadow: 'var(--shadow-card)',
              }}
            >
              <button
                type="button"
                onClick={() => setSelectedStacks([])}
                className="px-4 py-2 rounded-full text-xs font-medium hover:bg-[var(--elevated)] cursor-pointer"
                style={{ color: 'var(--ink-muted)' }}
              >
                {isDe ? 'Aufheben' : 'Clear'}
              </button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                transition={STACK_SPRING}
                onClick={handleStartMix}
                className="px-5 py-2 rounded-full text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
              >
                <span>
                  {isDe
                    ? `${selectedStacks.length} Stapel spielen`
                    : `Play ${selectedStacks.length} ${selectedStacks.length === 1 ? 'stack' : 'stacks'}`}
                </span>
                <ChevronRightIcon size={14} />
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
};
