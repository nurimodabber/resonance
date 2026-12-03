import React, { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  usePresence,
  useTransform,
  type MotionValue,
  type PanInfo,
} from 'motion/react';
import { pickDigDeeper } from '../data/digDeeper';
import { getStackMetaSafe, STACK_MAP, WILDCARD_ACCENT } from '../data/stacks';
import type {
  CardItem,
  CardPhase,
  CardTransitionMeta,
  Language,
  StackId,
  StackMeta,
} from '../types/deck';
import { getCardPhase } from '../utils/deckEngine';
import {
  BookmarkIcon,
  CloseIcon,
  EmbossedNonagonPaper,
  ExternalLinkIcon,
  PassCardIcon,
  QuestionMarkIcon,
  ResonateIcon,
  UndoIcon,
} from './Icons';

export type { CardTransitionMeta };

interface CardDeckProps {
  card: CardItem;
  nextCard: CardItem | null;
  remainingCount: number;
  lang: Language;
  canUndo: boolean;
  isFavorite: boolean;
  showPhaseIndicator?: boolean;
  transitionMeta: CardTransitionMeta;
  stackMap?: Record<StackId, StackMeta>;
  onAdvance: (vote: -1 | 0 | 1) => void;
  onUndo: () => void;
  onToggleFavorite: () => void;
  onDigDeeper?: () => void;
}

const SWIPE_THRESHOLD = 75;
const VELOCITY_THRESHOLD = 360;
const SOFT_EASE = [0.22, 1, 0.36, 1] as const;

const CARD_SPRING = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 28,
  mass: 0.88,
};

const BUTTON_SPRING = {
  type: 'spring' as const,
  stiffness: 440,
  damping: 26,
};

interface BacksideEmbossPreset {
  positionClass: string;
  opacityClass: string;
  rotate: number;
  driftX: number;
  driftY: number;
}

const BACKSIDE_EMBOSS_PRESETS: readonly BacksideEmbossPreset[] = [
  {
    positionClass: '-left-24 -top-24 sm:-left-28 sm:-top-28 w-[min(74vw,330px)] h-[min(74vw,330px)]',
    opacityClass: 'opacity-[0.72]',
    rotate: -8,
    driftX: 8,
    driftY: 6,
  },
  {
    positionClass:
      '-right-24 -bottom-24 sm:-right-28 sm:-bottom-28 w-[min(78vw,360px)] h-[min(78vw,360px)]',
    opacityClass: 'opacity-[0.70]',
    rotate: 12,
    driftX: -8,
    driftY: -6,
  },
  {
    positionClass: '-right-20 -top-28 sm:-right-24 sm:-top-32 w-[min(68vw,300px)] h-[min(68vw,300px)]',
    opacityClass: 'opacity-[0.68]',
    rotate: 20,
    driftX: -7,
    driftY: 7,
  },
  {
    positionClass:
      '-left-20 -bottom-28 sm:-left-24 sm:-bottom-32 w-[min(82vw,390px)] h-[min(82vw,390px)]',
    opacityClass: 'opacity-[0.66]',
    rotate: -16,
    driftX: 7,
    driftY: -7,
  },
  {
    positionClass: '-bottom-44 left-1/2 -translate-x-1/2 w-[min(90vw,420px)] h-[min(90vw,420px)]',
    opacityClass: 'opacity-[0.62]',
    rotate: 4,
    driftX: 6,
    driftY: -5,
  },
  {
    positionClass: '-right-32 top-1/2 -translate-y-1/2 w-[min(72vw,320px)] h-[min(72vw,320px)]',
    opacityClass: 'opacity-[0.68]',
    rotate: -10,
    driftX: -6,
    driftY: 6,
  },
];

function getBacksideEmbossPreset(cardId: string): BacksideEmbossPreset {
  let hash = 0;
  for (let i = 0; i < cardId.length; i += 1) {
    hash = (hash * 31 + cardId.charCodeAt(i)) >>> 0;
  }
  return BACKSIDE_EMBOSS_PRESETS[hash % BACKSIDE_EMBOSS_PRESETS.length];
}

const cardVariants = {
  enter: (meta?: CardTransitionMeta) =>
    meta?.dir === 'undo'
      ? { opacity: 0, y: -24, scale: 0.985, x: 0 }
      : { opacity: 0, y: 12, scale: 0.962, x: 0 },
  center: {
    opacity: 1,
    y: 0,
    scale: 1,
    x: 0,
    transition: CARD_SPRING,
  },
  exit: (meta?: CardTransitionMeta) => {
    if (meta?.dir === 'undo') {
      return {
        opacity: 0,
        y: 26,
        scale: 0.96,
        transition: { duration: 0.2, ease: SOFT_EASE },
      };
    }
    if (meta?.vote === -1) {
      return {
        x: -460,
        rotate: -15,
        opacity: 0,
        scale: 0.96,
        transition: { duration: 0.24, ease: SOFT_EASE },
      };
    }
    if (meta?.vote === 1) {
      return {
        x: 460,
        rotate: 15,
        opacity: 0,
        scale: 0.96,
        transition: { duration: 0.24, ease: SOFT_EASE },
      };
    }
    return {
      y: -44,
      scale: 0.955,
      opacity: 0,
      transition: { duration: 0.22, ease: SOFT_EASE },
    };
  },
};

