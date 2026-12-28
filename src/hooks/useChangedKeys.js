import { useEffect, useRef, useState } from 'react';

// Which rows just appeared or changed from a live update, so the page can add the aeye-flash class to them.
// getKey gives a row's id; getSignature gives what counts as a change (for example its status).
// Nothing flashes on the first load. Each key stays in the set for 1.2s.
export function useChangedKeys(rows, getKey, getSignature, ready = true) {
  const seen = useRef(null); // key -> signature
  const [changed, setChanged] = useState(() => new Set());
  const timers = useRef([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    if (!ready) return;
    const next = new Map(rows.map((r) => [getKey(r), getSignature(r)]));
    if (seen.current === null) {
      seen.current = next;
      return;
    }
    const fresh = [];
    next.forEach((sig, key) => {
      if (seen.current.get(key) !== sig) fresh.push(key);
    });
    seen.current = next;
    if (fresh.length === 0) return;

    setChanged((prev) => new Set([...prev, ...fresh]));
    timers.current.push(
      setTimeout(() => {
        setChanged((prev) => {
          const left = new Set(prev);
          fresh.forEach((k) => left.delete(k));
          return left;
        });
      }, 1200)
    );
    // getKey and getSignature are expected to be simple inline functions; rows drive the effect
  }, [rows, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  return changed;
}
