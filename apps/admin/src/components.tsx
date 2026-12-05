import { canEdit } from "@medlib/shared";
import { ArrowLeft, ChevronRight, Plus } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { errorText } from "./lib/errors";
import { useMe } from "./lib/me";
import { hrefOf } from "./lib/router";
import type { Route } from "./lib/routes";
import { t } from "./lib/texts";

export function Back({ to, label = t.back }: { to: Route; label?: string }) {
  return (
    <a className="back" href={hrefOf(to)}>
      <ArrowLeft size={16} aria-hidden="true" />
      {label}
    </a>
  );
}

export function NotFound({ back }: { back: Route }) {
  return (
    <>
      <Back to={back} />
      <p className="muted">{t.notFound}</p>
    </>
  );
}

export function Loading() {
  return (
    <div className="loading" role="status">
      <span className="spinner" aria-hidden="true" />
      {t.loading}
    </div>
  );
}

/** Title of a screen, with a short line under it and an optional action on the right. */
export function PageHead({
  title,
  sub,
  action,
}: {
  title: string;
  sub?: string;
  action?: ReactNode;
}) {
  return (
    <header className="page-head">
      <div>
        <h1>{title}</h1>
        {sub && <p className="muted">{sub}</p>}
      </div>
      {action}
    </header>
  );
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="error" role="alert">
      <p>{errorText(error)}</p>
      {onRetry && (
        <button type="button" className="ghost" onClick={onRetry}>
          {t.retry}
        </button>
      )}
    </div>
  );
}

interface FieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  disabled?: boolean;
  hint?: string;
  required?: boolean;
}

export function Field({ label, value, onChange, multiline, disabled, hint, required }: FieldProps) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {required && <b className="req"> *</b>}
      </label>
      {multiline ? (
        <textarea id={id} value={value} rows={3} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input
          id={id}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {hint && <small className="muted">{hint}</small>}
    </div>
  );
}

export function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="card">
      <header className="section-head">
        <h2>{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}

export interface ItemRow {
  key: string;
  to: Route;
  title: string;
  meta?: string;
  /** A short number or code shown in a tile before the title, e.g. a topic number. */
  lead?: string;
}

export function ItemList({ items }: { items: ItemRow[] }) {
  if (items.length === 0) return <p className="muted">{t.noItems}</p>;
  return (
    <ul className="items">
      {items.map((item) => (
        <li key={item.key}>
          <a href={hrefOf(item.to)}>
            {item.lead !== undefined && <span className="lead">{item.lead}</span>}
            <span className="item-text">
              <span className="item-title">{item.title}</span>
              {item.meta && <small className="muted">{item.meta}</small>}
            </span>
            <ChevronRight className="chev" size={18} aria-hidden="true" />
          </a>
        </li>
      ))}
    </ul>
  );
}

export function AddLink({ to, label }: { to: Route; label: string }) {
  if (!canEdit(useMe().role)) return null;
  return (
    <a className="button small" href={hrefOf(to)}>
      <Plus size={16} aria-hidden="true" />
      {label}
    </a>
  );
}

type Status =
  | { kind: "idle" }
  | { kind: "busy" }
  | { kind: "saved" }
  | { kind: "error"; error: unknown };

/** Runs a save or delete and tracks its state for the form footer. */
export function useSubmit() {
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  async function run(action: () => Promise<void>): Promise<boolean> {
    setStatus({ kind: "busy" });
    try {
      await action();
      setStatus({ kind: "saved" });
      return true;
    } catch (error) {
      setStatus({ kind: "error", error });
      return false;
    }
  }
  const fail = (error: unknown) => setStatus({ kind: "error", error });
  return { status, run, fail };
}

interface FooterProps {
  status: Status;
  onDelete?: () => void;
}

/** Save and delete buttons; viewers see a note instead. */
export function FormFooter({ status, onDelete }: FooterProps) {
  const me = useMe();
  const busy = status.kind === "busy";
  if (!canEdit(me.role)) return <p className="read-only">{t.readOnly}</p>;
  return (
    <div className="footer">
      {status.kind === "error" && <ErrorBox error={status.error} />}
      {status.kind === "saved" && (
        <p className="ok" role="status">
          {t.saved}. {t.publicDelay}
        </p>
      )}
      <div className="buttons">
        <button type="submit" disabled={busy}>
          {busy ? t.saving : t.save}
        </button>
        {onDelete && (
          <button type="button" className="danger" disabled={busy} onClick={onDelete}>
            {t.delete}
          </button>
        )}
      </div>
    </div>
  );
}
