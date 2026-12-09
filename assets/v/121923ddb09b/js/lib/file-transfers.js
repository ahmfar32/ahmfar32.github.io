/**
 * Transfer activity for the MCServerHost file manager.
 *
 * Same journal, logout and abort rules as Minehost's dock. They are written
 * here rather than imported, because the two panels do not share a module
 * graph.
 */
import { useCallback, useEffect, useRef, useState } from '../vendor/hooks.mjs';
import {
  bindAuthAbort,
  forgetPull,
  isAbortError,
  isWingsPullId,
  readPullJournal,
  rememberPull,
} from './file-session.js';

let _seq = 0;
function nextId(kind) {
  _seq += 1;
  return `${kind}-${Date.now()}-${_seq}`;
}

export function normalizePullDownloads(status) {
  if (!status || typeof status !== 'object') return [];
  const list = status.downloads || status.Downloads || [];
  if (!Array.isArray(list)) return [];
  return list.map((d) => {
    const id = d.Identifier || d.identifier || d.id || d.download_id || null;
    let progress = d.Progress ?? d.progress;
    let pct = null;
    if (typeof progress === 'number' && Number.isFinite(progress)) {
      pct = progress <= 1 ? Math.round(progress * 100) : Math.min(100, Math.round(progress));
    }
    return { id, pct, raw: d };
  });
}

export function useFileTransfers({ uuid } = {}) {
  const [transfers, setTransfers] = useState([]);
  const controllersRef = useRef(new Map());
  const timersRef = useRef(new Map());
  const uuidRef = useRef(uuid);
  uuidRef.current = uuid;

  const patch = useCallback((id, update) => {
    setTransfers((list) => list.map((t) => (t.id === id ? { ...t, ...update } : t)));
  }, []);

  const clearTimer = useCallback((id) => {
    const t = timersRef.current.get(id);
    if (t) {
      clearTimeout(t);
      timersRef.current.delete(id);
    }
  }, []);

  const dismissTransfer = useCallback((id) => {
    const ac = controllersRef.current.get(id);
    if (ac) {
      try { ac.abort(); } catch { /* ignore */ }
      controllersRef.current.delete(id);
    }
    clearTimer(id);
    if (uuidRef.current) forgetPull(uuidRef.current, id);
    setTransfers((list) => list.filter((t) => t.id !== id));
  }, [clearTimer]);

  const scheduleClear = useCallback((id, ms) => {
    clearTimer(id);
    const t = setTimeout(() => {
      setTransfers((list) => list.filter((row) => row.id !== id));
      controllersRef.current.delete(id);
      timersRef.current.delete(id);
    }, ms);
    timersRef.current.set(id, t);
  }, [clearTimer]);

  const cancelTransfer = useCallback((id) => {
    const ac = controllersRef.current.get(id);
    if (ac && !ac.signal.aborted) ac.abort();
  }, []);

  const abortAll = useCallback(() => {
    controllersRef.current.forEach((ac) => {
      try { ac.abort(); } catch { /* ignore */ }
    });
    controllersRef.current.clear();
    timersRef.current.forEach((t) => clearTimeout(t));
    timersRef.current.clear();
  }, []);

  useEffect(() => bindAuthAbort(() => {
    abortAll();
    setTransfers((list) => list.map((row) => (
      row.status === 'active' ? { ...row, status: 'cancelled' } : row
    )));
  }), [abortAll]);

  useEffect(() => () => {
    abortAll();
    timersRef.current.forEach((t) => clearTimeout(t));
    timersRef.current.clear();
  }, [abortAll]);

  const startTransfer = useCallback((opts) => {
    const id = opts.id || nextId(opts.kind || 'xfer');
    const ac = new AbortController();
    controllersRef.current.set(id, ac);

    setTransfers((list) => [
      ...list.filter((row) => row.id !== id),
      {
        id,
        kind: opts.kind || 'action',
        label: opts.label || 'Working…',
        status: 'active',
        pct: opts.pct ?? null,
        error: null,
        cancellable: opts.cancellable !== false,
      },
    ]);

    if (opts.kind === 'pull' && uuidRef.current && isWingsPullId(opts.persist?.id)) {
      rememberPull(uuidRef.current, { ...opts.persist, id: opts.persist.id });
    }

    const onProgress = ({ pct } = {}) => {
      if (ac.signal.aborted) return;
      if (pct == null) {
        patch(id, { pct: null });
        return;
      }
      patch(id, { pct: Math.max(0, Math.min(100, Number(pct))) });
    };

    const promise = (async () => {
      try {
        await opts.run({ signal: ac.signal, onProgress, transferId: id });
        if (ac.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
        patch(id, { status: 'done', pct: 100, error: null });
        if (uuidRef.current) forgetPull(uuidRef.current, id);
        scheduleClear(id, 1600);
        return true;
      } catch (e) {
        if (isAbortError(e) || ac.signal.aborted) {
          patch(id, { status: 'cancelled', error: null });
          if (uuidRef.current) forgetPull(uuidRef.current, id);
          scheduleClear(id, 1400);
          return false;
        }
        patch(id, { status: 'error', error: e?.message || 'Failed' });
        scheduleClear(id, 8000);
        throw e;
      } finally {
        controllersRef.current.delete(id);
      }
    })();

    return { id, abort: () => ac.abort(), promise, signal: ac.signal };
  }, [patch, scheduleClear]);

  return {
    transfers,
    startTransfer,
    cancelTransfer,
    dismissTransfer,
    abortAll,
    hasActive: transfers.some((row) => row.status === 'active'),
    journaledPulls: uuid ? readPullJournal(uuid) : [],
  };
}
