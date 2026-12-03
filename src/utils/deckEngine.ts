import { STACKS } from '../data/stacks';
import type {
  CardItem,
  CardPhase,
  GroupSubmission,
  JourneyLength,
  PlayMode,
  QuoteSubdeck,
  RuhiChapter,
  StackId,
  StackMeta,
} from '../types/deck';

export function shuffleCards<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function getCardPhase(card: CardItem): CardPhase {
  if (card.phase === 1 || card.phase === 2 || card.phase === 3 || card.phase === 4) {
    return card.phase;
  }
  if (card.kind === 'wildcard') return 4;
  if (card.stackId === 'warmup') return 1;
  if (card.stackId === 'reflection') return 2;
  return 3;
}

export function computePhaseBreakdown(
  length: JourneyLength,
  availableByPhase: Record<CardPhase, number>,
): Record<CardPhase, number> {
  const totalAvail =
    availableByPhase[1] + availableByPhase[2] + availableByPhase[3] + availableByPhase[4];
  if (totalAvail <= 0) {
    return { 1: 0, 2: 0, 3: 0, 4: 0 };
  }
  if (length === 'all') {
    return { ...availableByPhase };
  }

  const target = Math.min(Math.max(1, Math.round(length)), totalAvail);
  if (target === 1) {
    for (const ph of [1, 2, 3, 4] as const) {
      if (availableByPhase[ph] > 0) {
        return { 1: ph === 1 ? 1 : 0, 2: ph === 2 ? 1 : 0, 3: ph === 3 ? 1 : 0, 4: ph === 4 ? 1 : 0 };
      }
    }
  }

  let p4 = Math.min(availableByPhase[4], target <= 10 ? 1 : 2);
  let remaining = target - p4;
  let p1 = Math.min(availableByPhase[1], remaining > 0 ? Math.max(1, Math.round(target * 0.22)) : 0);
  if (p1 > remaining) p1 = remaining;
  remaining -= p1;

  let p2 = Math.min(availableByPhase[2], remaining > 0 ? Math.max(1, Math.round(target * 0.30)) : 0);
  if (p2 > remaining) p2 = remaining;
  remaining -= p2;

  let p3 = Math.min(availableByPhase[3], remaining);
  remaining -= p3;

  const picked: Record<CardPhase, number> = { 1: p1, 2: p2, 3: p3, 4: p4 };

  // Distribute any remaining shortfall across available phases
  while (remaining > 0) {
    let progressed = false;
    for (const ph of [3, 2, 1, 4] as const) {
      if (remaining > 0 && picked[ph] < availableByPhase[ph]) {
        picked[ph] += 1;
        remaining -= 1;
        progressed = true;
      }
    }
    if (!progressed) break;
  }

  return picked;
}

function pickBalancedAcrossStacks(
  phaseCards: CardItem[],
  stackIds: StackId[],
  count: number,
  rng: () => number,
): CardItem[] {
  if (count <= 0 || phaseCards.length === 0) return [];

  const buckets = shuffleCards(stackIds, rng)
    .map((id) => shuffleCards(phaseCards.filter((c) => c.stackId === id), rng))
    .filter((b) => b.length > 0);

  // Include any card whose stackId wasn't in stackIds just in case
  const knownIds = new Set(stackIds);
  const extra = shuffleCards(phaseCards.filter((c) => !knownIds.has(c.stackId)), rng);
  if (extra.length > 0) buckets.push(extra);

  const cursors = buckets.map(() => 0);
  const picked: CardItem[] = [];

  while (picked.length < count) {
    let madeProgress = false;
    for (let b = 0; b < buckets.length && picked.length < count; b++) {
      if (cursors[b] < buckets[b].length) {
        picked.push(buckets[b][cursors[b]]);
        cursors[b] += 1;
        madeProgress = true;
      }
    }
    if (!madeProgress) break;
  }

  return shuffleCards(picked, rng);
}