interface DraggableCardFaceProps {
  card: CardItem;
  lang: Language;
  dragX: MotionValue<number>;
  dragDist: MotionValue<number>;
  wheelCooldownUntilRef: React.MutableRefObject<number>;
  transitionMeta: CardTransitionMeta;
  onSwipeAdvance: (vote: -1 | 0 | 1) => void;
  onDigDeeper?: () => void;
  ref?: React.Ref<HTMLDivElement>;
}

const DraggableCardFace: React.FC<DraggableCardFaceProps> = ({
  card,
  lang,
  dragX,
  dragDist,
  wheelCooldownUntilRef,
  transitionMeta,
  onSwipeAdvance,
  onDigDeeper,
  ref,
}) => {
  const [digCount, setDigCount] = useState(0);
  const [isPresent] = usePresence();
  const hasSwipedRef = useRef(false);
  const cardElRef = useRef<HTMLDivElement | null>(null);
  const onSwipeAdvanceRef = useRef(onSwipeAdvance);
  onSwipeAdvanceRef.current = onSwipeAdvance;

  const setCardRef = (node: HTMLDivElement | null) => {
    cardElRef.current = node;
    if (typeof ref === 'function') {
      ref(node);
    } else if (ref) {
      (ref as { current: HTMLDivElement | null }).current = node;
    }
  };

  const x = useMotionValue(0);
  const rotate = useTransform(x, [-240, 0, 240], [-10.5, 0, 10.5]);
  const leftBadgeOpacity = useTransform(x, [-SWIPE_THRESHOLD, -16, 0], [1, 0, 0]);
  const leftBadgeScale = useTransform(x, [-SWIPE_THRESHOLD, -16, 0], [1, 0.86, 0.86]);
  const rightBadgeOpacity = useTransform(x, [0, 16, SWIPE_THRESHOLD], [0, 0, 1]);
  const rightBadgeScale = useTransform(x, [0, 16, SWIPE_THRESHOLD], [0.86, 0.86, 1]);

  useEffect(() => {
    const unsubscribe = x.on('change', (latest) => {
      if (isPresent && !hasSwipedRef.current) {
        dragX.set(latest);
        dragDist.set(Math.abs(latest));
      }
    });
    return unsubscribe;
  }, [x, dragX, dragDist, isPresent]);

  // Direct horizontal two-finger trackpad wheel swipe support
  useEffect(() => {
    const el = cardElRef.current;
    if (!el || !isPresent) return;

    let snapTimer: number | null = null;
    const clearSnapTimer = () => {
      if (snapTimer !== null) {
        window.clearTimeout(snapTimer);
        snapTimer = null;
      }
    };

    const handleWheel = (e: WheelEvent) => {
      if (hasSwipedRef.current) return;
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) * 1.35 || Math.abs(e.deltaX) < 3) {
        return;
      }
      e.preventDefault();
      if (Date.now() < wheelCooldownUntilRef.current) return;

      clearSnapTimer();
      const next = Math.max(-220, Math.min(220, x.get() - e.deltaX * 0.7));
      x.set(next);

      if (next <= -SWIPE_THRESHOLD) {
        hasSwipedRef.current = true;
        wheelCooldownUntilRef.current = Date.now() + 550;
        dragX.set(0);
        animate(dragDist, 0, { duration: 0.22, ease: SOFT_EASE });
        onSwipeAdvanceRef.current(card.kind === 'quote' ? 0 : -1);
        return;
      }

      if (next >= SWIPE_THRESHOLD) {
        hasSwipedRef.current = true;
        wheelCooldownUntilRef.current = Date.now() + 550;
        dragX.set(0);
        animate(dragDist, 0, { duration: 0.22, ease: SOFT_EASE });
        onSwipeAdvanceRef.current(1);
        return;
      }

      snapTimer = window.setTimeout(() => {
        if (!hasSwipedRef.current) {
          animate(x, 0, { type: 'spring', stiffness: 420, damping: 30 });
          animate(dragX, 0, { duration: 0.2, ease: SOFT_EASE });
          animate(dragDist, 0, { duration: 0.2, ease: SOFT_EASE });
        }
      }, 160);
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      clearSnapTimer();
      el.removeEventListener('wheel', handleWheel);
    };
  }, [isPresent, x, dragX, dragDist, wheelCooldownUntilRef]);

  const isWildcard = card.kind === 'wildcard';
  const isQuote = card.kind === 'quote';
  const embossPreset = getBacksideEmbossPreset(card.id);
  const activeText = lang === 'de' ? card.de : card.en;
  const isLongText = isQuote ? activeText.length > 220 : activeText.length > 130;

  const rawSourceLabel = lang === 'de' ? card.sourceLabelDe : card.sourceLabelEn;
  const sourceLabel = rawSourceLabel
    ?.replace(/^Bahá’í Online Bibliothek ·\s*/i, '')
    .replace(/^Bahá’í Reference Library ·\s*/i, '')
    .replace(/^Bahá’í\.org ·\s*/i, '');
  const activeSourceUrl = lang === 'de' ? card.sourceUrlDe : card.sourceUrlEn;
  const quotePrompt = lang === 'de' ? card.promptDe : card.promptEn;
  const followUpOffset = isQuote ? digCount - (quotePrompt ? 2 : 1) : digCount - 1;
  const followUp = pickDigDeeper(card.stackId, Math.max(0, followUpOffset));
  const activeFollowUpText =
    isQuote && digCount === 1 && quotePrompt
      ? quotePrompt
      : lang === 'de'
        ? followUp.de
        : followUp.en;

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (hasSwipedRef.current) return;

    if (info.offset.x > SWIPE_THRESHOLD || info.velocity.x > VELOCITY_THRESHOLD) {
      hasSwipedRef.current = true;
      dragX.set(0);
      animate(dragDist, 0, { duration: 0.22, ease: SOFT_EASE });
      onSwipeAdvance(1);
      return;
    }

    if (info.offset.x < -SWIPE_THRESHOLD || info.velocity.x < -VELOCITY_THRESHOLD) {
      hasSwipedRef.current = true;
      dragX.set(0);
      animate(dragDist, 0, { duration: 0.22, ease: SOFT_EASE });
      onSwipeAdvance(isQuote ? 0 : -1);
      return;
    }

    animate(x, 0, { type: 'spring', stiffness: 420, damping: 30 });
    animate(dragX, 0, { duration: 0.2, ease: SOFT_EASE });
    animate(dragDist, 0, { type: 'spring', stiffness: 420, damping: 30 });
  };

  return (
    <motion.div
      ref={setCardRef}
      custom={transitionMeta}
      variants={cardVariants}
      initial="enter"
      animate="center"
      exit="exit"
      drag={isPresent ? 'x' : false}
      dragMomentum={false}
      dragDirectionLock
      onDragEnd={handleDragEnd}
      whileDrag={{ scale: 1.01 }}
      style={{
        x,
        rotate,
        touchAction: 'pan-y',
        border: `1px solid ${isWildcard ? 'var(--gold-border)' : 'var(--deck-edge-border-strong)'}`,
        boxShadow: 'var(--shadow-card)',
        zIndex: isPresent ? 10 : 20,
      }}
      className="relative noble-bezel p-1.5 rounded-[28px] cursor-grab active:cursor-grabbing will-change-transform"
    >
      {/* Prominent Swipe Left (Pass) & Swipe Right (Resonated) Pill Stamps */}
      <motion.span
        aria-hidden="true"
        className="pointer-events-none absolute top-6 right-6 z-20 px-3.5 py-1.5 rounded-full inline-flex items-center gap-1.5 text-xs font-medium tracking-wide backdrop-blur-md"
        style={{
          opacity: leftBadgeOpacity,
          scale: leftBadgeScale,
          backgroundColor: 'var(--elevated)',
          color: 'var(--ink)',
          border: '1px solid var(--border-strong)',
        }}
      >
        <PassCardIcon size={14} />
        <span>{lang === 'de' ? 'Überspringen' : 'Pass'}</span>
      </motion.span>
      <motion.span
        aria-hidden="true"
        className="pointer-events-none absolute top-6 left-6 z-20 px-3.5 py-1.5 rounded-full inline-flex items-center gap-1.5 text-xs font-medium tracking-wide backdrop-blur-md"
        style={{
          opacity: rightBadgeOpacity,
          scale: rightBadgeScale,
          backgroundColor: 'var(--accent-soft)',
          color: 'var(--accent)',
          border: '1px solid var(--accent)',
        }}
      >
        <ResonateIcon size={14} />
        <span>{lang === 'de' ? 'Hat uns bewegt' : 'Resonated'}</span>
      </motion.span>

      {/* Inner Design 02 Cotton Cardstock with Subtle Drifting Embossed Crest Behind Outline */}
      <div
        className="noble-card relative overflow-hidden rounded-[22px] px-[clamp(1.5rem,5vw,4.5rem)] py-[clamp(1.25rem,3.4dvh,2.75rem)] min-h-[clamp(270px,45dvh,440px)] md:min-h-[clamp(300px,52dvh,540px)] grid grid-rows-[1fr_auto_1fr] items-center"
      >
        {/* Subtle Varied & Gently Drifting Embossed Crest Behind Inset Frame */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute z-0 ${embossPreset.positionClass} ${embossPreset.opacityClass}`}
        >
          <motion.div
            className="w-full h-full"
            initial={{ rotate: embossPreset.rotate, scale: 1, x: 0, y: 0 }}
            animate={{
              x: [0, embossPreset.driftX, 0],
              y: [0, embossPreset.driftY, 0],
              scale: [1, 1.035, 1],
              rotate: [embossPreset.rotate, embossPreset.rotate + 3, embossPreset.rotate],
            }}
            transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
          >
            <EmbossedNonagonPaper goldInnerRing={isWildcard} className="w-full h-full" />
          </motion.div>
        </div>

        {/* 02 Inset Letterpress Hairline Frame Above Emboss */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 sm:inset-3.5 z-[1] rounded-[15px] border"
          style={{ borderColor: 'var(--gold-hairline)' }}
        />

        {/* Serene Top Crown so Upper Embossed Ridges Breathe */}
        <div aria-hidden="true" className="h-4 sm:h-6" />

        {/* Main Centered Content */}
        <div className="relative z-10 text-center space-y-5">
          {isQuote ? (
            <>
              <blockquote
                className={`font-serif-card font-medium italic text-balance ${
                  isLongText
                    ? 'text-[clamp(1.08rem,1.9vw,1.62rem)] leading-[1.45] max-w-[46ch]'
                    : 'text-[clamp(1.32rem,2.6vw,2.3rem)] leading-[1.38] max-w-[36ch]'
                } mx-auto m-0`}
                style={{ color: 'var(--ink)' }}
              >
                {activeText}
              </blockquote>

              {(card.author || sourceLabel) && (
                <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs sm:text-[13px] pt-1">
                  {card.author && (
                    <span className="font-medium" style={{ color: 'var(--gold)' }}>
                      {card.author}
                    </span>
                  )}
                  {card.author && sourceLabel && (
                    <span style={{ color: 'var(--ink-soft)' }}>·</span>
                  )}
                  {sourceLabel &&
                    (activeSourceUrl ? (
                      <a
                        href={activeSourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 transition-colors hover:text-[var(--ink)]"
                        style={{ color: 'var(--ink-muted)' }}
                      >
                        <span>{sourceLabel}</span>
                        <ExternalLinkIcon size={11} />
                      </a>
                    ) : (
                      <span style={{ color: 'var(--ink-muted)' }}>{sourceLabel}</span>
                    ))}
                </div>
              )}
            </>
          ) : (
            <p
              className={`font-serif-card font-medium text-balance ${
                isLongText
                  ? 'text-[clamp(1.32rem,2.55vw,2.2rem)] leading-[1.36] max-w-[38ch]'
                  : 'text-[clamp(1.65rem,3.6vw,3.1rem)] leading-[1.28] max-w-[30ch]'
              } mx-auto tracking-[-0.01em] m-0`}
              style={{ color: 'var(--ink)' }}
            >
              {activeText}
            </p>
          )}

          {/* Smooth Accordion Prompt / Dig Deeper Layer */}
          <AnimatePresence initial={false}>
            {digCount > 0 && (
              <motion.div
                key="dig-deeper-panel"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{
                  height: { type: 'spring', stiffness: 320, damping: 32 },
                  opacity: { duration: 0.2 },
                }}
                style={{ overflow: 'hidden' }}
              >
                <div
                  className="pt-4 mt-4 border-t text-[clamp(0.95rem,1.35vw,1.18rem)] max-w-[48ch] mx-auto leading-relaxed text-pretty"
                  style={{ borderColor: 'var(--gold-hairline)', color: 'var(--ink-muted)' }}
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={digCount}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16, ease: SOFT_EASE }}
                      className="block"
                    >
                      {activeFollowUpText}
                    </motion.span>
                  </AnimatePresence>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Bottom Hairline Rule + Quiet Prompt / Dig Deeper Anchor */}
        <div className="relative z-10 self-end pt-4 flex flex-col items-center gap-2">
          <div
            aria-hidden="true"
            className="w-7 h-px"
            style={{ backgroundColor: 'var(--gold-border)' }}
          />

          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            transition={BUTTON_SPRING}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => {
              if (digCount === 0) onDigDeeper?.();
              setDigCount((c) => c + 1);
            }}
            className="text-[11px] sm:text-xs uppercase tracking-[0.2em] font-medium pt-0.5 cursor-pointer transition-opacity hover:opacity-80"
            style={{ color: 'var(--gold)' }}
          >
            {digCount === 0
              ? isQuote
                ? lang === 'de'
                  ? 'Gesprächsimpuls'
                  : 'Reflect together'
                : lang === 'de'
                  ? 'Tiefer gehen'
                  : 'Dig deeper'
              : lang === 'de'
                ? 'Noch tiefer'
                : 'Another layer'}
          </motion.button>
        </div>
      </div>
    </motion.div>
  );
};

interface NextCardUnderlayProps {
  card: CardItem;
  lang: Language;
  dragDist: MotionValue<number>;
}

const NextCardUnderlay: React.FC<NextCardUnderlayProps> = ({ card, lang, dragDist }) => {
  const scale = useTransform(dragDist, [0, 140], [0.96, 0.996]);
  const y = useTransform(dragDist, [0, 140], [6, 0]);
  const opacity = useTransform(dragDist, [0, 18, 140], [0, 0.28, 0.92]);

  const isWildcard = card.kind === 'wildcard';
  const embossPreset = getBacksideEmbossPreset(card.id);

  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none noble-bezel absolute inset-0 z-0 p-1.5 rounded-[28px] overflow-hidden"
      style={{
        scale,
        y,
        opacity,
        border: `1px solid ${isWildcard ? 'var(--gold-border)' : 'var(--deck-edge-border)'}`,
      }}
    >
      <div
        className="noble-card relative h-full overflow-hidden rounded-[22px] px-[clamp(1.5rem,5vw,4.5rem)] py-[clamp(1.25rem,3.4dvh,2.75rem)] min-h-[clamp(270px,45dvh,440px)] md:min-h-[clamp(300px,52dvh,540px)] grid grid-rows-[1fr_auto_1fr] items-center"
      >
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute z-0 ${embossPreset.positionClass} ${embossPreset.opacityClass}`}
        >
          <div className="w-full h-full" style={{ transform: `rotate(${embossPreset.rotate}deg)` }}>
            <EmbossedNonagonPaper goldInnerRing={isWildcard} className="w-full h-full" />
          </div>
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 sm:inset-3.5 z-[1] rounded-[15px] border"
          style={{ borderColor: 'var(--gold-hairline)' }}
        />
        <div aria-hidden="true" className="h-4 sm:h-6" />
        <p
          className="relative z-10 text-center font-serif-card font-medium text-[clamp(1.4rem,2.8vw,2.4rem)] leading-[1.32] max-w-[32ch] mx-auto line-clamp-4 m-0 opacity-75"
          style={{ color: 'var(--ink)' }}
        >
          {lang === 'de' ? card.de : card.en}
        </p>
        <div className="pointer-events-none self-end pt-4 pb-6 flex justify-center opacity-60">
          <div
            aria-hidden="true"
            className="w-7 h-px"
            style={{ backgroundColor: 'var(--gold-border)' }}
          />
        </div>
      </div>
    </motion.div>
  );
};

