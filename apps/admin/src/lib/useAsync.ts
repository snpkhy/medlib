import { useCallback, useEffect, useState } from "react";

export interface Async<T> {
  data: T | null;
  error: unknown;
  reload: () => void;
}

/** Runs `load` whenever `key` changes; `reload` runs it again and keeps the old data meanwhile. */
export function useAsync<T>(key: string, load: () => Promise<T>): Async<T> {
  const [result, setResult] = useState<{ key: string; data: T | null; error: unknown }>({
    key,
    data: null,
    error: null,
  });
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `load` is identified by `key`
  useEffect(() => {
    let cancelled = false;
    load().then(
      (data) => !cancelled && setResult({ key, data, error: null }),
      (error: unknown) => !cancelled && setResult({ key, data: null, error }),
    );
    return () => {
      cancelled = true;
    };
  }, [key, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const fresh = result.key === key;
  return { data: fresh ? result.data : null, error: fresh ? result.error : null, reload };
}
