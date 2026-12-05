import { type Catalog, canManageUsers, type LogEntry } from "@medlib/shared";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  CircleCheck,
  Copy,
  OctagonX,
  RefreshCw,
} from "lucide-react";
import { Fragment, useEffect, useState } from "react";
import { ErrorBox, Loading, PageHead } from "../components";
import type { Api } from "../lib/api";
import { dateAndTime, describeLog, type LogView, logReport } from "../lib/logs";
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
  const [expanded, setExpanded] = useState<number | null>(null);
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

  if (!canManageUsers(me.role)) return <p className="muted">{t.forbidden}</p>;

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
      ) : state.entries.length === 0 ? (
        state.error ? null : (
          <div className="card empty">
            <CircleCheck size={28} aria-hidden="true" />
            <p className="muted">{t.noLogs}</p>
          </div>
        )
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
                const open = expanded === entry.id;
                const detailsId = `log-details-${entry.id}`;
                return (
                  <Fragment key={entry.id}>
                    <tr className={`log log--${entry.level}${open ? " log--open" : ""}`}>
                      <td className="log-what" data-label={t.logCols.what}>
                        <span className="level">
                          <Icon size={14} aria-label={t.logLevelNames[entry.level]} />
                          {view.what}
                        </span>
                        {view.changes.length > 0 && (
                          <ul className="log-changes">
                            {view.changes.map((line) => (
                              <li key={line}>{line}</li>
                            ))}
                          </ul>
                        )}
                        {view.detail && <span className="log-detail">{view.detail}</span>}
                        <button
                          type="button"
                          className="log-more"
                          aria-expanded={open}
                          aria-controls={detailsId}
                          onClick={() => setExpanded(open ? null : entry.id)}
                        >
                          {open ? t.logHideDetails : t.logDetails}
                          <ChevronDown size={14} aria-hidden="true" />
                        </button>
                      </td>
                      <td className="log-who" data-label={t.logCols.who}>
                        {entry.actor ?? <span className="muted">{t.system}</span>}
                      </td>
                      <td className="log-where" data-label={t.logCols.where}>
                        <Where view={view} />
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
                    {open && (
                      <tr className="log-details-row" id={detailsId}>
                        <td colSpan={4}>
                          <LogDetails entry={entry} view={view} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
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

/** "Контент › Анатомія › Тема 1. Кістки › Питання 1.1", a link while the item exists. */
function Where({ view }: { view: LogView }) {
  const path = (
    <span className="crumbs">
      {view.where.map((part, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: parts of a path can repeat
        <span key={i} className="crumb">
          {part}
        </span>
      ))}
    </span>
  );
  return view.open ? <a href={hrefOf(view.open)}>{path}</a> : path;
}

/** The technical side of an entry, and a button that copies it for a developer. */
function LogDetails({ entry, view }: { entry: LogEntry; view: LogView }) {
  const [copied, setCopied] = useState(false);
  const rows: [string, string][] = [
    [t.logDetailRows.id, String(entry.id)],
    [t.logDetailRows.at, entry.at],
    [t.logDetailRows.request, `${entry.method} /v1/${entry.target}`],
    [t.logDetailRows.response, `${entry.status}${entry.message ? ` · ${entry.message}` : ""}`],
  ];
  if (entry.requestId) rows.push([t.logDetailRows.requestId, entry.requestId]);
  if (entry.durationMs !== null) rows.push([t.logDetailRows.duration, t.logMs(entry.durationMs)]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(logReport(entry, view));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="log-details">
      <div className="log-details-head">
        <strong>{t.logDetailsTitle}</strong>
        <button type="button" className="ghost small" onClick={() => void copy()}>
          {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          {copied ? t.logCopied : t.logCopy}
        </button>
      </div>
      <dl>
        {rows.map(([label, value]) => (
          <div key={label} className={label === t.logDetailRows.request ? "wide" : undefined}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {entry.details && (
        <>
          <p className="log-details-label">{t.logDetailRows.details}</p>
          <pre>{entry.details}</pre>
        </>
      )}
    </div>
  );
}
