import { HeartPulse, RefreshCw } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { EcgMonitor, EcgPaper } from "../components/EcgCanvas";
import { Header, Segmented } from "../components/ui";
import {
  clampRate,
  describe,
  type Findings,
  GAINS,
  type Gain,
  isRhythm,
  LEADS,
  type Lead,
  makeRecord,
  RATE,
  RHYTHMS,
  type RhythmId,
  SPEEDS,
  type Speed,
  secondsOnPaper,
  trainerCase,
  trainerOptions,
} from "../lib/ecg";
import { type Dict, useT } from "../lib/i18n";

type Mode = "sheet" | "strip" | "monitor" | "trainer";
const MODES: Mode[] = ["sheet", "strip", "monitor", "trainer"];
const MONITOR_SECONDS = 30;

const newSeed = () => Math.floor(Math.random() * 1e9);

export function Ecg() {
  const { t } = useT();
  const [mode, setMode] = useState<Mode>("sheet");
  const [rhythm, setRhythm] = useState<RhythmId>("sinus");
  const [rate, setRate] = useState<number | null>(RATE.sinus?.def ?? 72);
  const [gain, setGain] = useState<Gain>(10);
  const [speed, setSpeed] = useState<Speed>(25);
  const [lead, setLead] = useState<Lead>("II");
  const [seed, setSeed] = useState(newSeed);

  const seconds = mode === "monitor" ? MONITOR_SECONDS : secondsOnPaper(speed);
  const record = useMemo(
    () => makeRecord(rhythm, rate, seconds, seed),
    [rhythm, rate, seconds, seed],
  );
  const name = t.ecg.rhythms[rhythm];

  const pick = (id: RhythmId) => {
    setRhythm(id);
    setRate(clampRate(id, null));
    setSeed(newSeed());
  };

  return (
    <>
      <Header title={t.ecg.title} parent="/lab" />
      <p className="note">{t.ecg.intro}</p>
      <Segmented
        label={t.ecg.title}
        value={mode}
        options={MODES.map((m) => ({ value: m, label: t.ecg.modes[m] }))}
        onChange={setMode}
      />

      {mode === "trainer" ? (
        <Trainer gain={gain} speed={speed} setGain={setGain} setSpeed={setSpeed} />
      ) : (
        <>
          <div className="ecg-controls card">
            <Select
              label={t.ecg.rhythm}
              value={rhythm}
              options={RHYTHMS.map((id) => ({ value: id, label: t.ecg.rhythms[id] }))}
              onChange={(v) => isRhythm(v) && pick(v)}
              wide
            />
            <RateSlider t={t} rhythm={rhythm} rate={rate} onChange={setRate} />
            {mode !== "monitor" && (
              <>
                <Select
                  label={t.ecg.gain}
                  value={String(gain)}
                  options={GAINS.map((g) => ({ value: String(g), label: t.ecg.gainUnit(g) }))}
                  onChange={(v) => setGain(Number(v) as Gain)}
                />
                <Select
                  label={t.ecg.speed}
                  value={String(speed)}
                  options={SPEEDS.map((s) => ({ value: String(s), label: t.ecg.speedUnit(s) }))}
                  onChange={(v) => setSpeed(Number(v) as Speed)}
                />
              </>
            )}
            {mode === "strip" && (
              <Select
                label={t.ecg.lead}
                value={lead}
                options={LEADS.map((l) => ({ value: l, label: l }))}
                onChange={(v) => setLead(v as Lead)}
              />
            )}
            <button
              type="button"
              className="btn btn--soft ecg-new"
              onClick={() => setSeed(newSeed())}
            >
              <RefreshCw size={18} />
              {t.ecg.newRecord}
            </button>
          </div>

          {mode === "monitor" ? (
            <EcgMonitor
              record={record}
              title={t.ecg.canvas(name)}
              rateText={`${t.ecg.monitorHr} ${describe(record).rate ?? "—"}`}
            />
          ) : (
            <EcgPaper
              record={record}
              speed={speed}
              gain={gain}
              layout={mode === "sheet" ? "sheet" : lead}
              title={t.ecg.canvas(name)}
            />
          )}
          <FindingsCard t={t} name={name} findings={describe(record)} />
        </>
      )}
      <p className="note note--center">{t.calc.disclaimer}</p>
    </>
  );
}

