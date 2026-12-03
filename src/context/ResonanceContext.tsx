import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { buildStackMap } from '../data/stacks';
import {
  createGroupRoom,
  fetchCatalog,
  fetchSubmissions,
  recordCardRating,
  SEED_CARDS,
  SEED_STACKS,
  subscribeToRoomSubmissions,
} from '../services/repository';
import type {
  CardItem,
  CardTransitionMeta,
  GroupRoom,
  GroupSubmission,
  Language,
  PlayMode,
  StackId,
  StackMeta,
  ThemeMode,
} from '../types/deck';
import { buildSessionDeck, mixSubmissionsIntoQueue } from '../utils/deckEngine';

const LS_LANG = 'resonance.lang.v1';
const LS_THEME = 'resonance.theme';
const LS_FAVORITES = 'resonance.favorites.v1';

const BASE_PREFIX = import.meta.env.BASE_URL.replace(/\/$/, '');

function getRelativeRoute(): string {
  if (typeof window === 'undefined') return '/';
  const pathname = window.location.pathname || '/';
  if (BASE_PREFIX && pathname.startsWith(BASE_PREFIX)) {
    const trimmed = pathname.slice(BASE_PREFIX.length);
    return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  }
  return pathname;
}

function toPublicPath(appPath: string): string {
  const normalized = appPath.startsWith('/') ? appPath : `/${appPath}`;
  if (!BASE_PREFIX) return normalized;
  return normalized === '/' ? `${BASE_PREFIX}/` : `${BASE_PREFIX}${normalized}`;
}

interface ResonanceContextValue {
  lang: Language;
  toggleLang: () => void;
  setLang: (lang: Language) => void;
  theme: ThemeMode;
  toggleTheme: () => void;
  stacks: StackMeta[];
  stackMap: Record<StackId, StackMeta>;
  cards: CardItem[];
  refreshCatalog: () => Promise<void>;
  refreshCards: () => Promise<void>;
  favorites: string[];
  toggleFavorite: (cardId: string) => void;
  isFavorite: (cardId: string) => boolean;
  playMode: PlayMode;
  hasActiveSession: boolean;
  sessionQueue: CardItem[];
  sessionIndex: number;
  sessionResonatedCount: number;
  transitionMeta: CardTransitionMeta;
  startPlay: (mode: PlayMode) => void;
  updatePlayMode: (mode: PlayMode) => void;
  openCardDirectly: (cardId: string) => void;
  advanceCard: (vote: -1 | 0 | 1) => void;
  undoCard: () => void;
  reshuffleSession: () => void;
  resetToSetup: () => void;
  recordImplicitResonance: (cardId: string) => void;
  route: string;
  navigate: (path: string) => void;
  activeRoom: GroupRoom | null;
  incomingSubmissions: GroupSubmission[];
  startGroupRoom: (stackIds: StackId[], timerMinutes?: number) => Promise<GroupRoom>;
  closeGroupRoom: () => void;
  qrModalOpen: boolean;
  setQrModalOpen: (open: boolean) => void;
  favoritesOpen: boolean;
  setFavoritesOpen: (open: boolean) => void;
}

const ResonanceContext = createContext<ResonanceContextValue | null>(null);

