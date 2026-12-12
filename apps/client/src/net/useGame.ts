import { useEffect, useState, useSyncExternalStore } from 'react';
import { connection, type ClientState } from './connection';

export function useGame(): ClientState {
  return useSyncExternalStore(connection.subscribe, connection.getState, connection.getState);
}

/** Hátralévő idő a fázis végéig (ms), szerveróra szerint, 100 ms-onként frissül. */
export function useRemaining(phaseEndsAt: number | null, clockOffset: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (phaseEndsAt === null) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [phaseEndsAt]);
  if (phaseEndsAt === null) return 0;
  return Math.max(0, phaseEndsAt - (now + clockOffset));
}
