import { describe, expect, it } from 'vitest';
import { CURATED_QUESTIONS } from '../questions';
import { CURATED_QUOTES } from '../quotes';
import { STACKS } from '../stacks';
import {
  buildSessionDeck,
  getCardPhase,
  mixSubmissionsIntoQueue,
} from '../../utils/deckEngine';
import type { CardPhase, GroupSubmission } from '../../types/deck';

describe('Resonance Curated Deck Integrity', () => {
  it('organizes curated questions across the 5 universal categories with complete 4-phase coverage in every category', () => {
    const questions = CURATED_QUESTIONS.filter((c) => c.kind === 'question');
    const wildcards = CURATED_QUESTIONS.filter((c) => c.kind === 'wildcard');

    const expectedStacks = ['warmup', 'reflection', 'friendship', 'spirituality', 'community'];
    const phaseCountsByStack: Record<string, Record<CardPhase, number>> = {};

    for (const id of expectedStacks) {
      phaseCountsByStack[id] = { 1: 0, 2: 0, 3: 0, 4: 0 };
    }

    for (const q of questions) {
      expect(expectedStacks).toContain(q.stackId);
      expect([1, 2, 3, 4]).toContain(q.phase);
      phaseCountsByStack[q.stackId][q.phase!] += 1;
    }

    for (const id of expectedStacks) {
      expect(phaseCountsByStack[id][1]).toBeGreaterThanOrEqual(4);
      expect(phaseCountsByStack[id][2]).toBeGreaterThanOrEqual(6);
      expect(phaseCountsByStack[id][3]).toBeGreaterThanOrEqual(6);
      expect(phaseCountsByStack[id][4]).toBeGreaterThanOrEqual(3);
    }

    expect(wildcards).toHaveLength(4);
    for (const wc of wildcards) {
      expect(wc.phase).toBe(4);
    }
  });

  it('applies planned removals, constructive adaptations, and keeps Q25, B9, and new B11', () => {
    const all = [...CURATED_QUESTIONS, ...CURATED_QUOTES];
    const ids = new Set(all.map((c) => c.id));

    for (const removedId of [
      'FB6',
      'FB7',
      'FB15',
      'SB9',
      'Q6',
      'Q9',
      'Q19',
      'RQ18',
      'RB4',
      'R7',
      'VB3',
      'VB10',
      'V1',
      'V10',
      'VB14',
      'VB6',
      'V13',
      'VB7',
      'VB8',
      'VB11',
      'RB11',
      'R15',
      'FB5',
      'FB8',
      'FB4',
      'F9',
      'W8',
      'W9',
    ]) {
      expect(ids.has(removedId)).toBe(false);
    }

    // Specific adapted questions
    const vb12 = CURATED_QUESTIONS.find((c) => c.id === 'VB12')!;
    expect(vb12.stackId).toBe('reflection');
    expect(vb12.de).toContain('Kraft');

    const v6 = CURATED_QUESTIONS.find((c) => c.id === 'V6')!;
    expect(v6.stackId).toBe('friendship');
    expect(v6.de).toContain('enger gemacht');

    const vb15 = CURATED_QUESTIONS.find((c) => c.id === 'VB15')!;
    expect(vb15.stackId).toBe('friendship');
    expect(vb15.de).toContain('beistehen');

    const x1 = CURATED_QUESTIONS.find((c) => c.id === 'X1')!;
    expect(x1.de).toContain('positiv überrascht');

    const sb10 = CURATED_QUESTIONS.find((c) => c.id === 'SB10')!;
    expect(sb10.de).toContain('Gewissen');

    // Quotes preserved + B11 added
    const b9 = CURATED_QUOTES.find((c) => c.id === 'B9')!;
    expect(b9.author).toBe('‘Abdu’l-Bahá');

    const q25 = CURATED_QUOTES.find((c) => c.id === 'Q25')!;
    expect(q25.author).toBe('Werner Heisenberg');

    const b11 = CURATED_QUOTES.find((c) => c.id === 'B11')!;
    expect(b11.author).toBe('‘Abdu’l-Bahá');
    expect(b11.de).toContain('zwei Flügel');
    expect(b11.en).toContain('two wings');
  });

  it('keeps Ruhi subfolder strictly to Ruhi Book 1 Chapters 1, 2, and 3 including Hidden Words Persian 5', () => {
    const ruhiQuotes = CURATED_QUOTES.filter((q) => q.quoteSubdeck === 'ruhi');
    expect(ruhiQuotes.length).toBeGreaterThanOrEqual(20);

    const chapters = new Set(ruhiQuotes.map((q) => q.ruhiChapter));
    expect(chapters.has(1)).toBe(true);
    expect(chapters.has(2)).toBe(true);
    expect(chapters.has(3)).toBe(true);
    for (const q of ruhiQuotes) {
      expect([1, 2, 3]).toContain(q.ruhiChapter);
    }

    expect(ruhiQuotes.some((q) => q.de.includes('Lasst Taten, nicht Worte'))).toBe(true);
    expect(ruhiQuotes.some((q) => q.de.includes('Ein reines Herz ist wie ein Spiegel'))).toBe(false);
  });

  it('ensures every card has non-empty DE/EN, every quote has a conversation question, and authoritative Bahá’í quotes link to official libraries', () => {
    const all = [...CURATED_QUESTIONS, ...CURATED_QUOTES];
    const idSet = new Set<string>();

    for (const card of all) {
      expect(idSet.has(card.id)).toBe(false);
      idSet.add(card.id);
      expect(card.de.trim().length).toBeGreaterThan(5);
      expect(card.en.trim().length).toBeGreaterThan(5);
    }

    for (const quote of CURATED_QUOTES) {
      expect(quote.stackId).toBe('quotes');
      expect(quote.promptDe?.trim().length).toBeGreaterThan(5);
      expect(quote.promptEn?.trim().length).toBeGreaterThan(5);

      const isBahaiAuthor =
        quote.author?.includes('Bahá') ||
        quote.author?.includes('Universal House of Justice');

      if (isBahaiAuthor) {
        const allowHomepageDe = new Set(['R1_C2_1', 'B9', 'B10']);
        if (allowHomepageDe.has(quote.id)) {
          expect(quote.sourceUrlDe?.startsWith('https://bibliothek.bahai.de/')).toBe(true);
        } else {
          expect(quote.sourceUrlDe?.startsWith('https://bibliothek.bahai.de/pubReader.php?')).toBe(
            true,
          );
        }

        if (quote.id === 'B9') {
          expect(quote.sourceUrlEn).toBe('https://www.bahai.org/library');
        } else {
          const isDeepEn =
            quote.sourceUrlEn?.startsWith('https://www.bahai.org/library/') ||
            quote.sourceUrlEn?.startsWith('https://www.bahai.org/beliefs/');
          expect(isDeepEn).toBe(true);
        }
      }
    }

    expect(STACKS).toHaveLength(6);
  });
});