function filterQuotes(
  cards: CardItem[],
  quoteSubdeck: QuoteSubdeck | 'all' = 'all',
  ruhiChapter: RuhiChapter | 'all' = 'all',
): CardItem[] {
  return cards.filter((c) => {
    if (c.stackId !== 'quotes') return false;
    if (quoteSubdeck !== 'all' && c.quoteSubdeck !== quoteSubdeck) return false;
    if (quoteSubdeck === 'ruhi' && ruhiChapter !== 'all' && c.ruhiChapter !== ruhiChapter) {
      return false;
    }
    return true;
  });
}

function weaveIntoPhase(base: CardItem[], inserts: CardItem[]): CardItem[] {
  if (inserts.length === 0) return base;
  if (base.length === 0) return inserts;

  const result = [...base];
  const step = Math.max(1, Math.floor(result.length / (inserts.length + 1)));
  inserts.forEach((item, idx) => {
    const targetIdx = Math.min(result.length, (idx + 1) * step + idx);
    result.splice(targetIdx, 0, item);
  });
  return result;
}

/**
 * Builds the active deck queue from available cards + play mode.
 * - Guided, Journey, and question-based stack sessions always flow through the 4-phase arc:
 *   Phase 1 (Arrive) -> Phase 2 (Explore) -> Phase 3 (Deepen & Elevate) -> Phase 4 (Land).
 * - Optional Quotes are woven gently into Phase 3 when enabled.
 * - Quotes-only sessions filter cleanly by subdeck & Ruhi Book 1 chapter.
 */
export function buildSessionDeck(
  allCards: CardItem[],
  mode: PlayMode,
  rng: () => number = Math.random,
  stacks: StackMeta[] = STACKS,
): CardItem[] {
  const activeStacks = stacks.filter((s) => !s.archived).slice().sort((a, b) => a.ring - b.ring);
  const activeStackIds = new Set(activeStacks.map((s) => s.id));
  const active = allCards.filter(
    (c) => !c.archived && (c.kind === 'wildcard' || activeStackIds.has(c.stackId)),
  );

  // Quotes-only mode (supported in both 'stacks' and 'guided')
  if (
    (mode.type === 'stacks' || mode.type === 'guided') &&
    mode.stackIds.length === 1 &&
    mode.stackIds[0] === 'quotes'
  ) {
    const shuffledQuotes = shuffleCards(
      filterQuotes(active, mode.quoteSubdeck, mode.ruhiChapter),
      rng,
    );
    if (mode.type === 'guided' && mode.length !== 'all') {
      return shuffledQuotes.slice(0, Math.max(1, Math.round(mode.length)));
    }
    return shuffledQuotes;
  }

  const allNonQuoteStackIds = activeStacks.filter((s) => s.id !== 'quotes').map((s) => s.id);

  let selectedNonQuoteIds: StackId[] = [];
  let length: JourneyLength = 'all';
  let includeQuotes = false;
  let quoteSubdeck: QuoteSubdeck | 'all' = 'all';
  let ruhiChapter: RuhiChapter | 'all' = 'all';

  if (mode.type === 'journey') {
    selectedNonQuoteIds = allNonQuoteStackIds;
    length = mode.length ?? 16;
  } else if (mode.type === 'guided') {
    const filtered = mode.stackIds.filter((id) => id !== 'quotes' && activeStackIds.has(id));
    selectedNonQuoteIds = filtered.length > 0 ? filtered : allNonQuoteStackIds;
    length = mode.length;
    includeQuotes = Boolean(mode.includeQuotes || mode.stackIds.includes('quotes'));
    quoteSubdeck = mode.quoteSubdeck ?? 'all';
    ruhiChapter = mode.ruhiChapter ?? 'all';
  } else {
    selectedNonQuoteIds = mode.stackIds.filter((id) => id !== 'quotes' && activeStackIds.has(id));
    length = 'all';
    includeQuotes = mode.stackIds.includes('quotes');
    quoteSubdeck = mode.quoteSubdeck ?? 'all';
    ruhiChapter = mode.ruhiChapter ?? 'all';
  }

  const selectedSet = new Set(selectedNonQuoteIds);
  const eligibleQuestions = active.filter(
    (c) => c.kind === 'question' && selectedSet.has(c.stackId),
  );

  const byPhase: Record<CardPhase, CardItem[]> = { 1: [], 2: [], 3: [], 4: [] };
  for (const card of eligibleQuestions) {
    byPhase[getCardPhase(card)].push(card);
  }

  const breakdown = computePhaseBreakdown(length, {
    1: byPhase[1].length,
    2: byPhase[2].length,
    3: byPhase[3].length,
    4: byPhase[4].length,
  });

  const p1 = pickBalancedAcrossStacks(byPhase[1], selectedNonQuoteIds, breakdown[1], rng);
  const p2 = pickBalancedAcrossStacks(byPhase[2], selectedNonQuoteIds, breakdown[2], rng);
  let p3 = pickBalancedAcrossStacks(byPhase[3], selectedNonQuoteIds, breakdown[3], rng);
  let p4 = pickBalancedAcrossStacks(byPhase[4], selectedNonQuoteIds, breakdown[4], rng);

  // Weave 1–3 quotes into Phase 3 when requested
  if (includeQuotes) {
    const quotePool = shuffleCards(filterQuotes(active, quoteSubdeck, ruhiChapter), rng);
    const quoteCount =
      length === 'all' ? Math.min(3, quotePool.length) : length <= 10 ? 1 : length <= 20 ? 2 : 3;
    const pickedQuotes = quotePool.slice(0, quoteCount);
    p3 = weaveIntoPhase(p3, pickedQuotes);
  }

  // Gently weave 1 uplifting Phase 4 wildcard into longer sessions without disturbing question count
  const allowWildcard = length === 'all' || length >= 12;
  if (allowWildcard && eligibleQuestions.length >= 6) {
    const matchingWildcards = active.filter(
      (c) => c.kind === 'wildcard' && selectedSet.has(c.stackId),
    );
    const wildcardPool =
      matchingWildcards.length > 0
        ? matchingWildcards
        : active.filter((c) => c.kind === 'wildcard');
    const chosenWildcard = shuffleCards(wildcardPool, rng)[0];
    if (chosenWildcard) {
      if (p4.length >= 2) {
        p4 = [p4[0], chosenWildcard, ...p4.slice(1)];
      } else {
        p4 = [...p4, chosenWildcard];
      }
    }
  }

  return [...p1, ...p2, ...p3, ...p4];
}

