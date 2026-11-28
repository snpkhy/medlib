import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { useT } from "../lib/i18n";
import { up } from "../lib/router";
import { inTelegram } from "../lib/tg";

export function Header(props: {
  title: string;
  icon?: ReactNode;
  /** Parent route. Renders a back arrow in the browser; Telegram shows its native button. */
  parent?: string;
  aside?: ReactNode;
}) {
  const { t } = useT();
  return (
    <header className="header">
      {props.parent && !inTelegram ? (
        <button
          type="button"
          className="icon-tile icon-tile--button"
          aria-label={t.common.back}
          onClick={() => up(props.parent as string)}
        >
          <ArrowLeft size={22} />
        </button>
      ) : props.icon ? (
        <span className="icon-tile">{props.icon}</span>
      ) : null}
      <h1>{props.title}</h1>
      {props.aside}
    </header>
  );
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <h2 className="section-label">{children}</h2>;
}

export function ProgressBar({ value }: { value: number }) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      className="bar"
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <span style={{ width: `${clamped}%` }} />
    </div>
  );
}

/** Pill-shaped switch between a few options. */
export function Segmented<T extends string | number>(props: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div
      className="segmented"
      role="radiogroup"
      aria-label={props.label}
      style={{ gridTemplateColumns: `repeat(${props.options.length}, 1fr)` }}
    >
      {props.options.map((o) => (
        // biome-ignore lint/a11y/useSemanticElements: styled segmented control
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={props.value === o.value}
          className={props.value === o.value ? "active" : ""}
          onClick={() => props.onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Loading({ text }: { text?: string }) {
  const { t } = useT();
  return (
    <div className="state">
      <span className="spinner" aria-hidden="true" />
      <p>{text ?? t.common.loading}</p>
    </div>
  );
}

export function ErrorState({ text, onRetry }: { text?: string; onRetry?: () => void }) {
  const { t } = useT();
  return (
    <div className="state">
      <p>{text ?? t.common.loadError}</p>
      {onRetry && (
        <button type="button" className="btn btn--soft" onClick={onRetry}>
          {t.common.retry}
        </button>
      )}
    </div>
  );
}
