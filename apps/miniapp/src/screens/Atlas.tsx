import { Eye, EyeOff, RotateCcw, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ErrorState, Header, Loading, SectionLabel } from "../components/ui";
import { loadModelParts, loadModels, modelUrl } from "../lib/data";
import { useT } from "../lib/i18n";
import { haptic } from "../lib/tg";
import { loc, type ModelMeta, type ModelPart, type PartType } from "../lib/types";
import { useAsync } from "../lib/useAsync";
import type { Viewer } from "../lib/viewer3d";

const TYPE_ORDER: PartType[] = ["bone", "joint", "ligament", "muscle", "tendon"];
/** Stands out against both bone (ivory) and muscle (red) surfaces. */
const HIGHLIGHT = "#19c2ff";

export function AtlasModel({ id }: { id: string }) {
  const { t, lang } = useT();
  const models = useAsync("models", loadModels);
  const parts = useAsync(`parts:${id}`, () => loadModelParts(id));
  const meta = models.data?.find((m) => m.id === id);

  if (models.error || parts.error) {
    return (
      <>
        <Header title={t.lab.atlas} parent="/lab/atlas" />
        <ErrorState
          onRetry={() => {
            models.reload();
            parts.reload();
          }}
        />
      </>
    );
  }
  if (models.data && !meta) {
    return (
      <>
        <Header title={t.lab.atlas} parent="/lab/atlas" />
        <ErrorState text={t.common.notFound} />
      </>
    );
  }

  return (
    <>
      <Header title={meta ? loc(meta.title, lang) : t.lab.atlas} parent="/lab/atlas" />
      {meta && parts.data ? <ModelView key={id} meta={meta} parts={parts.data} /> : <Loading />}
    </>
  );
}

function ModelView({ meta, parts }: { meta: ModelMeta; parts: ModelPart[] }) {
  const { t, lang } = useT();
  const container = useRef<HTMLDivElement>(null);
  const viewer = useRef<Viewer | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [progress, setProgress] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [query, setQuery] = useState("");

  useEffect(() => {
    const el = container.current;
    if (!el) return;
    let cancelled = false;
    import("../lib/viewer3d")
      .then(({ createViewer }) =>
        createViewer(el, {
          url: modelUrl(meta.id),
          partIds: parts.map((p) => p.id),
          highlight: HIGHLIGHT,
          onProgress: setProgress,
          onPick: (partId) => {
            haptic.tap();
            setSelected(partId);
            viewer.current?.select(partId);
          },
        }),
      )
      .then(
        (v) => {
          if (cancelled) {
            v.dispose();
            return;
          }
          viewer.current = v;
          setStatus("ready");
        },
        () => !cancelled && setStatus("error"),
      );
    return () => {
      cancelled = true;
      viewer.current?.dispose();
      viewer.current = null;
    };
  }, [meta.id, parts]);

  const byId = useMemo(() => new Map(parts.map((p) => [p.id, p])), [parts]);
  const current = selected ? byId.get(selected) : undefined;

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (p: ModelPart) =>
      q === "" || [p.la, p.uk, p.en].some((s) => s.toLowerCase().includes(q));
    return TYPE_ORDER.map((type) => ({
      type,
      items: parts
        .filter((p) => p.type === type && match(p))
        .sort((a, b) => a.la.localeCompare(b.la)),
    })).filter((g) => g.items.length > 0);
  }, [parts, query]);

  const choose = (partId: string) => {
    setSelected(partId);
    if (hidden.has(partId)) toggleHidden(partId);
    viewer.current?.select(partId, true);
    container.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const toggleHidden = (partId: string) => {
    const next = new Set(hidden);
    const hide = !next.has(partId);
    if (hide) next.add(partId);
    else next.delete(partId);
    setHidden(next);
    viewer.current?.setHidden(partId, hide);
  };

  const showAll = () => {
    setHidden(new Set());
    viewer.current?.showAll();
  };

  return (
    <>
      <div className="viewer" ref={container}>
        {status === "loading" && (
          <div className="viewer-overlay">
            <span className="spinner" aria-hidden="true" />
            <p>{t.lab.loadingModel((meta.bytes / 1_048_576).toFixed(1))}</p>
            <div className="bar">
              <span style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
          </div>
        )}
        {status === "error" && (
          <div className="viewer-overlay">
            <p>{t.lab.modelError}</p>
          </div>
        )}
        {status === "ready" && (
          <div className="viewer-tools">
            {hidden.size > 0 && (
              <button type="button" className="chip-btn" onClick={showAll}>
                <Eye size={16} /> {t.lab.showAll}
              </button>
            )}
            <button
              type="button"
              className="chip-btn"
              aria-label={t.lab.resetView}
              onClick={() => viewer.current?.resetView()}
            >
              <RotateCcw size={16} />
            </button>
          </div>
        )}
      </div>

      {current ? (
        <div className="part-card">
          <div>
            <p className="eyebrow">{t.lab.type[current.type]}</p>
            <strong>{current.la}</strong>
            <p>{lang === "uk" ? current.uk : current.en}</p>
          </div>
          <button type="button" className="chip-btn" onClick={() => toggleHidden(current.id)}>
            {hidden.has(current.id) ? <Eye size={16} /> : <EyeOff size={16} />}
            {hidden.has(current.id) ? t.lab.showAll : t.lab.hide}
          </button>
        </div>
      ) : (
        <p className="note note--center">{t.lab.tapHint}</p>
      )}

      <label className="search">
        <Search size={18} />
        <input
          type="search"
          value={query}
          placeholder={t.lab.search}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>

      {groups.length === 0 && <p className="note note--center">{t.lab.nothingFound}</p>}
      {groups.map((g) => (
        <div key={g.type} className="stack">
          <SectionLabel>
            {t.lab.types[g.type]} · {g.items.length}
          </SectionLabel>
          <div className="list">
            {g.items.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`row row--compact${p.id === selected ? " row--selected" : ""}`}
                onClick={() => choose(p.id)}
              >
                <span className="row-text">
                  <strong>{p.la}</strong>
                  <small>{lang === "uk" ? p.uk : p.en}</small>
                </span>
                {hidden.has(p.id) && <EyeOff size={16} className="chev" />}
              </button>
            ))}
          </div>
        </div>
      ))}

      <p className="note">{t.lab.credit}</p>
    </>
  );
}