function Select(props: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  wide?: boolean;
}) {
  const id = useId();
  return (
    <div className={props.wide ? "ecg-field ecg-field--wide" : "ecg-field"}>
      <label htmlFor={id}>{props.label}</label>
      <select
        id={id}
        className="select"
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
      >
        {props.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function RateSlider(props: {
  t: Dict;
  rhythm: RhythmId;
  rate: number | null;
  onChange: (rate: number) => void;
}) {
  const id = useId();
  const spec = RATE[props.rhythm];
  const { t } = props;
  const text =
    !spec || props.rate === null
      ? t.ecg.noRate
      : spec.of === "atria"
        ? t.ecg.atrialRate(props.rate)
        : t.ecg.rate(props.rate);
  return (
    <div className="ecg-field">
      <label htmlFor={id}>{text}</label>
      <input
        id={id}
        className="range"
        type="range"
        min={spec?.min ?? 0}
        max={spec?.max ?? 1}
        step={1}
        value={props.rate ?? 0}
        disabled={!spec}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
    </div>
  );
}

function FindingsCard({ t, name, findings: f }: { t: Dict; name: string; findings: Findings }) {
  const rows: [string, string][] = [
    [t.ecg.fRate, f.rate === null ? t.ecg.none : t.ecg.perMin(f.rate)],
    [t.ecg.fRhythm, f.regular === null ? t.ecg.none : f.regular ? t.ecg.regular : t.ecg.irregular],
    [t.ecg.fP, t.ecg.p[f.p]],
  ];
  if (f.atrialRate !== null && f.atrialRate !== f.rate)
    rows.push([t.ecg.fAtrial, t.ecg.perMin(f.atrialRate)]);
  if (f.pr !== null) rows.push([t.ecg.fPr, f.pr === "variable" ? t.ecg.variable : t.ecg.ms(f.pr)]);
  if (f.qrs !== null) rows.push([t.ecg.fQrs, t.ecg.ms(f.qrs)]);
  if (f.qtc !== null) rows.push([t.ecg.fQtc, t.ecg.ms(f.qtc)]);
  if (f.stUp.length) rows.push([t.ecg.fStUp, f.stUp.join(", ")]);
  if (f.stDown.length) rows.push([t.ecg.fStDown, f.stDown.join(", ")]);
  return (
    <section className="card ecg-findings">
      <p className="eyebrow">{t.ecg.findings}</p>
      <h3>{name}</h3>
      <dl>
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <small className="muted">{t.ecg.findingsNote}</small>
    </section>
  );
}

function Trainer(props: {
  gain: Gain;
  speed: Speed;
  setGain: (g: Gain) => void;
  setSpeed: (s: Speed) => void;
}) {
  const { t } = useT();
  const [seed, setSeed] = useState(newSeed);
  const [picked, setPicked] = useState<RhythmId | null>(null);
  const [score, setScore] = useState({ right: 0, total: 0 });
  const c = useMemo(() => trainerCase(seed), [seed]);
  const options = useMemo(() => trainerOptions(c.rhythm, seed), [c.rhythm, seed]);
  const record = useMemo(
    () => makeRecord(c.rhythm, c.rate, secondsOnPaper(props.speed), seed),
    [c, props.speed, seed],
  );

  const choose = (id: RhythmId) => {
    if (picked) return;
    setPicked(id);
    setScore((s) => ({ right: s.right + (id === c.rhythm ? 1 : 0), total: s.total + 1 }));
  };
  const next = () => {
    setPicked(null);
    setSeed(newSeed());
  };

  return (
    <>
      <div className="ecg-trainer-head">
        <h2 className="section-label">{t.ecg.trainerAsk}</h2>
        <span className="badge">{t.ecg.score(score.right, score.total)}</span>
      </div>
      <EcgPaper
        record={record}
        speed={props.speed}
        gain={props.gain}
        layout="sheet"
        title={t.ecg.trainerAsk}
      />
      <div className="options ecg-options">
        {options.map((id) => {
          const state = !picked
            ? ""
            : id === c.rhythm
              ? " opt--ok"
              : id === picked
                ? " opt--bad"
                : " opt--dim";
          return (
            <button
              key={`${seed}-${id}`}
              type="button"
              className={`opt${state}`}
              disabled={picked !== null}
              onClick={() => choose(id)}
            >
              <span className="opt-letter">
                <HeartPulse size={16} />
              </span>
              <span className="opt-body">{t.ecg.rhythms[id]}</span>
            </button>
          );
        })}
      </div>
      {picked && (
        <>
          <p className={picked === c.rhythm ? "ecg-verdict ok" : "ecg-verdict bad"} role="status">
            {picked === c.rhythm ? t.ecg.right : t.ecg.wrong(t.ecg.rhythms[c.rhythm])}
          </p>
          <button type="button" className="btn btn--primary" onClick={next}>
            {t.ecg.next}
          </button>
        </>
      )}
      <div className="ecg-controls card">
        <Select
          label={t.ecg.gain}
          value={String(props.gain)}
          options={GAINS.map((g) => ({ value: String(g), label: t.ecg.gainUnit(g) }))}
          onChange={(v) => props.setGain(Number(v) as Gain)}
        />
        <Select
          label={t.ecg.speed}
          value={String(props.speed)}
          options={SPEEDS.map((s) => ({ value: String(s), label: t.ecg.speedUnit(s) }))}
          onChange={(v) => props.setSpeed(Number(v) as Speed)}
        />
      </div>
    </>
  );
}
