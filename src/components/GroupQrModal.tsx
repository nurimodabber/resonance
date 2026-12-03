import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import QRCode from 'qrcode';
import { useResonance } from '../context/ResonanceContext';
import type { StackId } from '../types/deck';
import { CheckIcon, CloseIcon, QrIcon } from './Icons';

const MODAL_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 30,
};

export const GroupQrModal: React.FC = () => {
  const {
    lang,
    stacks,
    setQrModalOpen,
    activeRoom,
    incomingSubmissions,
    startGroupRoom,
    closeGroupRoom,
    playMode,
  } = useResonance();

  const [qrSvg, setQrSvg] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState(false);
  const autoStartedRef = useRef(false);

  const isDe = lang === 'de';

  const currentStacks: StackId[] =
    playMode.type === 'stacks' || playMode.type === 'guided'
      ? playMode.stackIds
      : stacks.filter((s) => !s.archived && s.id !== 'quotes').map((s) => s.id);

  const createRoomNow = useCallback(async () => {
    setCreating(true);
    setError(false);
    try {
      await startGroupRoom(currentStacks);
    } catch {
      setError(true);
    } finally {
      setCreating(false);
    }
  }, [currentStacks, startGroupRoom]);

  // Auto-create the group room immediately on open so there is no extra button click wall
  useEffect(() => {
    if (!activeRoom && !autoStartedRef.current) {
      autoStartedRef.current = true;
      createRoomNow();
    }
  }, [activeRoom, createRoomNow]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setQrModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setQrModalOpen]);

  const joinUrl = activeRoom
    ? `${window.location.origin}${import.meta.env.BASE_URL}join/${activeRoom.code}`
    : '';

  useEffect(() => {
    if (!joinUrl) {
      setQrSvg('');
      return;
    }
    QRCode.toString(joinUrl, {
      type: 'svg',
      margin: 1,
      width: 204,
      color: {
        dark: '#162422',
        light: '#FCFBF7',
      },
    })
      .then(setQrSvg)
      .catch(() => {});
  }, [joinUrl]);

  const handleCopy = async () => {
    if (!joinUrl) return;
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={isDe ? 'Gruppenraum' : 'Group Room'}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'var(--scrim)' }}
      onClick={() => setQrModalOpen(false)}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={MODAL_SPRING}
        className="w-full max-w-sm p-1.5 rounded-[28px]"
        style={{
          backgroundColor: 'var(--subtle)',
          border: '1px solid var(--border-strong)',
          boxShadow: 'var(--shadow-card)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="noble-card rounded-[22px] p-6 space-y-5"
          style={{ border: '1px solid var(--gold-hairline)' }}
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                <QrIcon size={17} />
              </div>
              <div>
                <h2 className="font-serif-card text-xl font-medium m-0">
                  {isDe ? 'Gruppenraum' : 'Group Room'}
                </h2>
                <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--ink-muted)' }}>
                  {isDe
                    ? 'Scannen, um eigene Fragen beizusteuern.'
                    : 'Scan to add your own questions to the deck.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setQrModalOpen(false)}
              aria-label={isDe ? 'Schließen' : 'Close'}
              className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--elevated)] cursor-pointer shrink-0"
              style={{ color: 'var(--ink-muted)' }}
            >
              <CloseIcon size={16} />
            </button>
          </div>

          {error && !activeRoom ? (
            <div className="py-6 text-center space-y-3">
              <p className="text-xs m-0" style={{ color: 'var(--ink-muted)' }}>
                {isDe
                  ? 'Der Gruppenraum konnte gerade nicht geöffnet werden.'
                  : 'Could not open a group room right now.'}
              </p>
              <button
                type="button"
                onClick={createRoomNow}
                className="px-5 py-2.5 rounded-full text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
              >
                {isDe ? 'Erneut versuchen' : 'Try again'}
              </button>
            </div>
          ) : !activeRoom || creating ? (
            <div className="py-8 flex flex-col items-center justify-center gap-3">
              <div
                className="w-[204px] h-[204px] rounded-2xl animate-pulse"
                style={{ backgroundColor: 'var(--elevated)', border: '1px solid var(--border)' }}
              />
              <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                {isDe ? 'QR-Code wird vorbereitet…' : 'Preparing QR code…'}
              </span>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Crisp QR Frame + Room Code + Quiet Live Pill */}
              <div className="flex flex-col items-center gap-3">
                <div
                  className="p-3 rounded-2xl shadow-sm"
                  style={{ backgroundColor: '#FCFBF7', border: '1px solid var(--border)' }}
                  dangerouslySetInnerHTML={{ __html: qrSvg }}
                />

                <div className="flex flex-col items-center gap-1.5">
                  <div className="font-serif-card text-2xl tracking-[0.2em] font-medium leading-none">
                    {activeRoom.code}
                  </div>
                  <div
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium tabular-nums"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent)',
                    }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: 'var(--accent)' }}
                    />
                    <span>
                      {incomingSubmissions.length}{' '}
                      {isDe
                        ? incomingSubmissions.length === 1
                          ? 'Frage · Live'
                          : 'Fragen · Live'
                        : incomingSubmissions.length === 1
                          ? 'question · Live'
                          : 'questions · Live'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Single Clear Primary Action + Subtle End Room Link */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="w-full h-11 px-5 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-opacity hover:opacity-90 cursor-pointer"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                >
                  {copied && <CheckIcon size={14} />}
                  <span>
                    {copied
                      ? isDe
                        ? 'Link kopiert'
                        : 'Link copied'
                      : isDe
                        ? 'Einladungslink kopieren'
                        : 'Copy invite link'}
                  </span>
                </button>

                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      autoStartedRef.current = true;
                      closeGroupRoom();
                      setQrModalOpen(false);
                    }}
                    className="px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {isDe ? 'Raum schließen' : 'Close room'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};