/**
 * Converts a live guest QR submission into a playable CardItem so it mixes naturally into the pile.
 */
export function submissionToPlayCard(sub: GroupSubmission, catalog: CardItem[]): CardItem {
  if (sub.sourceCardId) {
    const existing = catalog.find((c) => c.id === sub.sourceCardId);
    if (existing) {
      return {
        ...existing,
        id: `grp-${sub.id}`,
        fromGroup: true,
        contributedBy: sub.authorName,
      };
    }
  }

  return {
    id: `grp-${sub.id}`,
    stackId: sub.promotedStackId || 'friendship',
    kind: 'question',
    phase: 2,
    de: sub.text,
    en: sub.text,
    fromGroup: true,
    contributedBy: sub.authorName,
    createdAt: sub.createdAt,
  };
}

/**
 * Mixes newly arrived QR group questions ahead of the current card index (with gentle randomness
 * within the next 1..4 cards so guests see their questions appear smoothly).
 */
export function mixSubmissionsIntoQueue(
  queue: CardItem[],
  currentIndex: number,
  incoming: GroupSubmission[],
  catalog: CardItem[],
  rng: () => number = Math.random,
): CardItem[] {
  const existingIds = new Set(queue.map((c) => c.id));
  const fresh = incoming.filter((s) => !existingIds.has(`grp-${s.id}`));
  if (fresh.length === 0) return queue;

  const nextQueue = [...queue];
  for (const sub of fresh) {
    const card = submissionToPlayCard(sub, catalog);
    const minPos = Math.min(currentIndex + 1, nextQueue.length);
    const maxPos = Math.min(currentIndex + 4, nextQueue.length);
    const insertAt = minPos + Math.floor(rng() * (maxPos - minPos + 1));
    nextQueue.splice(insertAt, 0, card);
  }
  return nextQueue;
}
