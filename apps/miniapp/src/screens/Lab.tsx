import {
  Activity,
  BicepsFlexed,
  Bone,
  Box,
  Calculator,
  ChevronRight,
  Droplets,
  ExternalLink,
  FlaskConical,
  HeartPulse,
  Link2,
  Ruler,
  Scale,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { ErrorState, Header, Loading, SectionLabel, Segmented } from "../components/ui";
import { ATLAS_GROUPS, type AtlasGroup, groupModels } from "../lib/atlas";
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
  const { t } = useT();
  const models = useAsync("models", loadModels);
  const count = models.data ? t.lab.models(models.data.length) : null;

  return (
    <>
      <Header title={t.lab.title} icon={<FlaskConical size={22} />} />
      <p className="note">{t.lab.intro}</p>
      <div className="hub">
        <HubCard
          icon={<HeartPulse size={24} />}
          title={t.ecg.title}
          text={t.ecg.text}
          badge={t.ecg.eyebrow}
          to="/lab/ecg"
        >
          <svg className="hub-ecg" viewBox="0 0 300 40" aria-hidden="true">
            <polyline points="0,24 70,24 84,24 92,8 102,36 110,24 150,24 164,24 172,8 182,36 190,24 230,24 244,24 252,8 262,36 270,24 300,24" />
          </svg>
        </HubCard>
        <HubCard
          icon={<Box size={24} />}
          title={t.lab.atlas}
          text={t.lab.atlasShort}
          meta={count}
          to="/lab/atlas"
        >
          <span className="hub-groups">
            {ATLAS_GROUPS.map((g) => (
              <span key={g} className="badge">
                {GROUP_ICONS[g]} {t.lab.groups[g]}
              </span>
            ))}
          </span>
        </HubCard>
        <HubCard
          icon={<Calculator size={24} />}
          title={t.lab.calculators}
          text={t.lab.calculatorsShort}
          meta={t.lab.count(CALCULATORS.length)}
          to="/lab/calc"
        />
      </div>
    </>
  );
}

function HubCard(props: {
  icon: ReactNode;
  title: string;
  text: string;
  to: string;
  badge?: string;
  meta?: string | null;
  children?: ReactNode;
}) {
  return (
    <button type="button" className="hub-card" onClick={() => navigate(props.to)}>
      <span className="hub-head">
        <span className="icon-tile">{props.icon}</span>
        {props.badge && <span className="badge badge--new">{props.badge}</span>}
        <ChevronRight size={20} className="chev" />
      </span>
      <strong>{props.title}</strong>
      <small>{props.text}</small>
      {props.children}
      {props.meta && <span className="hub-meta">{props.meta}</span>}
    </button>
  );
}

const GROUP_ICONS: Record<AtlasGroup, ReactNode> = {
  bones: <Bone size={16} aria-hidden="true" />,
  joints: <Link2 size={16} aria-hidden="true" />,
  muscles: <BicepsFlexed size={16} aria-hidden="true" />,
};

// The section stays picked while the app is open, so coming back from a model shows the same list.
let lastGroup: AtlasGroup = "bones";

/** The BodyParts3D models, one section at a time: bones, joints or muscles. */
export function AtlasList() {
  const { t, lang } = useT();
  const models = useAsync("models", loadModels);
  const [group, setGroup] = useState<AtlasGroup>(lastGroup);
  const groups = models.data ? groupModels(models.data) : null;
  const pick = (g: AtlasGroup) => {
    lastGroup = g;
    setGroup(g);
  };

  return (
    <>
      <Header title={t.lab.atlas} parent="/lab" icon={<Box size={22} />} />
      <p className="note">{t.lab.atlasText}</p>
      {models.error ? (
        <ErrorState onRetry={models.reload} />
      ) : !groups ? (
        <Loading />
      ) : (
        <>
          <Segmented
            label={t.lab.section}
            value={group}
            options={ATLAS_GROUPS.map((g) => ({
              value: g,
              label: `${t.lab.groups[g]} · ${groups[g].length}`,
            }))}
            onChange={pick}
          />
          <p className="atlas-group-text">
            {GROUP_ICONS[group]} {t.lab.groupText[group]}
          </p>
          <div className="model-grid">
            {groups[group].map((m) => (
              <button
                key={m.id}
                type="button"
                className="model-card"
                onClick={() => navigate(`/lab/atlas/${m.id}`)}
              >
                <span className="row-icon">{GROUP_ICONS[group]}</span>
                <span className="row-text">
                  <strong>{loc(m.title, lang)}</strong>
                  <small>{t.n.parts(m.parts)}</small>
                </span>
                <ChevronRight size={20} className="chev" />
              </button>
            ))}
          </div>
        </>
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
    </>
  );
}

export function CalcList() {
  const { t } = useT();
  return (
    <>
      <Header title={t.lab.calculators} parent="/lab" icon={<Calculator size={22} />} />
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
      <p className="note">{t.calc.disclaimer}</p>
    </>
  );
}

/** Third-party models on Sketchfab, grouped by body system. */
export function ExternalList() {
  const { t, lang } = useT();
  const groups = useAsync("external", loadExternalModels);

  return (
    <>
      <Header title={t.lab.external} parent="/lab/atlas" icon={<ExternalLink size={22} />} />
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
