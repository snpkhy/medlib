import { useCallback, useEffect, useState } from "react";

export interface Async<T> {
  data: T | null;
  error: boolean;
  reload: () => void;
}

/** Runs `load` whenever `key` changes and exposes the result. */
export function useAsync<T>(key: string, load: () => Promise<T>): Async<T> {
  const [result, setResult] = useState<{ key: string; data: T | null; error: boolean }>({
    key,
    data: null,
    error: false,
  });
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `load` is identified by `key`
  useEffect(() => {
    let cancelled = false;
    load().then(
      (data) => !cancelled && setResult({ key, data, error: false }),
      () => !cancelled && setResult({ key, data: null, error: true }),
    );
    return () => {
      cancelled = true;
    };
  }, [key, attempt]);

  const reload = useCallback(() => {
    setResult((r) => ({ ...r, error: false }));
    setAttempt((n) => n + 1);
  }, []);

  // Never show data that belongs to a previous key.
  const fresh = result.key === key;
  return { data: fresh ? result.data : null, error: fresh && result.error, reload };
}
