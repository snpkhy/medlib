import { type Catalog, canEdit, type LogEntry, type LogLevel } from "@medlib/shared";
import { AlertTriangle, CircleCheck, OctagonX, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { ErrorBox, Loading, PageHead } from "../components";
import type { Api } from "../lib/api";
import { describeLog, timeAgo } from "../lib/logs";
import { useMe } from "../lib/me";
import { hrefOf } from "../lib/router";
import { t } from "../lib/texts";

const FILTERS: (LogLevel | null)[] = [null, "info", "warn", "error"];
const ICONS = { info: CircleCheck, warn: AlertTriangle, error: OctagonX };

interface State {
  entries: LogEntry[];
  next: number | null;
  loading: boolean;
  error: unknown;
}

export function LogsScreen({ api, catalog }: { api: Api; catalog: Catalog }) {
  const me = useMe();
  const [level, setLevel] = useState<LogLevel | null>(null);
  const [reloads, setReloads] = useState(0);
  const [state, setState] = useState<State>({
    entries: [],
    next: null,
    loading: true,
    error: null,
  });

  // A new filter or "refresh" starts again from the newest entry.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `reloads` is the trigger, not an input
  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    api.logs(level, null).then(
      (page) =>
        live && setState({ entries: page.entries, next: page.next, loading: false, error: null }),
      (error) => live && setState({ entries: [], next: null, loading: false, error }),
    );
    return () => {
      live = false;
    };
  }, [api, level, reloads]);

  async function more() {
    if (state.next === null) return;
    setState((s) => ({ ...s, loading: true }));
    try {
      const page = await api.logs(level, state.next);
      setState((s) => ({
        entries: [...s.entries, ...page.entries],
        next: page.next,
        loading: false,
        error: null,
      }));
    } catch (error) {
      setState((s) => ({ ...s, loading: false, error }));
    }
  }

  if (!canEdit(me.role)) return <p className="muted">{t.forbidden}</p>;

  const now = new Date();
  return (
    <>
      <PageHead
        title={t.logs}
        sub={t.logsIntro}
        action={
          <button type="button" className="ghost" onClick={() => setReloads((n) => n + 1)}>
            <RefreshCw
              size={16}
              aria-hidden="true"
              className={state.loading ? "spin" : undefined}
            />
            {t.refresh}
          </button>
        }
      />
      {/* biome-ignore lint/a11y/useSemanticElements: a group of toggle buttons, not a form */}
      <div className="chips" role="group" aria-label={t.logFilter}>
        {FILTERS.map((f) => (
          <button
            key={f ?? "all"}
            type="button"
            className={f ? `chip chip--${f}` : "chip"}
            aria-pressed={level === f}
            onClick={() => setLevel(f)}
          >
            {t.logFilters[f ?? "all"]}
          </button>
        ))}
      </div>
      {state.error ? (
        <ErrorBox error={state.error} onRetry={() => setReloads((n) => n + 1)} />
      ) : null}
      {state.loading && state.entries.length === 0 ? (
        <Loading />
      ) : state.entries.length === 0 && !state.error ? (
        <div className="card empty">
          <CircleCheck size={28} aria-hidden="true" />
          <p className="muted">{t.noLogs}</p>
        </div>
      ) : (
        <ol className="card log-list">
          {state.entries.map((entry) => {
            const view = describeLog(entry, catalog);
            const Icon = ICONS[entry.level];
            return (
              <li key={entry.id} className={`log log--${entry.level}`}>
                <span className="log-icon" aria-hidden="true">
                  <Icon size={18} />
                </span>
                <span className="log-text">
                  <span className="log-title">{view.title}</span>
                  {view.detail && <span className="log-detail">{view.detail}</span>}
                  <small className="muted">
                    {entry.actor ? `${entry.actor} · ` : ""}
                    <time dateTime={`${entry.at.replace(" ", "T")}Z`}>
                      {timeAgo(entry.at, now)}
                    </time>
                  </small>
                </span>
                {view.open && (
                  <a className="button small ghost" href={hrefOf(view.open)}>
                    {t.open}
                  </a>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {state.next !== null && (
        <div className="more">
          <button
            type="button"
            className="ghost"
            disabled={state.loading}
            onClick={() => void more()}
          >
            {state.loading ? t.loading : t.more}
          </button>
        </div>
      )}
    </>
  );
}
