import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  ConcentricLogo,
  EmbossedNonagonPaper,
  EyeIcon,
  StackArtwork,
} from '../components/Icons';
import { useResonance } from '../context/ResonanceContext';
import type { CardItem, CardPhase, JourneyLength, StackId } from '../types/deck';
import { computePhaseBreakdown, getCardPhase } from '../utils/deckEngine';

const SPRING = {
  type: 'spring' as const,
  stiffness: 340,
  damping: 28,
};

const SOFT_EASE = [0.22, 1, 0.36, 1] as const;

const TOPIC_LAYER_2 = {
  rest: { y: 0, scale: 0.96 },
  hover: { y: -3, scale: 0.975, transition: SPRING },
};

const TOPIC_LAYER_1 = {
  rest: { y: 0, scale: 0.985 },
  hover: { y: -1.5, scale: 0.995, transition: SPRING },
};

const TOPIC_FRONT = {
  rest: { y: 0 },
  hover: { y: -2, transition: SPRING },
};

type SetupStage = 'landing' | 'topics' | 'length';

const MIN_MINUTES = 10;
const MAX_MINUTES = 120;
const OPEN_SENTINEL = 125;
const MINUTE_STEP = 5;

function minutesToCardCount(minutes: number): JourneyLength {
  if (minutes >= OPEN_SENTINEL) return 'all';
  return Math.max(4, Math.round(minutes / 3));
}

function cardCountToMinutes(length: JourneyLength): number {
  if (length === 'all') return OPEN_SENTINEL;
  return Math.max(MIN_MINUTES, Math.min(MAX_MINUTES, Math.round((length * 3) / MINUTE_STEP) * MINUTE_STEP));
}

