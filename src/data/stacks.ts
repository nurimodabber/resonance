import type { StackIconId, StackId, StackMeta } from '../types/deck';

export const STACK_ICON_IDS: StackIconId[] = [
  'warmup',
  'reflection',
  'friendship',
  'spirituality',
  'community',
  'quotes',
  'vulnerability',
];

export const STACKS: StackMeta[] = [
  {
    id: 'warmup',
    ring: 1,
    iconId: 'warmup',
    nameDe: 'Leichtigkeit',
    nameEn: 'Lighthearted',
    subtitleDe: 'Freude, Erinnerungen, Alltag',
    subtitleEn: 'Joys, memories, easy openers',
    accent: 'var(--accent)',
    accentSoft: 'var(--accent-soft)',
  },
  {
    id: 'reflection',
    ring: 2,
    iconId: 'reflection',
    nameDe: 'Deine Geschichte',
    nameEn: 'Your Story',
    subtitleDe: 'Prägung, Mut, Wachstum',
    subtitleEn: 'Turning points, courage, growth',
    accent: 'var(--accent)',
    accentSoft: 'var(--accent-soft)',
  },
  {
    id: 'friendship',
    ring: 3,
    iconId: 'friendship',
    nameDe: 'Freundschaft',
    nameEn: 'Friendship',
    subtitleDe: 'Vertrauen, Nähe, Zuhören',
    subtitleEn: 'Trust, closeness, listening',
    accent: 'var(--accent)',
    accentSoft: 'var(--accent-soft)',
  },
  {
    id: 'spirituality',
    ring: 4,
    iconId: 'spirituality',
    nameDe: 'Große Fragen',
    nameEn: 'Big Questions',
    subtitleDe: 'Sinn, Stille, Staunen',
    subtitleEn: 'Purpose, stillness, wonder',
    accent: 'var(--accent)',
    accentSoft: 'var(--accent-soft)',
  },
  {
    id: 'community',
    ring: 5,
    iconId: 'community',
    nameDe: 'Miteinander',
    nameEn: 'Shared World',
    subtitleDe: 'Brücken, Gastfreundschaft, Hoffnung',
    subtitleEn: 'Hospitality, bridges, hope',
    accent: 'var(--accent)',
    accentSoft: 'var(--accent-soft)',
  },
  {
    id: 'quotes',
    ring: 6,
    iconId: 'quotes',
    nameDe: 'Zitate',
    nameEn: 'Quotes',
    subtitleDe: 'Gedanken mit Gesprächsimpuls',
    subtitleEn: 'Passages with a prompt',
    accent: 'var(--accent)',
    accentSoft: 'var(--accent-soft)',
  },
];

export function buildStackMap(stacks: StackMeta[]): Record<StackId, StackMeta> {
  return stacks.reduce(
    (acc, stack) => {
      acc[stack.id] = stack;
      return acc;
    },
    {} as Record<StackId, StackMeta>,
  );
}

export const STACK_MAP: Record<StackId, StackMeta> = buildStackMap(STACKS);

export function resolveStackIconId(
  stack?: Pick<StackMeta, 'id' | 'iconId'> | null,
  fallbackId?: string,
): StackIconId {
  const candidate = stack?.iconId ?? stack?.id ?? fallbackId;
  if (candidate && (STACK_ICON_IDS as string[]).includes(candidate)) {
    return candidate as StackIconId;
  }
  return 'reflection';
}

export function getStackMetaSafe(
  stackMap: Record<StackId, StackMeta>,
  stackId: StackId,
): StackMeta {
  return (
    stackMap[stackId] ??
    STACK_MAP[stackId] ?? {
      id: stackId,
      ring: 99,
      iconId: 'reflection',
      nameDe: stackId,
      nameEn: stackId,
      subtitleDe: '',
      subtitleEn: '',
      accent: 'var(--accent)',
      accentSoft: 'var(--accent-soft)',
    }
  );
}

export const WILDCARD_ACCENT = 'var(--gold)';
