import {
  Activity,
  Box,
  ChevronRight,
  Droplets,
  ExternalLink,
  FlaskConical,
  HeartPulse,
  Ruler,
  Scale,
} from "lucide-react";
import type { ReactNode } from "react";
import { ErrorState, Header, Loading, SectionLabel } from "../components/ui";
import { loadExternalModels, loadModels } from "../lib/data";
import { type Dict, useT } from "../lib/i18n";
import { navigate } from "../lib/router";
import { loc } from "../lib/types";
import { useAsync } from "../lib/useAsync";

export const CALCULATORS = ["bmi", "bsa", "egfr", "map", "drip"] as const;
export type CalcId = (typeof CALCULATORS)[number];

const CALC_ICONS: Record<CalcId, ReactNode> = {
  bmi: <Scale size={20} />,
  bsa: <Ruler size={20} />,
  egfr: <Activity size={20} />,
  map: <HeartPulse size={20} />,
  drip: <Droplets size={20} />,
};

export function calcText(t: Dict, id: CalcId) {
  return t.calc[id];
}

export function Lab() {
  const { t, lang } = useT();
  const models = useAsync("models", loadModels);

  return (
    <>
      <Header title={t.lab.title} icon={<FlaskConical size={22} />} />

      <section className="hero ecg-promo">
        <p className="eyebrow">{t.ecg.eyebrow}</p>
        <h3>{t.ecg.title}</h3>
        <p>{t.ecg.text}</p>
        <svg className="ecg-promo-line" viewBox="0 0 300 40" aria-hidden="true">
          <polyline points="0,24 70,24 84,24 92,8 102,36 110,24 150,24 164,24 172,8 182,36 190,24 230,24 244,24 252,8 262,36 270,24 300,24" />
        </svg>
        <button type="button" className="btn btn--primary" onClick={() => navigate("/lab/ecg")}>
          {t.ecg.open} <ChevronRight size={20} />
        </button>
      </section>

      <SectionLabel>{t.lab.atlas}</SectionLabel>
      <p className="note">{t.lab.atlasText}</p>
      {models.error ? (
        <ErrorState onRetry={models.reload} />
      ) : !models.data ? (
        <Loading />
      ) : (
        <div className="grid">
          {models.data.map((m) => (
            <button
              key={m.id}
              type="button"
              className="model-card"
              onClick={() => navigate(`/lab/atlas/${m.id}`)}
            >
              <span className="row-icon">
                <Box size={20} />
              </span>
              <strong>{loc(m.title, lang)}</strong>
              <small>{t.n.parts(m.parts)}</small>
            </button>
          ))}
        </div>
      )}
      <div className="list">
        <button type="button" className="row" onClick={() => navigate("/lab/ext")}>
          <span className="row-icon">
            <ExternalLink size={20} />
          </span>
          <span className="row-text">
            <strong>{t.lab.external}</strong>
            <small>{t.lab.externalText}</small>
          </span>
          <ChevronRight size={20} className="chev" />
        </button>
      </div>

      <SectionLabel>{t.lab.calculators}</SectionLabel>
      <div className="list">
        {CALCULATORS.map((id) => (
          <button
            key={id}
            type="button"
            className="row"
            onClick={() => navigate(`/lab/calc/${id}`)}
          >
            <span className="row-icon">{CALC_ICONS[id]}</span>
            <span className="row-text">
              <strong>{calcText(t, id).title}</strong>
              <small>{calcText(t, id).text}</small>
            </span>
            <ChevronRight size={20} className="chev" />
          </button>
        ))}
      </div>
    </>
  );
}

/** Third-party models on Sketchfab, grouped by body system. */
export function ExternalList() {
  const { t, lang } = useT();
  const groups = useAsync("external", loadExternalModels);

  return (
    <>
      <Header title={t.lab.external} parent="/lab" icon={<ExternalLink size={22} />} />
      <p className="note">{t.lab.extCredit}</p>
      {groups.error ? (
        <ErrorState onRetry={groups.reload} />
      ) : !groups.data ? (
        <Loading />
      ) : (
        groups.data.map((g) => (
          <div key={g.title.uk} className="stack">
            <SectionLabel>{loc(g.title, lang)}</SectionLabel>
            <div className="list">
              {g.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="row"
                  onClick={() => navigate(`/lab/ext/${item.id}`)}
                >
                  <span className="row-icon">
                    <Box size={20} />
                  </span>
                  <span className="row-text">
                    <strong>{loc(item.title, lang)}</strong>
                  </span>
                  <ChevronRight size={20} className="chev" />
                </button>
              ))}
            </div>
          </div>
        ))
      )}
    </>
  );
}

export function ExternalModel({ id }: { id: string }) {
  const { t, lang } = useT();
  const groups = useAsync("external", loadExternalModels);
  const item = groups.data?.flatMap((g) => g.items).find((i) => i.id === id);
  // The id goes into a URL, so only the known Sketchfab id format is accepted.
  if (!/^[0-9a-f]{32}$/.test(id)) return <ErrorState text={t.common.notFound} />;

  return (
    <>
      <Header title={item ? loc(item.title, lang) : t.lab.external} parent="/lab/ext" />
      <div className="viewer viewer--embed">
        <iframe
          title={item ? loc(item.title, lang) : t.lab.external}
          src={`https://sketchfab.com/models/${id}/embed?autostart=1&dnt=1`}
          allow="autoplay; fullscreen; xr-spatial-tracking"
          allowFullScreen
        />
      </div>
      <p className="note">{t.lab.extCredit}</p>
      <a
        className="btn btn--soft"
        href={`https://sketchfab.com/models/${id}`}
        target="_blank"
        rel="noreferrer"
      >
        {t.lab.openSketchfab} <ExternalLink size={18} />
      </a>
    </>
  );
}