export const HomePage: React.FC = () => {
  const { lang, stacks, cards, playMode, startPlay } = useResonance();
  const isDe = lang === 'de';

  const allCategories = useMemo(
    () => stacks.filter((s) => !s.archived).slice().sort((a, b) => a.ring - b.ring),
    [stacks],
  );

  const [stage, setStage] = useState<SetupStage>('landing');
  const [selectedStackIds, setSelectedStackIds] = useState<StackId[]>([]);
  const [selectedMinutes, setSelectedMinutes] = useState<number>(() =>
    playMode.type === 'guided' ? cardCountToMinutes(playMode.length) : 45,
  );
  const [previewStackId, setPreviewStackId] = useState<StackId | null>(null);
  const [previewSeed, setPreviewSeed] = useState(0);

  useEffect(() => {
    if (!previewStackId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewStackId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewStackId]);

  const previewStack = useMemo(
    () => (previewStackId ? allCategories.find((s) => s.id === previewStackId) ?? null : null),
    [previewStackId, allCategories],
  );

  const previewSamples = useMemo(() => {
    if (!previewStackId) return [];
    const pool = cards.filter(
      (c) => !c.archived && c.stackId === previewStackId && c.kind !== 'wildcard',
    );
    if (pool.length === 0) return [];

    if (previewStackId === 'quotes') {
      const start = (previewSeed * 3) % pool.length;
      const picked: CardItem[] = [];
      for (let i = 0; i < Math.min(3, pool.length); i++) {
        picked.push(pool[(start + i) % pool.length]);
      }
      return picked.map((card) => ({
        card,
        tagDe: card.author || 'Zitat',
        tagEn: card.author || 'Quote',
      }));
    }

    const p1 = pool.filter((c) => getCardPhase(c) === 1);
    const pMid = pool.filter((c) => {
      const ph = getCardPhase(c);
      return ph === 2 || ph === 3;
    });
    const p4 = pool.filter((c) => getCardPhase(c) === 4);

    const pickFrom = (list: CardItem[], fallback: CardItem[]) => {
      const src = list.length > 0 ? list : fallback;
      return src[previewSeed % src.length];
    };

    const s1 = pickFrom(p1, pool);
    const s2 = pickFrom(
      pMid.filter((c) => c.id !== s1.id),
      pool.filter((c) => c.id !== s1.id),
    );
    const s3 = pickFrom(
      p4.filter((c) => c.id !== s1.id && c.id !== s2.id),
      pool.filter((c) => c.id !== s1.id && c.id !== s2.id),
    );

    return [
      s1 ? { card: s1, tagDe: 'Ankommen', tagEn: 'Arrive' } : null,
      s2 ? { card: s2, tagDe: 'Vertiefen', tagEn: 'Deepen' } : null,
      s3 ? { card: s3, tagDe: 'Mitnehmen', tagEn: 'Land' } : null,
    ].filter((x): x is { card: CardItem; tagDe: string; tagEn: string } => Boolean(x));
  }, [previewStackId, previewSeed, cards]);

  const activeSelectedIds = useMemo(() => {
    const valid = new Set(allCategories.map((s) => s.id));
    return selectedStackIds.filter((id) => valid.has(id));
  }, [selectedStackIds, allCategories]);

  const quotesSelected = activeSelectedIds.includes('quotes');
  const nonQuoteSelectedIds = useMemo(
    () => activeSelectedIds.filter((id) => id !== 'quotes'),
    [activeSelectedIds],
  );

  const availableByPhase = useMemo(() => {
    const selectedSet = new Set(nonQuoteSelectedIds);
    const counts: Record<CardPhase, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
    for (const c of cards) {
      if (!c.archived && c.kind === 'question' && selectedSet.has(c.stackId)) {
        counts[getCardPhase(c)] += 1;
      }
    }
    return counts;
  }, [cards, nonQuoteSelectedIds]);

  const totalMatchingQuotes = useMemo(() => {
    return cards.filter((c) => !c.archived && c.stackId === 'quotes').length;
  }, [cards]);

  const totalAvailableCount =
    nonQuoteSelectedIds.length > 0
      ? availableByPhase[1] + availableByPhase[2] + availableByPhase[3] + availableByPhase[4]
      : totalMatchingQuotes;

  const targetLength: JourneyLength = minutesToCardCount(selectedMinutes);
  const resolvedCardCount =
    targetLength === 'all' ? totalAvailableCount : Math.min(targetLength, totalAvailableCount);

  const phaseBreakdown = useMemo(
    () => computePhaseBreakdown(targetLength, availableByPhase),
    [targetLength, availableByPhase],
  );

  const allCategoriesSelected =
    allCategories.length > 0 && activeSelectedIds.length === allCategories.length;

  const toggleTopic = (id: StackId) => {
    setSelectedStackIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleAllTopics = () => {
    if (allCategoriesSelected) {
      setSelectedStackIds([]);
    } else {
      setSelectedStackIds(allCategories.map((s) => s.id));
    }
  };

  const handleStartGuided = () => {
    const chosen =
      activeSelectedIds.length > 0 ? activeSelectedIds : allCategories.map((s) => s.id);
    startPlay({
      type: 'guided',
      stackIds: chosen,
      length: targetLength,
      includeQuotes: chosen.includes('quotes'),
      quoteSubdeck: 'all',
      ruhiChapter: 'all',
    });
  };

  const phaseMeta: { phase: CardPhase; labelDe: string; labelEn: string }[] = [
    { phase: 1, labelDe: 'Ankommen', labelEn: 'Arrive' },
    { phase: 2, labelDe: 'Entdecken', labelEn: 'Explore' },
    { phase: 3, labelDe: 'Vertiefen', labelEn: 'Deepen' },
    { phase: 4, labelDe: 'Mitnehmen', labelEn: 'Land' },
  ];

  const sliderPct = ((selectedMinutes - MIN_MINUTES) / (OPEN_SENTINEL - MIN_MINUTES)) * 100;

  const timeHeadline =
    selectedMinutes >= OPEN_SENTINEL
      ? isDe
        ? 'Offen'
        : 'Open-ended'
      : isDe
        ? `${selectedMinutes} Min.`
        : `${selectedMinutes} min`;

  const moodLabel =
    selectedMinutes >= OPEN_SENTINEL
      ? isDe
        ? 'Alle passenden Karten'
        : 'All matching cards'
      : selectedMinutes <= 20
        ? isDe
          ? 'Kurz & lebendig'
          : 'Short & lively'
        : selectedMinutes <= 55
          ? isDe
            ? 'Entspannter Abend'
            : 'Unhurried evening'
          : isDe
            ? 'Langer Abend'
            : 'Long evening';

  const quickStops: { minutes: number; label: string }[] = [
    { minutes: 10, label: isDe ? '10 Min.' : '10 min' },
    { minutes: 30, label: isDe ? '30 Min.' : '30 min' },
    { minutes: 45, label: isDe ? '45 Min.' : '45 min' },
    { minutes: 90, label: isDe ? '90 Min.' : '90 min' },
    { minutes: OPEN_SENTINEL, label: isDe ? 'Offen' : 'Open' },
  ];

  const renderStepIndicator = (activeStep: 1 | 2) => (
    <div
      className="flex items-center gap-2"
      aria-label={isDe ? `Schritt ${activeStep} von 2` : `Step ${activeStep} of 2`}
    >
      <span
        className="h-1 rounded-full transition-all duration-300"
        style={{
          width: activeStep === 1 ? 24 : 12,
          backgroundColor: activeStep === 1 ? 'var(--gold)' : 'var(--border-strong)',
        }}
      />
      <span
        className="h-1 rounded-full transition-all duration-300"
        style={{
          width: activeStep === 2 ? 24 : 12,
          backgroundColor: activeStep === 2 ? 'var(--gold)' : 'var(--border-strong)',
        }}
      />
    </div>
  );

  return (
    <main className="candlelight-halo min-h-[calc(100dvh-60px)] w-full max-w-6xl mx-auto px-4 sm:px-6 pt-2 pb-22 md:py-3 flex flex-col justify-center">
      <AnimatePresence mode="wait" initial={false}>
        {stage === 'landing' && (
          <motion.section
            key="stage-landing"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.24, ease: SOFT_EASE }}
            className="relative w-full max-w-xl mx-auto py-10 sm:py-16 text-center flex flex-col items-center gap-7"
          >
            {/* Subtle centered watermark floating on the canvas */}
            <EmbossedNonagonPaper
              className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-0 w-[min(86vw,420px)] h-[min(86vw,420px)] opacity-[0.36]"
            />

            <div className="relative z-10 flex justify-center">
              <ConcentricLogo size={58} />
            </div>

            <div className="relative z-10 space-y-2.5 max-w-lg mx-auto">
              <h1 className="font-serif-card text-[clamp(2.35rem,5.4vw,3.75rem)] font-medium leading-[1.08] tracking-[-0.02em] text-balance m-0">
                Resonance
              </h1>
              <p
                className="text-[11px] sm:text-xs font-medium uppercase tracking-[0.22em] m-0"
                style={{ color: 'var(--gold)' }}
              >
                {isDe ? 'Echte Gespräche' : 'Meaningful conversation'}
              </p>
            </div>

            <div className="relative z-10 pt-2">
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                transition={SPRING}
                onClick={() => setStage('topics')}
                className="min-h-[50px] px-8 py-3 rounded-full text-sm sm:text-[15px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-opacity hover:opacity-92"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-ink)',
                  boxShadow: 'var(--shadow-stack)',
                }}
              >
                <span>{isDe ? 'Gespräch beginnen' : 'Start a conversation'}</span>
                <ChevronRightIcon size={16} />
              </motion.button>
            </div>
          </motion.section>
        )}

        {stage === 'topics' && (
          <motion.section
            key="stage-topics"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.22, ease: SOFT_EASE }}
            className="w-full max-w-5xl mx-auto space-y-3 sm:space-y-4"
          >
            {/* Editorial Header: Serif Heading + Quiet Hairline All/Clear Pill */}
            <div className="flex items-end justify-between gap-4 px-1">
              <h1 className="font-serif-card text-[clamp(1.35rem,2.4vw,1.85rem)] font-medium m-0 leading-[1.12] tracking-[-0.015em]">
                {isDe ? 'Worüber möchtet ihr sprechen?' : 'What would you like to talk about?'}
              </h1>

              <button
                type="button"
                onClick={toggleAllTopics}
                className="px-3 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer shrink-0"
                style={{
                  backgroundColor: allCategoriesSelected ? 'var(--accent-soft)' : 'transparent',
                  borderColor: allCategoriesSelected ? 'var(--accent-border)' : 'var(--border)',
                  color: allCategoriesSelected ? 'var(--accent)' : 'var(--ink-muted)',
                }}
              >
                {allCategoriesSelected
                  ? isDe
                    ? 'Alle abwählen'
                    : 'Clear all'
                  : isDe
                    ? 'Alle auswählen'
                    : 'Select all'}
              </button>
            </div>

            {/* Viewport-Fitted 6-Deck Tactile Stationery Grid: Zero Scroll Desktop & Mobile */}
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
              {allCategories.map((stack) => {
                const selected = activeSelectedIds.includes(stack.id);
                return (
                  <motion.div
                    key={stack.id}
                    className="relative pt-2.5 pb-1"
                    animate={{ y: selected ? -3 : 0 }}
                    whileTap={{ scale: 0.985 }}
                    transition={SPRING}
                  >
                    <motion.div
                      className="relative"
                      initial="rest"
                      animate="rest"
                      whileHover="hover"
                    >
                      {/* Two Physical Stacked Deck Edges Fanning on Hover */}
                      <motion.div
                        aria-hidden="true"
                        variants={TOPIC_LAYER_2}
                        className="pointer-events-none absolute top-0 inset-x-7 h-3 rounded-t-[14px] transition-opacity"
                        style={{
                          backgroundColor: 'var(--deck-edge-2)',
                          border: '1px solid var(--deck-edge-border)',
                          opacity: selected ? 0.9 : 0.62,
                        }}
                      />
                      <motion.div
                        aria-hidden="true"
                        variants={TOPIC_LAYER_1}
                        className="pointer-events-none absolute top-1.5 inset-x-4 h-3.5 rounded-t-[15px] transition-opacity"
                        style={{
                          backgroundColor: 'var(--deck-edge-1)',
                          border: '1px solid var(--deck-edge-border-strong)',
                          opacity: selected ? 0.98 : 0.82,
                        }}
                      />
                      {/* Subtle Bottom Edge Thickness */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -bottom-1 inset-x-3 h-3 rounded-b-[18px] transition-opacity"
                        style={{
                          backgroundColor: 'var(--deck-edge-1)',
                          border: '1px solid var(--deck-edge-border)',
                          opacity: selected ? 0.92 : 0.72,
                        }}
                      />

                      {/* Double-Bezel Tactile Stationery Card */}
                      <motion.div
                        variants={TOPIC_FRONT}
                        role="button"
                        tabIndex={0}
                        onClick={() => toggleTopic(stack.id)}
                        onKeyDown={(e) => {
                          if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault();
                            toggleTopic(stack.id);
                          }
                        }}
                        className="relative noble-bezel p-1 rounded-[22px] cursor-pointer transition-all"
                        style={{
                          borderColor: selected ? 'var(--accent)' : undefined,
                          boxShadow: selected
                            ? '0 0 0 1px var(--accent), var(--shadow-stack)'
                            : 'var(--shadow-card)',
                        }}
                      >
                        <div className="noble-card relative overflow-hidden rounded-[18px] p-3 sm:p-4 lg:p-5 h-[clamp(112px,17.5dvh,146px)] lg:h-[clamp(146px,24.5dvh,194px)] flex flex-col justify-between">
                          {/* Subtle Candlelight Radial Glow When Selected */}
                          {selected && (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 z-0"
                              style={{
                                background:
                                  'radial-gradient(ellipse at 50% 38%, var(--accent-soft) 0%, transparent 72%)',
                              }}
                            />
                          )}

                          {/* Delicate Inset Letterpress Hairline Frame */}
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-2 sm:inset-2.5 z-[1] rounded-[12px] border transition-colors"
                            style={{
                              borderColor: selected ? 'var(--accent-border)' : 'var(--gold-hairline)',
                            }}
                          />

                          {/* Top-Right Selection Seal: Appears Only When Selected */}
                          <AnimatePresence>
                            {selected && (
                              <motion.div
                                initial={{ scale: 0.65, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                exit={{ scale: 0.65, opacity: 0 }}
                                transition={SPRING}
                                className="absolute top-2.5 right-2.5 sm:top-3.5 sm:right-3.5 z-10 w-5 h-5 rounded-full flex items-center justify-center shadow-sm"
                                style={{
                                  backgroundColor: 'var(--accent)',
                                  color: 'var(--accent-ink)',
                                }}
                              >
                                <CheckIcon size={11} />
                              </motion.div>
                            )}
                          </AnimatePresence>

                          {/* Centered Embossed Artwork Stage */}
                          <div
                            className="relative flex-1 w-full flex items-center justify-center min-h-0 transition-colors"
                            style={{ color: selected ? 'var(--accent)' : 'var(--gold)' }}
                          >
                            <EmbossedNonagonPaper
                              className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-0 w-[132px] h-[132px] sm:w-[176px] sm:h-[176px] opacity-90"
                            />
                            <StackArtwork
                              stackId={stack.id}
                              iconId={stack.iconId}
                              size={32}
                              className="relative z-10 sm:w-9 sm:h-9 lg:w-10 lg:h-10"
                            />
                          </div>

                          {/* Single-Row Editorial Footer: Serif Title Left, Tactile Examples Pill Right */}
                          <div className="relative z-10 flex items-center justify-between gap-2 pt-1.5">
                            <div
                              className="font-serif-card text-[0.95rem] sm:text-[1.08rem] lg:text-[1.16rem] font-medium leading-tight truncate min-w-0"
                              style={{ color: 'var(--ink)' }}
                            >
                              {isDe ? stack.nameDe : stack.nameEn}
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPreviewSeed(0);
                                setPreviewStackId(stack.id);
                              }}
                              title={isDe ? 'Beispiele ansehen' : 'Preview examples'}
                              aria-label={
                                isDe
                                  ? `Beispiele für ${stack.nameDe} ansehen`
                                  : `Preview examples for ${stack.nameEn}`
                              }
                              className="inline-flex items-center gap-1.5 px-2 py-1 sm:px-2.5 rounded-full text-[11px] font-medium shrink-0 transition-all cursor-pointer border hover:bg-[var(--gold-soft)] hover:text-[var(--ink)] hover:border-[var(--gold-border)] active:scale-95"
                              style={{
                                backgroundColor: selected ? 'var(--gold-soft)' : 'var(--elevated)',
                                borderColor: selected ? 'var(--gold-border)' : 'var(--gold-hairline)',
                                color: selected ? 'var(--ink)' : 'var(--ink-muted)',
                              }}
                            >
                              <EyeIcon size={12} className="opacity-75" />
                              <span className="hidden sm:inline">
                                {isDe ? 'Beispiele' : 'Examples'}
                              </span>
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    </motion.div>
                  </motion.div>
                );
              })}
            </div>

            {/* Canvas-Integrated Navigation Bar */}
            <div className="flex items-center justify-between gap-3 pt-0.5 px-1">
              <button
                type="button"
                onClick={() => setStage('landing')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-medium transition-colors hover:bg-[var(--elevated)] cursor-pointer"
                style={{ color: 'var(--ink-muted)' }}
              >
                <ChevronLeftIcon size={15} />
                <span>{isDe ? 'Zurück' : 'Back'}</span>
              </button>

              {renderStepIndicator(1)}

              <motion.button
                type="button"
                whileHover={activeSelectedIds.length > 0 ? { scale: 1.02 } : undefined}
                whileTap={activeSelectedIds.length > 0 ? { scale: 0.97 } : undefined}
                transition={SPRING}
                disabled={activeSelectedIds.length === 0}
                onClick={() => setStage('length')}
                className="min-h-[42px] px-6 py-2 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-opacity cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-ink)',
                  boxShadow: activeSelectedIds.length > 0 ? 'var(--shadow-stack)' : undefined,
                }}
              >
                <span>
                  {activeSelectedIds.length > 0
                    ? `${isDe ? 'Weiter' : 'Next'} · ${activeSelectedIds.length}`
                    : isDe
                      ? 'Weiter'
                      : 'Next'}
                </span>
                <ChevronRightIcon size={15} />
              </motion.button>
            </div>
          </motion.section>
        )}

        {stage === 'length' && (
          <motion.section
            key="stage-length"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.22, ease: SOFT_EASE }}
            className="w-full max-w-2xl mx-auto space-y-6"
          >
            <div className="px-1">
              <h1 className="font-serif-card text-[clamp(1.5rem,3vw,2.05rem)] font-medium m-0 leading-[1.15] tracking-[-0.015em]">
                {isDe ? 'Wie viel Zeit habt ihr?' : 'How much time do you have?'}
              </h1>
            </div>

            {/* Smooth Continuous Time Selector (10 min -> Open-ended) */}
            <div
              className="rounded-3xl p-5 sm:p-7 space-y-6"
              style={{
                backgroundColor: 'var(--subtle)',
                border: '1px solid var(--border)',
              }}
            >
              {/* Editorial Readout */}
              <div className="text-center space-y-1">
                <div
                  className="font-serif-card text-[clamp(2.1rem,4.5vw,2.9rem)] font-medium tracking-[-0.02em] leading-none tabular-nums"
                  style={{ color: 'var(--ink)' }}
                >
                  {timeHeadline}
                </div>
                <p className="text-xs sm:text-sm m-0 tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                  {selectedMinutes >= OPEN_SENTINEL
                    ? `${resolvedCardCount} ${
                        resolvedCardCount === 1
                          ? isDe
                            ? 'Karte'
                            : 'card'
                          : isDe
                            ? 'Karten'
                            : 'cards'
                      } · ${moodLabel}`
                    : `~${resolvedCardCount} ${
                        resolvedCardCount === 1
                          ? isDe
                            ? 'Karte'
                            : 'card'
                          : isDe
                            ? 'Karten'
                            : 'cards'
                      } · ${moodLabel}`}
                </p>
              </div>

              {/* Smooth Range Slider */}
              <div className="space-y-3">
                <div className="relative flex items-center h-7">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 h-1.5 rounded-full"
                    style={{
                      background: `linear-gradient(to right, var(--gold) 0%, var(--gold) ${sliderPct}%, var(--border-strong) ${sliderPct}%, var(--border-strong) 100%)`,
                    }}
                  />
                  <input
                    type="range"
                    min={MIN_MINUTES}
                    max={OPEN_SENTINEL}
                    step={MINUTE_STEP}
                    value={selectedMinutes}
                    onChange={(e) => setSelectedMinutes(Number(e.target.value))}
                    aria-label={isDe ? 'Gesprächsdauer in Minuten' : 'Conversation duration in minutes'}
                    className="resonance-slider relative z-10 w-full h-7 m-0 bg-transparent touch-none cursor-pointer"
                  />
                </div>

                {/* Clickable Quick Stops */}
                <div className="flex items-center justify-between gap-1 text-[11px]">
                  {quickStops.map((stop) => {
                    const active = selectedMinutes === stop.minutes;
                    return (
                      <button
                        key={stop.minutes}
                        type="button"
                        onClick={() => setSelectedMinutes(stop.minutes)}
                        className="px-2.5 py-1 rounded-full tabular-nums font-medium transition-colors cursor-pointer hover:opacity-90"
                        style={{
                          color: active ? 'var(--gold)' : 'var(--ink-soft)',
                          backgroundColor: active ? 'var(--gold-soft)' : 'transparent',
                          border: active
                            ? '1px solid var(--gold-hairline)'
                            : '1px solid transparent',
                        }}
                      >
                        {stop.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Sleek Live 4-Phase Arc Preview (shown when thematic questions are included) */}
            {nonQuoteSelectedIds.length > 0 && (
              <div
                className="rounded-2xl p-4 space-y-3"
                style={{
                  backgroundColor: 'var(--subtle)',
                  border: '1px solid var(--border)',
                }}
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium" style={{ color: 'var(--ink-muted)' }}>
                    {isDe ? 'Euer Gesprächsverlauf' : 'Your conversation arc'}
                  </span>
                  {quotesSelected && (
                    <span style={{ color: 'var(--gold)' }}>
                      {isDe ? '+ Zitate beim Vertiefen' : '+ quotes in Deepen'}
                    </span>
                  )}
                </div>

                <div
                  className="flex h-1.5 w-full overflow-hidden rounded-full gap-1"
                  aria-hidden="true"
                >
                  {phaseMeta.map((p, idx) => {
                    const val = phaseBreakdown[p.phase];
                    if (val <= 0) return null;
                    const opacities = [0.42, 0.62, 0.84, 1];
                    return (
                      <div
                        key={p.phase}
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          flexGrow: val,
                          backgroundColor: 'var(--gold)',
                          opacity: opacities[idx],
                        }}
                      />
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-[11px]">
                  {phaseMeta.map((p) => (
                    <div key={p.phase} className="inline-flex items-center gap-1.5">
                      <span style={{ color: 'var(--ink-muted)' }}>
                        {p.phase}. {isDe ? p.labelDe : p.labelEn}
                      </span>
                      <span className="font-semibold tabular-nums" style={{ color: 'var(--gold)' }}>
                        {phaseBreakdown[p.phase]}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Canvas-Integrated Navigation Bar */}
            <div className="flex items-center justify-between gap-3 pt-2 px-1">
              <button
                type="button"
                onClick={() => setStage('topics')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-medium transition-colors hover:bg-[var(--elevated)] cursor-pointer"
                style={{ color: 'var(--ink-muted)' }}
              >
                <ChevronLeftIcon size={15} />
                <span>{isDe ? 'Themen' : 'Topics'}</span>
              </button>

              {renderStepIndicator(2)}

              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                transition={SPRING}
                onClick={handleStartGuided}
                className="min-h-[42px] px-6 py-2 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-ink)',
                }}
              >
                <span>{isDe ? 'Runde starten' : 'Start round'}</span>
                <ChevronRightIcon size={15} />
              </motion.button>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Category Example Preview Pop-up */}
      <AnimatePresence>
        {previewStack && (
          <motion.div
            key="category-preview-modal"
            role="dialog"
            aria-modal="true"
            aria-label={isDe ? previewStack.nameDe : previewStack.nameEn}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-[2px]"
            style={{ backgroundColor: 'var(--scrim)' }}
            onClick={() => setPreviewStackId(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={SPRING}
              className="w-full max-w-lg p-1.5 rounded-[28px]"
              style={{
                backgroundColor: 'var(--subtle)',
                border: '1px solid var(--border-strong)',
                boxShadow: 'var(--shadow-card)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="noble-card rounded-[22px] p-5 sm:p-6 space-y-4"
                style={{ border: '1px solid var(--gold-hairline)' }}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-xl shrink-0 flex items-center justify-center"
                      style={{
                        backgroundColor: 'var(--gold-soft)',
                        color: 'var(--gold)',
                        border: '1px solid var(--gold-hairline)',
                      }}
                    >
                      <StackArtwork
                        stackId={previewStack.id}
                        iconId={previewStack.iconId}
                        size={21}
                      />
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-serif-card text-xl font-medium m-0 leading-tight">
                        {isDe ? previewStack.nameDe : previewStack.nameEn}
                      </h2>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewStackId(null)}
                    aria-label={isDe ? 'Schließen' : 'Close'}
                    className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--elevated)] cursor-pointer shrink-0"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    <CloseIcon size={15} />
                  </button>
                </div>

                <div className="space-y-2.5">
                  {previewSamples.map(({ card, tagDe, tagEn }) => (
                    <div
                      key={card.id}
                      className="rounded-2xl p-3.5 space-y-1.5"
                      style={{
                        backgroundColor: 'var(--subtle)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      <span
                        className="inline-block text-[10px] font-semibold uppercase tracking-wider"
                        style={{ color: 'var(--gold)' }}
                      >
                        {isDe ? tagDe : tagEn}
                      </span>
                      <p
                        className="font-serif-card text-[15px] leading-snug m-0"
                        style={{ color: 'var(--ink)' }}
                      >
                        {isDe ? card.de : card.en}
                      </p>
                      {card.kind === 'quote' && (card.promptDe || card.promptEn) && (
                        <p className="text-xs m-0 pt-1" style={{ color: 'var(--ink-muted)' }}>
                          {isDe ? card.promptDe : card.promptEn}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setPreviewSeed((s) => s + 1)}
                    className="px-3.5 py-2 rounded-full text-xs font-medium transition-colors hover:bg-[var(--elevated)] cursor-pointer"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {isDe ? 'Weitere Beispiele' : 'More examples'}
                  </button>

                  {(() => {
                    const isSelected = activeSelectedIds.includes(previewStack.id);
                    return (
                      <button
                        type="button"
                        onClick={() => toggleTopic(previewStack.id)}
                        className="px-5 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-opacity hover:opacity-90"
                        style={{
                          backgroundColor: isSelected ? 'var(--accent-soft)' : 'var(--accent)',
                          color: isSelected ? 'var(--accent)' : 'var(--accent-ink)',
                          border: isSelected ? '1px solid var(--accent-border)' : 'none',
                        }}
                      >
                        {isSelected && <CheckIcon size={12} />}
                        <span>
                          {isSelected
                            ? isDe
                              ? 'Ausgewählt'
                              : 'Selected'
                            : isDe
                              ? 'Auswählen'
                              : 'Select'}
                        </span>
                      </button>
                    );
                  })()}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
};
