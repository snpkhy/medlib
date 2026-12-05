import { type Catalog, canEdit, type LogEntry } from "@medlib/shared";
import { AlertTriangle, CircleCheck, OctagonX, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { ErrorBox, Loading, PageHead } from "../components";
import type { Api } from "../lib/api";
import { dateAndTime, describeLog } from "../lib/logs";
import { useMe } from "../lib/me";
import { hrefOf } from "../lib/router";
import { t } from "../lib/texts";

const ICONS = { info: CircleCheck, warn: AlertTriangle, error: OctagonX };

interface State {
  entries: LogEntry[];
  next: number | null;
  loading: boolean;
  error: unknown;
}

export function LogsScreen({ api, catalog }: { api: Api; catalog: Catalog }) {
  const me = useMe();
  const [reloads, setReloads] = useState(0);
  const [state, setState] = useState<State>({
    entries: [],
    next: null,
    loading: true,
    error: null,
  });

  // "Refresh" starts again from the newest entry.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `reloads` is the trigger, not an input
  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    api.logs(null, null).then(
      (page) =>
        live && setState({ entries: page.entries, next: page.next, loading: false, error: null }),
      (error) => live && setState({ entries: [], next: null, loading: false, error }),
    );
    return () => {
      live = false;
    };
  }, [api, reloads]);

  async function more() {
    if (state.next === null) return;
    setState((s) => ({ ...s, loading: true }));
    try {
      const page = await api.logs(null, state.next);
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
        <div className="card table-card">
          <table className="log-table">
            <thead>
              <tr>
                <th scope="col">{t.logCols.what}</th>
                <th scope="col">{t.logCols.who}</th>
                <th scope="col">{t.logCols.where}</th>
                <th scope="col">{t.logCols.when}</th>
              </tr>
            </thead>
            <tbody>
              {state.entries.map((entry) => {
                const view = describeLog(entry, catalog);
                const Icon = ICONS[entry.level];
                const when = dateAndTime(entry.at);
                return (
                  <tr key={entry.id} className={`log log--${entry.level}`}>
                    <td className="log-what" data-label={t.logCols.what}>
                      <span className="level">
                        <Icon size={14} aria-label={t.logLevelNames[entry.level]} />
                        {view.what}
                      </span>
                      {view.detail && <span className="log-detail">{view.detail}</span>}
                    </td>
                    <td className="log-who" data-label={t.logCols.who}>
                      {entry.actor ?? <span className="muted">{t.system}</span>}
                    </td>
                    <td className="log-where" data-label={t.logCols.where}>
                      {view.open ? <a href={hrefOf(view.open)}>{view.where}</a> : view.where}
                    </td>
                    <td className="log-when" data-label={t.logCols.when}>
                      {when ? (
                        <time dateTime={when.iso}>
                          <span>{when.date}</span>
                          <span>{when.time}</span>
                        </time>
                      ) : (
                        entry.at
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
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
