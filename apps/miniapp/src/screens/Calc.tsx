import { type ReactNode, useState } from "react";
import { ErrorState, Header, Segmented } from "../components/ui";
import {
  bmi,
  bmiClass,
  bsa,
  dripRate,
  egfr,
  gfrStage,
  meanArterialPressure,
  type Sex,
} from "../lib/calc";
import { type Dict, useT } from "../lib/i18n";
import type { Lang } from "../lib/types";
import { CALCULATORS, type CalcId, calcText } from "./Lab";

/** Accepts both "72.5" and "72,5". */
function num(raw: string): number {
  return raw.trim() === "" ? Number.NaN : Number(raw.replace(",", "."));
}

function fmt(value: number, lang: Lang, digits = 1): string {
  return value.toLocaleString(lang === "uk" ? "uk-UA" : "en-US", {
    maximumFractionDigits: digits,
  });
}

function Field(props: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="field">
      <span>{props.label}</span>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
      />
    </label>
  );
}

interface Output {
  value: string;
  unit: string;
  note?: string;
}

function ResultCard({ t, outputs }: { t: Dict; outputs: Output[] | null }) {
  return (
    <section className="hero result-card" aria-live="polite">
      <p className="eyebrow">{t.calc.result}</p>
      {outputs ? (
        outputs.map((o) => (
          <div key={o.unit}>
            <h3>
              {o.value} <small>{o.unit}</small>
            </h3>
            {o.note && <p>{o.note}</p>}
          </div>
        ))
      ) : (
        <p>{t.calc.fill}</p>
      )}
    </section>
  );
}

function useFields<K extends string>(keys: readonly K[]) {
  const [values, setValues] = useState(
    () => Object.fromEntries(keys.map((k) => [k, ""])) as Record<K, string>,
  );
  const set = (key: K) => (value: string) => setValues((v) => ({ ...v, [key]: value }));
  return { values, set };
}

function Bmi({ t, lang, mode }: { t: Dict; lang: Lang; mode: "bmi" | "bsa" }) {
  const f = useFields(["weight", "height"] as const);
  const w = num(f.values.weight);
  const h = num(f.values.height);
  let outputs: Output[] | null = null;
  if (mode === "bmi") {
    const value = bmi(w, h);
    if (value !== null) {
      outputs = [
        { value: fmt(value, lang), unit: t.calc.unitBmi, note: t.calc.bmiClass[bmiClass(value)] },
      ];
    }
  } else {
    const value = bsa(w, h);
    if (value !== null) outputs = [{ value: fmt(value, lang, 2), unit: t.calc.unitBsa }];
  }
  return (
    <>
      <Field label={t.calc.weight} value={f.values.weight} onChange={f.set("weight")} />
      <Field label={t.calc.height} value={f.values.height} onChange={f.set("height")} />
      <ResultCard t={t} outputs={outputs} />
    </>
  );
}

function Egfr({ t, lang }: { t: Dict; lang: Lang }) {
  const f = useFields(["creatinine", "age"] as const);
  const [sex, setSex] = useState<Sex>("female");
  const value = egfr(num(f.values.creatinine), num(f.values.age), sex);
  return (
    <>
      <Segmented
        label={t.calc.sex}
        value={sex}
        onChange={setSex}
        options={[
          { value: "female", label: t.calc.female },
          { value: "male", label: t.calc.male },
        ]}
      />
      <Field label={t.calc.age} value={f.values.age} onChange={f.set("age")} />
      <Field label={t.calc.creatinine} value={f.values.creatinine} onChange={f.set("creatinine")} />
      <ResultCard
        t={t}
        outputs={
          value === null
            ? null
            : [
                {
                  value: fmt(value, lang, 0),
                  unit: t.calc.unitGfr,
                  note: t.calc.gfrStage(gfrStage(value)),
                },
              ]
        }
      />
    </>
  );
}

function MeanPressure({ t, lang }: { t: Dict; lang: Lang }) {
  const f = useFields(["systolic", "diastolic"] as const);
  const value = meanArterialPressure(num(f.values.systolic), num(f.values.diastolic));
  return (
    <>
      <Field label={t.calc.systolic} value={f.values.systolic} onChange={f.set("systolic")} />
      <Field label={t.calc.diastolic} value={f.values.diastolic} onChange={f.set("diastolic")} />
      <ResultCard
        t={t}
        outputs={value === null ? null : [{ value: fmt(value, lang, 0), unit: t.calc.mapUnit }]}
      />
    </>
  );
}

function Drip({ t, lang }: { t: Dict; lang: Lang }) {
  const f = useFields(["volume", "hours"] as const);
  const [factor, setFactor] = useState(20);
  const value = dripRate(num(f.values.volume), num(f.values.hours), factor);
  return (
    <>
      <Field label={t.calc.volume} value={f.values.volume} onChange={f.set("volume")} />
      <Field label={t.calc.hours} value={f.values.hours} onChange={f.set("hours")} />
      <Segmented
        label={t.calc.dropFactor}
        value={factor}
        onChange={setFactor}
        options={[10, 15, 20, 60].map((n) => ({ value: n, label: String(n) }))}
      />
      <p className="note note--center">{t.calc.dropFactor}</p>
      <ResultCard
        t={t}
        outputs={
          value === null
            ? null
            : [
                { value: fmt(value.dropsPerMin, lang, 0), unit: t.calc.dropsPerMin },
                { value: fmt(value.mlPerHour, lang), unit: t.calc.mlPerHour },
              ]
        }
      />
    </>
  );
}

export function Calc({ id }: { id: string }) {
  const { t, lang } = useT();
  if (!(CALCULATORS as readonly string[]).includes(id)) {
    return (
      <>
        <Header title={t.lab.calculators} parent="/lab/calc" />
        <ErrorState text={t.common.notFound} />
      </>
    );
  }
  const calc = id as CalcId;
  const text = calcText(t, calc);
  const forms: Record<CalcId, ReactNode> = {
    bmi: <Bmi t={t} lang={lang} mode="bmi" />,
    bsa: <Bmi t={t} lang={lang} mode="bsa" />,
    egfr: <Egfr t={t} lang={lang} />,
    map: <MeanPressure t={t} lang={lang} />,
    drip: <Drip t={t} lang={lang} />,
  };

  return (
    <>
      <Header title={text.title} parent="/lab/calc" />
      <p className="note">{text.formula}</p>
      <div className="stack" key={calc}>
        {forms[calc]}
      </div>
      <p className="note">{t.calc.disclaimer}</p>
    </>
  );
}