const LS_DOCK_INFO_SEEN = 'resonance.dockInfoSeen.v1';

const PHASE_LABELS: Record<CardPhase, { de: string; en: string }> = {
  1: { de: 'Ankommen', en: 'Arrive' },
  2: { de: 'Entdecken', en: 'Explore' },
  3: { de: 'Vertiefen', en: 'Deepen' },
  4: { de: 'Mitnehmen', en: 'Land' },
};

export const CardDeck: React.FC<CardDeckProps> = ({
  card,
  nextCard,
  remainingCount,
  lang,
  canUndo,
  isFavorite,
  showPhaseIndicator = false,
  transitionMeta,
  stackMap = STACK_MAP,
  onAdvance,
  onUndo,
  onToggleFavorite,
  onDigDeeper,
}) => {
  const [dockInfoOpen, setDockInfoOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LS_DOCK_INFO_SEEN) !== '1';
    } catch {
      return false;
    }
  });

  const closeDockInfo = () => {
    setDockInfoOpen(false);
    try {
      localStorage.setItem(LS_DOCK_INFO_SEEN, '1');
    } catch {
      // Ignore storage warnings
    }
  };

  useEffect(() => {
    if (!dockInfoOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDockInfo();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dockInfoOpen]);

  const handleVoteAdvance = (vote: -1 | 0 | 1) => {
    if (dockInfoOpen) closeDockInfo();
    onAdvance(vote);
  };
  const dragX = useMotionValue(0);
  const dragDist = useMotionValue(0);
  const wheelCooldownUntilRef = useRef<number>(0);
  const topLayer1Scale = useTransform(dragDist, [0, 140], [0.985, 1]);
  const topLayer2Scale = useTransform(dragDist, [0, 140], [0.96, 0.98]);
  const topLayer3Scale = useTransform(dragDist, [0, 140], [0.94, 0.96]);
  const downHintScale = useTransform(dragX, [-SWIPE_THRESHOLD, -16, 0], [1.14, 1, 1]);
  const downHintGlow = useTransform(dragX, [-SWIPE_THRESHOLD, -16, 0], [1, 0, 0]);
  const upHintScale = useTransform(dragX, [0, 16, SWIPE_THRESHOLD], [1, 1, 1.14]);
  const upHintGlow = useTransform(dragX, [0, 16, SWIPE_THRESHOLD], [0, 0, 1]);

  const stack = getStackMetaSafe(stackMap, card.stackId);
  const isWildcard = card.kind === 'wildcard';
  const isQuote = card.kind === 'quote';
  const accentColor = isWildcard ? WILDCARD_ACCENT : stack.accent;
  const activePhase: CardPhase = isQuote ? 3 : getCardPhase(card);
  const phaseLabel = lang === 'de' ? PHASE_LABELS[activePhase].de : PHASE_LABELS[activePhase].en;

  const stackLabel = isWildcard
    ? lang === 'de'
      ? 'Impuls'
      : 'Moment'
    : lang === 'de'
      ? stack.nameDe
      : stack.nameEn;

  // Reset drag feedback immediately if an external trigger (button or keyboard) advances/undoes
  useEffect(() => {
    animate(dragX, 0, { duration: 0.2, ease: SOFT_EASE });
    animate(dragDist, 0, { duration: 0.2, ease: SOFT_EASE });
  }, [card.id, dragX, dragDist]);

  // Up to 3 visible physical stack layers beneath the active card
  const backLayerCount = Math.min(3, Math.max(0, remainingCount - 1));

  return (
    <div className="w-full max-w-[min(95vw,1040px)] mx-auto flex flex-col items-center">
      {/* Quiet Meta Bar above the Stack */}
      <div className="w-full flex items-center justify-between px-1 mb-2 sm:mb-2.5 min-h-[26px]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${card.id}-meta`}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: SOFT_EASE }}
            className="flex items-center gap-2 text-xs"
            style={{ color: 'var(--ink-muted)' }}
          >
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: accentColor }}
            />
            <span className="font-medium" style={{ color: 'var(--ink)' }}>
              {stackLabel}
            </span>
            {showPhaseIndicator && (
              <span style={{ color: 'var(--ink-soft)' }}>· {phaseLabel}</span>
            )}
            {card.fromGroup && (
              <span
                className="px-2 py-0.5 rounded-full text-[11px]"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                {card.contributedBy
                  ? `${card.contributedBy}`
                  : lang === 'de'
                    ? 'Aus der Runde'
                    : 'From the group'}
              </span>
            )}
          </motion.div>
        </AnimatePresence>

        <div className="flex items-center gap-1.5">
          {canUndo && (
            <motion.button
              type="button"
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.92 }}
              transition={BUTTON_SPRING}
              onClick={onUndo}
              aria-label={lang === 'de' ? 'Vorherige Karte' : 'Previous card'}
              title={lang === 'de' ? 'Vorherige Karte' : 'Previous card'}
              className="w-8 h-8 rounded-full flex items-center justify-center transition-colors hover:bg-[var(--elevated)] cursor-pointer"
              style={{ color: 'var(--ink-muted)' }}
            >
              <UndoIcon size={14} />
            </motion.button>
          )}
          <motion.button
            type="button"
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.88 }}
            transition={BUTTON_SPRING}
            onClick={onToggleFavorite}
            aria-label={
              isFavorite
                ? lang === 'de'
                  ? 'Nicht mehr merken'
                  : 'Remove from saved'
                : lang === 'de'
                  ? 'Karte merken'
                  : 'Save card'
            }
            title={
              isFavorite
                ? lang === 'de'
                  ? 'Nicht mehr merken'
                  : 'Remove from saved'
                : lang === 'de'
                  ? 'Karte merken'
                  : 'Save card'
            }
            className="w-8 h-8 rounded-full flex items-center justify-center transition-colors hover:bg-[var(--elevated)] cursor-pointer"
            style={{ color: isFavorite ? 'var(--gold)' : 'var(--ink-muted)' }}
          >
            <BookmarkIcon size={15} filled={isFavorite} />
          </motion.button>
        </div>
      </div>

      {/* Physical 3-Layer Sculpted Card Stack */}
      <div className="relative w-full pb-3 sm:pb-3.5 select-none touch-pan-y">
        {/* Layer 3 (deepest) */}
        {backLayerCount >= 3 && (
          <motion.div
            aria-hidden="true"
            className="pointer-events-none mx-10 sm:mx-16 h-3.5 sm:h-4 -mb-2.5 rounded-t-[20px]"
            style={{
              backgroundColor: 'var(--deck-edge-2)',
              border: '1px solid var(--deck-edge-border)',
              borderBottom: 'none',
              opacity: 0.72,
              scale: topLayer3Scale,
            }}
          />
        )}

        {/* Layer 2 */}
        {backLayerCount >= 2 && (
          <motion.div
            aria-hidden="true"
            className="pointer-events-none mx-6 sm:mx-10 h-3.5 sm:h-4 -mb-2.5 rounded-t-[22px]"
            style={{
              backgroundColor: 'var(--deck-edge-2)',
              border: '1px solid var(--deck-edge-border)',
              borderBottom: 'none',
              opacity: 0.86,
              scale: topLayer2Scale,
            }}
          />
        )}

        {/* Layer 1 (card immediately beneath) */}
        {backLayerCount >= 1 && (
          <motion.div
            aria-hidden="true"
            className="pointer-events-none mx-3 sm:mx-5 h-3.5 sm:h-4 -mb-2.5 rounded-t-[26px]"
            style={{
              backgroundColor: 'var(--deck-edge-1)',
              border: '1px solid var(--deck-edge-border-strong)',
              borderBottom: 'none',
              opacity: 0.96,
              scale: topLayer1Scale,
            }}
          />
        )}

        {/* Interactive Card Surface + Real Next-Card Underlay */}
        <div className="relative">
          {nextCard && (
            <NextCardUnderlay card={nextCard} lang={lang} dragDist={dragDist} />
          )}

          <AnimatePresence mode="popLayout" initial={false} custom={transitionMeta}>
            <DraggableCardFace
              key={card.id}
              card={card}
              lang={lang}
              dragX={dragX}
              dragDist={dragDist}
              wheelCooldownUntilRef={wheelCooldownUntilRef}
              transitionMeta={transitionMeta}
              onSwipeAdvance={(vote) => handleVoteAdvance(vote)}
              onDigDeeper={onDigDeeper}
            />
          </AnimatePresence>
        </div>

        {/* Bottom 3-Layer Physical Stack Thickness */}
        {backLayerCount >= 1 && (
          <div
            aria-hidden="true"
            className="pointer-events-none mx-3.5 sm:mx-6 h-2.5 sm:h-3 -mt-1 rounded-b-[22px] transition-opacity duration-200"
            style={{
              backgroundColor: 'var(--deck-edge-1)',
              border: '1px solid var(--deck-edge-border-strong)',
              borderTop: 'none',
              opacity: 0.92,
            }}
          />
        )}
        {backLayerCount >= 2 && (
          <div
            aria-hidden="true"
            className="pointer-events-none mx-7 sm:mx-12 h-2 sm:h-2.5 -mt-0.5 rounded-b-[20px] transition-opacity duration-200"
            style={{
              backgroundColor: 'var(--deck-edge-2)',
              border: '1px solid var(--deck-edge-border)',
              borderTop: 'none',
              opacity: 0.78,
            }}
          />
        )}
        {backLayerCount >= 3 && (
          <div
            aria-hidden="true"
            className="pointer-events-none mx-11 sm:mx-18 h-1.5 sm:h-2 -mt-0.5 rounded-b-[18px] transition-opacity duration-200"
            style={{
              backgroundColor: 'var(--deck-edge-2)',
              border: '1px solid var(--deck-edge-border)',
              borderTop: 'none',
              opacity: 0.62,
            }}
          />
        )}
      </div>

      {/* Mathematically Centered 2-Option Dock + Whisper-Subtle ? Trigger */}
      <div className="pt-2 sm:pt-2.5 w-full grid grid-cols-[1fr_auto_1fr] items-center">
        <div aria-hidden="true" />

        <div
          className="inline-flex items-center p-1.5 rounded-full gap-1.5 justify-self-center"
          style={{
            backgroundColor: 'var(--subtle)',
            border: '1px solid var(--border-strong)',
            boxShadow: 'var(--shadow-stack)',
          }}
        >
          <motion.div style={{ scale: downHintScale }}>
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.96 }}
              transition={BUTTON_SPRING}
              onClick={() => handleVoteAdvance(isQuote ? 0 : -1)}
              aria-label={lang === 'de' ? 'Überspringen' : 'Pass'}
              className="relative h-11 sm:h-12 min-w-[130px] sm:min-w-[148px] px-5 rounded-full inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-medium transition-colors hover:bg-[var(--elevated)] cursor-pointer"
              style={{ color: 'var(--ink-muted)' }}
            >
              <motion.span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full"
                style={{
                  opacity: downHintGlow,
                  backgroundColor: 'var(--elevated)',
                  border: '1px solid var(--border-strong)',
                }}
              />
              <span className="relative z-10 inline-flex items-center gap-2">
                <PassCardIcon size={16} />
                <span>{lang === 'de' ? 'Überspringen' : 'Pass'}</span>
              </span>
            </motion.button>
          </motion.div>

          <motion.div style={{ scale: upHintScale }}>
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.96 }}
              transition={BUTTON_SPRING}
              onClick={() => handleVoteAdvance(1)}
              aria-label={lang === 'de' ? 'Hat uns bewegt' : 'Resonated'}
              className="relative h-11 sm:h-12 min-w-[130px] sm:min-w-[148px] px-5 rounded-full inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold transition-opacity hover:opacity-92 cursor-pointer"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-ink)',
              }}
            >
              <motion.span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full"
                style={{
                  opacity: upHintGlow,
                  boxShadow: '0 0 0 3px var(--accent-soft), 0 0 0 1.5px var(--accent)',
                }}
              />
              <span className="relative z-10 inline-flex items-center gap-2">
                <ResonateIcon size={16} />
                <span>{lang === 'de' ? 'Hat uns bewegt' : 'Resonated'}</span>
              </span>
            </motion.button>
          </motion.div>
        </div>

        <div className="flex justify-start pl-2.5">
          <button
            type="button"
            onClick={() => setDockInfoOpen(true)}
            aria-label={
              lang === 'de'
                ? 'Was bedeuten Überspringen und Hat uns bewegt?'
                : 'What do Pass and Resonated mean?'
            }
            title={lang === 'de' ? 'Erklärung anzeigen' : 'How this works'}
            className="w-8 h-8 rounded-full flex items-center justify-center transition-all opacity-85 hover:opacity-100 hover:bg-[var(--elevated)] hover:text-[var(--ink)] cursor-pointer shrink-0"
            style={{
              backgroundColor: 'var(--subtle)',
              color: 'var(--ink-muted)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <QuestionMarkIcon size={15} />
          </button>
        </div>
      </div>

      {/* Quick Pop-up Explaining Pass & Resonated */}
      <AnimatePresence>
        {dockInfoOpen && (
          <motion.div
            key="dock-info-modal"
            role="dialog"
            aria-modal="true"
            aria-label={
              lang === 'de'
                ? 'Hinweis zu Überspringen und Hat uns bewegt'
                : 'About Pass and Resonated'
            }
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-[2px]"
            style={{ backgroundColor: 'var(--scrim)' }}
            onClick={closeDockInfo}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={CARD_SPRING}
              className="w-full max-w-sm p-1.5 rounded-[26px]"
              style={{
                backgroundColor: 'var(--subtle)',
                border: '1px solid var(--border-strong)',
                boxShadow: 'var(--shadow-card)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="noble-card rounded-[20px] p-6 space-y-4"
                style={{ border: '1px solid var(--gold-hairline)' }}
              >
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-serif-card text-lg font-medium m-0">
                    {lang === 'de' ? 'Kurzer Hinweis' : 'Quick guide'}
                  </h3>
                  <button
                    type="button"
                    onClick={closeDockInfo}
                    aria-label={lang === 'de' ? 'Schließen' : 'Close'}
                    className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-[var(--elevated)] cursor-pointer"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    <CloseIcon size={14} />
                  </button>
                </div>

                <div className="space-y-3">
                  <div
                    className="flex items-start gap-3 rounded-2xl p-3.5"
                    style={{ backgroundColor: 'var(--subtle)', border: '1px solid var(--border)' }}
                  >
                    <div
                      className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center"
                      style={{ backgroundColor: 'var(--elevated)', color: 'var(--ink)' }}
                    >
                      <PassCardIcon size={15} />
                    </div>
                    <div className="space-y-0.5">
                      <div className="text-xs font-semibold" style={{ color: 'var(--ink)' }}>
                        {lang === 'de' ? 'Überspringen' : 'Pass'}
                      </div>
                      <p className="text-xs leading-relaxed m-0" style={{ color: 'var(--ink-muted)' }}>
                        {lang === 'de'
                          ? 'Wenn eine Frage gerade nicht passt – ihr geht direkt zur nächsten Karte.'
                          : 'When a card isn’t right for this moment—moves smoothly to the next one.'}
                      </p>
                    </div>
                  </div>

                  <div
                    className="flex items-start gap-3 rounded-2xl p-3.5"
                    style={{ backgroundColor: 'var(--subtle)', border: '1px solid var(--border)' }}
                  >
                    <div
                      className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                    >
                      <ResonateIcon size={15} />
                    </div>
                    <div className="space-y-0.5">
                      <div className="text-xs font-semibold" style={{ color: 'var(--ink)' }}>
                        {lang === 'de' ? 'Hat uns bewegt' : 'Resonated'}
                      </div>
                      <p className="text-xs leading-relaxed m-0" style={{ color: 'var(--ink-muted)' }}>
                        {lang === 'de'
                          ? 'Wenn die Frage ein gutes Gespräch angestoßen hat – so bleiben die stärksten Karten im Fokus.'
                          : 'When a card sparked a meaningful conversation—quietly helps surface the strongest questions.'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className="text-[11px]" style={{ color: 'var(--ink-soft)' }}>
                    {lang === 'de'
                      ? 'Wischen funktioniert genauso.'
                      : 'Swiping left or right works too.'}
                  </span>
                  <button
                    type="button"
                    onClick={closeDockInfo}
                    className="px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                  >
                    {lang === 'de' ? 'Verstanden' : 'Got it'}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