export const ResonanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(() => {
    const saved = localStorage.getItem(LS_LANG);
    if (saved === 'de' || saved === 'en') return saved;
    return typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('de')
      ? 'de'
      : 'en';
  });

  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem(LS_THEME);
    return saved === 'light' || saved === 'dark' ? saved : 'dark';
  });

  const [stacks, setStacks] = useState<StackMeta[]>(SEED_STACKS);
  const [cards, setCards] = useState<CardItem[]>(SEED_CARDS);
  const stackMap = useMemo(() => buildStackMap(stacks), [stacks]);

  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(LS_FAVORITES);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [route, setRoute] = useState<string>(getRelativeRoute);
  const [playMode, setPlayMode] = useState<PlayMode>({
    type: 'guided',
    stackIds: ['warmup', 'reflection', 'friendship', 'spirituality', 'community', 'quotes'],
    length: 15,
    includeQuotes: true,
    quoteSubdeck: 'all',
    ruhiChapter: 'all',
  });

  // Lifted active session state so switching tabs never loses conversation progress
  const [hasActiveSession, setHasActiveSession] = useState(false);
  const [sessionQueue, setSessionQueue] = useState<CardItem[]>([]);
  const [sessionIndex, setSessionIndex] = useState(0);
  const [sessionResonatedCount, setSessionResonatedCount] = useState(0);
  const [transitionMeta, setTransitionMeta] = useState<CardTransitionMeta>({
    vote: 0,
    dir: 'advance',
  });
  const ratedCardIdsRef = useRef<Set<string>>(new Set());

  const [activeRoom, setActiveRoom] = useState<GroupRoom | null>(null);
  const [incomingSubmissions, setIncomingSubmissions] = useState<GroupSubmission[]>([]);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [favoritesOpen, setFavoritesOpen] = useState(false);

  const catalogLoadedRef = useRef(false);

  const refreshCatalog = useCallback(async () => {
    try {
      const loaded = await fetchCatalog(false);
      catalogLoadedRef.current = true;
      setStacks(loaded.stacks);
      setCards(loaded.cards);
    } catch {
      // Keep seed catalog if offline/uninitialized
    }
  }, []);

  const refreshCards = refreshCatalog;

  useEffect(() => {
    if (!route.startsWith('/admin') && !catalogLoadedRef.current) {
      refreshCatalog();
    }
  }, [route, refreshCatalog]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title =
      lang === 'de' ? 'Resonance — Echte Gespräche' : 'Resonance — Meaningful Conversation';
  }, [lang]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(LS_THEME, theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#0F1514' : '#F4F1EA');
    }
  }, [theme]);

  useEffect(() => {
    const onPopState = () => setRoute(getRelativeRoute());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Ensure an active session always has cards if catalog loads later
  useEffect(() => {
    if (hasActiveSession && sessionQueue.length === 0 && cards.length > 0) {
      setSessionQueue(buildSessionDeck(cards, playMode, Math.random, stacks));
      setSessionIndex(0);
    }
  }, [hasActiveSession, sessionQueue.length, cards, stacks, playMode]);

  // Subscribe to live QR room submissions whenever host opens a room
  useEffect(() => {
    if (!activeRoom) return;
    let active = true;

    fetchSubmissions(activeRoom.code).then((existing) => {
      if (active) setIncomingSubmissions(existing);
    });

    const unsub = subscribeToRoomSubmissions(activeRoom.code, (sub) => {
      setIncomingSubmissions((prev) => {
        if (prev.some((p) => p.id === sub.id)) return prev;
        return [sub, ...prev];
      });
    });

    return () => {
      active = false;
      unsub();
    };
  }, [activeRoom]);

  // Mix incoming QR group questions seamlessly ahead of the current card
  useEffect(() => {
    if (!hasActiveSession || incomingSubmissions.length === 0) return;
    setSessionQueue((prev) =>
      mixSubmissionsIntoQueue(prev, sessionIndex, incomingSubmissions, cards),
    );
  }, [hasActiveSession, incomingSubmissions, cards, sessionIndex]);

  const navigate = useCallback((path: string) => {
    setFavoritesOpen(false);
    const publicPath = toPublicPath(path);
    if (window.location.pathname !== publicPath) {
      window.history.pushState({}, '', publicPath);
    }
    setRoute(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    localStorage.setItem(LS_LANG, next);
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === 'de' ? 'en' : 'de');
  }, [lang, setLang]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const toggleFavorite = useCallback((cardId: string) => {
    setFavorites((prev) => {
      const exists = prev.includes(cardId);
      const next = exists ? prev.filter((id) => id !== cardId) : [cardId, ...prev];
      localStorage.setItem(LS_FAVORITES, JSON.stringify(next));
      return next;
    });
  }, []);

  const isFavorite = useCallback((cardId: string) => favorites.includes(cardId), [favorites]);

  const launchMode = useCallback(
    (mode: PlayMode, shouldNavigate: boolean) => {
      const built = buildSessionDeck(cards, mode, Math.random, stacks);
      ratedCardIdsRef.current.clear();
      setPlayMode(mode);
      setSessionQueue(built);
      setSessionIndex(0);
      setSessionResonatedCount(0);
      setTransitionMeta({ vote: 0, dir: 'advance' });
      setHasActiveSession(true);
      if (shouldNavigate) {
        navigate('/');
      }
    },
    [cards, stacks, navigate],
  );

  const startPlay = useCallback(
    (mode: PlayMode) => {
      launchMode(mode, true);
    },
    [launchMode],
  );

  const updatePlayMode = useCallback(
    (mode: PlayMode) => {
      launchMode(mode, false);
    },
    [launchMode],
  );

  const openCardDirectly = useCallback(
    (cardId: string) => {
      const target = cards.find((c) => c.id === cardId);
      if (target) {
        const mode: PlayMode = {
          type: 'stacks',
          stackIds: [target.stackId],
          quoteSubdeck: target.quoteSubdeck || 'all',
          ruhiChapter: 'all',
        };
        const built = buildSessionDeck(cards, mode, Math.random, stacks).filter(
          (c) => c.id !== target.id,
        );
        ratedCardIdsRef.current.clear();
        setPlayMode(mode);
        setSessionQueue([target, ...built]);
        setSessionIndex(0);
        setSessionResonatedCount(0);
        setTransitionMeta({ vote: 0, dir: 'advance' });
        setHasActiveSession(true);
      }
      setFavoritesOpen(false);
      navigate('/');
    },
    [cards, stacks, navigate],
  );

  const advanceCard = useCallback(
    (vote: -1 | 0 | 1) => {
      const activeCard = sessionQueue[sessionIndex];
      if (!activeCard) return;
      if (vote !== 0) {
        if (vote === 1 && !ratedCardIdsRef.current.has(activeCard.id)) {
          setSessionResonatedCount((c) => c + 1);
        }
        ratedCardIdsRef.current.add(activeCard.id);
        recordCardRating(activeCard.id, vote).catch(() => {});
      }
      setTransitionMeta({ vote, dir: 'advance' });
      setSessionIndex((prev) => prev + 1);
    },
    [sessionQueue, sessionIndex],
  );

  const undoCard = useCallback(() => {
    if (sessionIndex <= 0) return;
    setTransitionMeta({ vote: 0, dir: 'undo' });
    setSessionIndex((prev) => Math.max(0, prev - 1));
  }, [sessionIndex]);

  const reshuffleSession = useCallback(() => {
    launchMode(playMode, false);
  }, [launchMode, playMode]);

  const resetToSetup = useCallback(() => {
    setHasActiveSession(false);
    navigate('/');
  }, [navigate]);

  const recordImplicitResonance = useCallback((cardId: string) => {
    if (ratedCardIdsRef.current.has(cardId)) return;
    ratedCardIdsRef.current.add(cardId);
    setSessionResonatedCount((c) => c + 1);
    recordCardRating(cardId, 1).catch(() => {});
  }, []);

  const startGroupRoom = useCallback(async (stackIds: StackId[], timerMinutes?: number) => {
    const room = await createGroupRoom(stackIds, timerMinutes);
    setActiveRoom(room);
    setIncomingSubmissions([]);
    return room;
  }, []);

  const closeGroupRoom = useCallback(() => {
    setActiveRoom(null);
    setIncomingSubmissions([]);
  }, []);

  return (
    <ResonanceContext.Provider
      value={{
        lang,
        toggleLang,
        setLang,
        theme,
        toggleTheme,
        stacks,
        stackMap,
        cards,
        refreshCatalog,
        refreshCards,
        favorites,
        toggleFavorite,
        isFavorite,
        playMode,
        hasActiveSession,
        sessionQueue,
        sessionIndex,
        sessionResonatedCount,
        transitionMeta,
        startPlay,
        updatePlayMode,
        openCardDirectly,
        advanceCard,
        undoCard,
        reshuffleSession,
        resetToSetup,
        recordImplicitResonance,
        route,
        navigate,
        activeRoom,
        incomingSubmissions,
        startGroupRoom,
        closeGroupRoom,
        qrModalOpen,
        setQrModalOpen,
        favoritesOpen,
        setFavoritesOpen,
      }}
    >
      {children}
    </ResonanceContext.Provider>
  );
};

export function useResonance(): ResonanceContextValue {
  const ctx = useContext(ResonanceContext);
  if (!ctx) throw new Error('useResonance must be used inside ResonanceProvider');
  return ctx;
}