describe('Deck Engine 4-Phase Arc & QR Mixing', () => {
  const catalog = [...CURATED_QUESTIONS, ...CURATED_QUOTES];

  it('builds a monotonic 4-phase guided deck across multiple categories and ends in Phase 4', () => {
    const deck = buildSessionDeck(
      catalog,
      {
        type: 'guided',
        stackIds: ['warmup', 'reflection', 'friendship', 'spirituality', 'community'],
        length: 16,
      },
      () => 0.42,
    );

    const ids = deck.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(deck.filter((c) => c.kind === 'question')).toHaveLength(16);

    const phases = deck.map((c) => getCardPhase(c));
    for (let i = 1; i < phases.length; i++) {
      expect(phases[i]).toBeGreaterThanOrEqual(phases[i - 1]);
    }
    expect(phases[0]).toBe(1);
    expect(phases[phases.length - 1]).toBe(4);
  });

  it('maintains the 4-phase arc even when only a single category is chosen', () => {
    for (const stackId of ['warmup', 'reflection', 'friendship', 'spirituality', 'community']) {
      const deck = buildSessionDeck(
        catalog,
        {
          type: 'guided',
          stackIds: [stackId],
          length: 16,
        },
        () => 0.37,
      );
      expect(deck.filter((c) => c.kind === 'question')).toHaveLength(16);
      const phases = deck.map((c) => getCardPhase(c));
      for (let i = 1; i < phases.length; i++) {
        expect(phases[i]).toBeGreaterThanOrEqual(phases[i - 1]);
      }
      expect(phases[0]).toBe(1);
      expect(phases[phases.length - 1]).toBe(4);
    }
  });

  it('weaves quotes gently into Phase 3 when quotes is included in guided stackIds', () => {
    const deck = buildSessionDeck(
      catalog,
      {
        type: 'guided',
        stackIds: ['friendship', 'quotes'],
        length: 16,
        quoteSubdeck: 'general',
      },
      () => 0.42,
    );

    const quoteIndices = deck
      .map((c, idx) => (c.kind === 'quote' ? idx : -1))
      .filter((idx) => idx !== -1);

    expect(quoteIndices.length).toBe(2);
    for (const idx of quoteIndices) {
      expect(idx).toBeGreaterThan(0);
      expect(idx).toBeLessThan(deck.length - 1);
      expect(getCardPhase(deck[idx])).toBe(3);
    }
  });

  it('supports quotes-only in guided mode bounded by chosen length', () => {
    const deck = buildSessionDeck(
      catalog,
      {
        type: 'guided',
        stackIds: ['quotes'],
        length: 8,
        quoteSubdeck: 'general',
      },
      () => 0.42,
    );

    expect(deck).toHaveLength(8);
    expect(deck.every((c) => c.kind === 'quote' && c.quoteSubdeck === 'general')).toBe(true);
  });

  it('filters Quotes by subdeck and Ruhi Book 1 chapter cleanly', () => {
    const ch2 = buildSessionDeck(catalog, {
      type: 'stacks',
      stackIds: ['quotes'],
      quoteSubdeck: 'ruhi',
      ruhiChapter: 2,
    });
    expect(ch2.length).toBe(4);
    expect(ch2.every((c) => c.quoteSubdeck === 'ruhi' && c.ruhiChapter === 2)).toBe(true);
  });

  it('mixes incoming QR submissions directly ahead of the current card without duplicates', () => {
    const base = buildSessionDeck(catalog, { type: 'stacks', stackIds: ['warmup'] });
    const incoming: GroupSubmission[] = [
      {
        id: 's1',
        roomCode: 'ABCD',
        text: 'What are you grateful for tonight?',
        language: 'en',
        status: 'pending',
        createdAt: new Date().toISOString(),
      },
      {
        id: 's2',
        roomCode: 'ABCD',
        text: 'Selected from deck',
        language: 'de',
        sourceCardId: 'WB1',
        status: 'pending',
        createdAt: new Date().toISOString(),
      },
    ];

    const mixedOnce = mixSubmissionsIntoQueue(base, 0, incoming, catalog, () => 0.5);
    expect(mixedOnce.length).toBe(base.length + 2);
    expect(mixedOnce.some((c) => c.id === 'grp-s1' && c.fromGroup)).toBe(true);
    expect(mixedOnce.some((c) => c.id === 'grp-s2' && c.de.includes('am nächsten stehen'))).toBe(true);

    const mixedTwice = mixSubmissionsIntoQueue(mixedOnce, 0, incoming, catalog, () => 0.5);
    expect(mixedTwice.length).toBe(mixedOnce.length);
  });
});
