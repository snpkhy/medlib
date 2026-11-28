/**
 * Medical calculators as pure functions. Inputs are validated by the UI; a function returns
 * null when a value is missing or out of the physically meaningful range.
 */

const ok = (...values: number[]) => values.every((v) => Number.isFinite(v) && v > 0);

/** Body mass index, kg/m². */
export function bmi(weightKg: number, heightCm: number): number | null {
  if (!ok(weightKg, heightCm)) return null;
  const m = heightCm / 100;
  return weightKg / (m * m);
}

export type BmiClass = "under" | "normal" | "over" | "obese1" | "obese2" | "obese3";

/** WHO classification for adults. */
export function bmiClass(value: number): BmiClass {
  if (value < 18.5) return "under";
  if (value < 25) return "normal";
  if (value < 30) return "over";
  if (value < 35) return "obese1";
  if (value < 40) return "obese2";
  return "obese3";
}

/** Body surface area, m² (Mosteller). */
export function bsa(weightKg: number, heightCm: number): number | null {
  if (!ok(weightKg, heightCm)) return null;
  return Math.sqrt((weightKg * heightCm) / 3600);
}

export type Sex = "female" | "male";

/** µmol/L → mg/dL for creatinine. */
export const CREATININE_UMOL_PER_MGDL = 88.4;

/**
 * eGFR, mL/min/1.73 m², CKD-EPI 2021 creatinine equation (no race coefficient).
 * Valid for adults (18+).
 */
export function egfr(creatinineUmolL: number, age: number, sex: Sex): number | null {
  if (!ok(creatinineUmolL, age) || age < 18) return null;
  const scr = creatinineUmolL / CREATININE_UMOL_PER_MGDL;
  const kappa = sex === "female" ? 0.7 : 0.9;
  const alpha = sex === "female" ? -0.241 : -0.302;
  const ratio = scr / kappa;
  return (
    142 *
    Math.min(ratio, 1) ** alpha *
    Math.max(ratio, 1) ** -1.2 *
    0.9938 ** age *
    (sex === "female" ? 1.012 : 1)
  );
}

export type GfrStage = "G1" | "G2" | "G3a" | "G3b" | "G4" | "G5";

/** KDIGO GFR categories. */
export function gfrStage(value: number): GfrStage {
  if (value >= 90) return "G1";
  if (value >= 60) return "G2";
  if (value >= 45) return "G3a";
  if (value >= 30) return "G3b";
  if (value >= 15) return "G4";
  return "G5";
}

/** Mean arterial pressure, mmHg. */
export function meanArterialPressure(systolic: number, diastolic: number): number | null {
  if (!ok(systolic, diastolic) || diastolic > systolic) return null;
  return (systolic + 2 * diastolic) / 3;
}

/** Gravity infusion: flow in mL/h and drops per minute for a given drop factor (gtt/mL). */
export function dripRate(
  volumeMl: number,
  hours: number,
  dropFactor: number,
): { mlPerHour: number; dropsPerMin: number } | null {
  if (!ok(volumeMl, hours, dropFactor)) return null;
  return {
    mlPerHour: volumeMl / hours,
    dropsPerMin: (volumeMl * dropFactor) / (hours * 60),
  };
}
