/**
 * A simplified ECG model for practice: waves are sums of smooth bumps, timed by a rhythm.
 * It draws textbook-like patterns; it is not a recording and not a medical device.
 *
 * Only leads I, II and V1–V6 are modelled. III, aVR, aVL and aVF are derived from I and II
 * (Einthoven and Goldberger), so the limb leads always agree with each other.
 */

export const LEADS = [
  "I",
  "II",
  "III",
  "aVR",
  "aVL",
  "aVF",
  "V1",
  "V2",
  "V3",
  "V4",
  "V5",
  "V6",
] as const;
export type Lead = (typeof LEADS)[number];

const BASE = ["I", "II", "V1", "V2", "V3", "V4", "V5", "V6"] as const;
type Base = (typeof BASE)[number];
type PerBase = Record<Base, number>;

export const RHYTHMS = [
  "sinus",
  "sinusBrady",
  "sinusTachy",
  "af",
  "flutter",
  "avb1",
  "mobitz1",
  "mobitz2",
  "avb3",
  "rbbb",
  "lbbb",
  "pvc",
  "stemiAnterior",
  "stemiInferior",
  "vt",
  "vf",
  "asystole",
] as const;
export type RhythmId = (typeof RHYTHMS)[number];

export function isRhythm(value: string): value is RhythmId {
  return (RHYTHMS as readonly string[]).includes(value);
}

/** The rate a rhythm lets you set; "atria" for blocks where the P rate drives the strip. */
export interface RateSpec {
  def: number;
  min: number;
  max: number;
  of: "ventricles" | "atria";
}

const sinusRate: RateSpec = { def: 72, min: 60, max: 100, of: "ventricles" };

export const RATE: Record<RhythmId, RateSpec | null> = {
  sinus: sinusRate,
  sinusBrady: { def: 46, min: 30, max: 59, of: "ventricles" },
  sinusTachy: { def: 125, min: 101, max: 180, of: "ventricles" },
  af: { def: 105, min: 50, max: 170, of: "ventricles" },
  flutter: { def: 75, min: 75, max: 150, of: "ventricles" },
  avb1: { def: 68, min: 50, max: 100, of: "ventricles" },
  mobitz1: { def: 80, min: 60, max: 110, of: "atria" },
  mobitz2: { def: 84, min: 60, max: 110, of: "atria" },
  avb3: { def: 38, min: 28, max: 50, of: "ventricles" },
  rbbb: sinusRate,
  lbbb: sinusRate,
  pvc: { def: 75, min: 55, max: 100, of: "ventricles" },
  stemiAnterior: { def: 88, min: 50, max: 120, of: "ventricles" },
  stemiInferior: { def: 70, min: 45, max: 110, of: "ventricles" },
  vt: { def: 170, min: 120, max: 230, of: "ventricles" },
  vf: null,
  asystole: null,
};

/** How P waves relate to the QRS complexes. */
export type PKind = "normal" | "absent" | "fibrillation" | "flutter" | "dropped" | "dissociated";

const P_KIND: Record<RhythmId, PKind> = {
  sinus: "normal",
  sinusBrady: "normal",
  sinusTachy: "normal",
  af: "fibrillation",
  flutter: "flutter",
  avb1: "normal",
  mobitz1: "dropped",
  mobitz2: "dropped",
  avb3: "dissociated",
  rbbb: "normal",
  lbbb: "normal",
  pvc: "normal",
  stemiAnterior: "normal",
  stemiInferior: "normal",
  vt: "absent",
  vf: "absent",
  asystole: "absent",
};

// ---------- random numbers ----------

/** A small seeded generator, so "new record" changes the strip and tests stay stable. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- complexes ----------

/** One smooth bump: time from QRS onset (s), width (s), height (mV). */
type Bump = readonly [number, number, number];

interface Morph {
  /** QRS width, s. */
  dur: number;
  qrs: Record<Base, Bump[]>;
  /** T wave height, mV. */
  t: PerBase;
  /** ST shift from the J point to the T wave, mV. */
  st: PerBase;
}

const ZERO: PerBase = { I: 0, II: 0, V1: 0, V2: 0, V3: 0, V4: 0, V5: 0, V6: 0 };

/** Normal complexes, per lead: q, R, s and T heights in mV. */
const NORMAL: Record<Base, [number, number, number, number]> = {
  I: [-0.04, 0.7, -0.1, 0.22],
  II: [-0.05, 1.1, -0.2, 0.32],
  V1: [0, 0.22, -0.9, 0.08],
  V2: [0, 0.45, -1.3, 0.35],
  V3: [0, 0.85, -0.85, 0.4],
  V4: [-0.02, 1.3, -0.45, 0.38],
  V5: [-0.05, 1.25, -0.22, 0.33],
  V6: [-0.06, 1.0, -0.12, 0.28],
};

const P_AMP: PerBase = {
  I: 0.08,
  II: 0.14,
  V1: 0.07,
  V2: 0.08,
  V3: 0.08,
  V4: 0.08,
  V5: 0.07,
  V6: 0.06,
};

function perBase(f: (lead: Base) => number): PerBase {
  return Object.fromEntries(BASE.map((b) => [b, f(b)])) as PerBase;
}

function perBaseBumps(f: (lead: Base) => Bump[]): Record<Base, Bump[]> {
  return Object.fromEntries(BASE.map((b) => [b, f(b)])) as Record<Base, Bump[]>;
}

function normalMorph(): Morph {
  return {
    dur: 0.09,
    qrs: perBaseBumps((b) => {
      const [q, r, s] = NORMAL[b];
      return [
        [0.012, 0.007, q],
        [0.04, 0.011, r],
        [0.066, 0.011, s],
      ];
    }),
    t: perBase((b) => NORMAL[b][3]),
    st: { ...ZERO },
  };
}

function rbbbMorph(): Morph {
  const m = normalMorph();
  m.dur = 0.13;
  const rsr = (r: number, s: number, r2: number): Bump[] => [
    [0.025, 0.01, r],
    [0.052, 0.011, s],
    [0.095, 0.016, r2],
  ];
  const wideS = (q: number, r: number, s: number): Bump[] => [
    [0.012, 0.007, q],
    [0.038, 0.011, r],
    [0.09, 0.02, s],
  ];
  m.qrs = {
    I: wideS(-0.04, 0.7, -0.3),
    II: wideS(-0.05, 1.0, -0.25),
    V1: rsr(0.28, -0.4, 0.85),
    V2: rsr(0.35, -0.6, 0.7),
    V3: wideS(0, 0.8, -0.45),
    V4: wideS(-0.02, 1.2, -0.4),
    V5: wideS(-0.05, 1.15, -0.35),
    V6: wideS(-0.06, 0.95, -0.35),
  };
  m.t = { ...m.t, V1: -0.18, V2: -0.12, V3: 0.1 };
  return m;
}

function lbbbMorph(): Morph {
  const notched = (r1: number, r2: number): Bump[] => [
    [0.045, 0.02, r1],
    [0.095, 0.022, r2],
  ];
  const qs = (r: number, s: number): Bump[] => [
    [0.018, 0.008, r],
    [0.075, 0.028, s],
  ];
  return {
    dur: 0.15,
    qrs: {
      I: notched(0.65, 0.75),
      II: [[0.07, 0.03, 0.6]],
      V1: qs(0.08, -1.0),
      V2: qs(0.1, -1.6),
      V3: qs(0.15, -1.3),
      V4: [
        [0.045, 0.018, 0.45],
        [0.085, 0.025, -0.8],
      ],
      V5: notched(0.9, 1.0),
      V6: notched(0.8, 0.9),
    },
    t: { I: -0.25, II: -0.05, V1: 0.3, V2: 0.4, V3: 0.35, V4: 0.15, V5: -0.3, V6: -0.28 },
    // Discordant ST: elevated where the QRS points down, depressed where it points up.
    st: { I: -0.06, II: 0, V1: 0.12, V2: 0.18, V3: 0.14, V4: 0.05, V5: -0.08, V6: -0.07 },
  };
}

/** A wide ventricular complex, used for VT, PVCs and escape beats. */
function ventricularMorph(scale = 1): Morph {
  const one = (amp: number): Bump[] => [[0.075, 0.034, amp * scale]];
  return {
    dur: 0.16,
    qrs: {
      I: one(-0.9),
      II: one(1.4),
      V1: one(1.2),
      V2: one(1.4),
      V3: one(1.1),
      V4: [
        [0.05, 0.025, 0.6 * scale],
        [0.11, 0.025, -0.6 * scale],
      ],
      V5: one(-1.0),
      V6: one(-1.1),
    },
    t: perBase((b) => {
      const main = { I: -1, II: 1, V1: 1, V2: 1, V3: 1, V4: 0, V5: -1, V6: -1 }[b];
      return -0.4 * main * scale;
    }),
    st: { ...ZERO },
  };
}

function stemiAnteriorMorph(): Morph {
  const m = normalMorph();
  m.st = { ...ZERO, I: 0.05, II: -0.03, V1: 0.15, V2: 0.32, V3: 0.3, V4: 0.2, V5: 0.06 };
  m.t = { ...m.t, V2: 0.6, V3: 0.65, V4: 0.55 };
  return m;
}

function stemiInferiorMorph(): Morph {
  const m = normalMorph();
  // III = II − I: 0.25 mV in III, and aVL = I − II/2 comes out depressed (reciprocal).
  m.st = { ...ZERO, I: -0.05, II: 0.2, V5: 0.04, V6: 0.06, V1: -0.04, V2: -0.06 };
  m.t = { ...m.t, II: 0.45 };
  return m;
}

function morphOf(id: RhythmId): Morph {
  switch (id) {
    case "rbbb":
      return rbbbMorph();
    case "lbbb":
      return lbbbMorph();
    case "vt":
      return ventricularMorph();
    case "stemiAnterior":
      return stemiAnteriorMorph();
    case "stemiInferior":
      return stemiInferiorMorph();
    default:
      return normalMorph();
  }
}

// ---------- records ----------

export interface Beat {
  /** QRS onset, s. */
  t: number;
  /** Time since the previous QRS, s; sets the QT. */
  rr: number;
  morph: Morph;
}

/** What fills the baseline between complexes. */
type Baseline = "flat" | "fibrillation" | "flutter" | "vf" | "asystole";

export interface EcgRecord {
  rhythm: RhythmId;
  /** The rate that was asked for, or null for rhythms without one. */
  rate: number | null;
  seconds: number;
  seed: number;
  beats: Beat[];
  /** P wave onsets, s. */
  ps: number[];
  /** PR interval of each conducted beat, s (same order as the conducted beats). */
  prs: number[];
  baseline: Baseline;
  /** Start of the first flutter wave, s. */
  flutterStart: number;
  /** Random phases for the baseline, per base lead. */
  phases: number[];
}

/** QT for a given RR, s (Bazett with a QTc of about 400 ms), wider for wide complexes. */
export function qtFor(rr: number, dur: number): number {
  const qt = 0.4 * Math.sqrt(Math.min(Math.max(rr, 0.3), 1.6));
  return Math.min(Math.max(qt, 0.26), 0.48) + (dur - 0.09);
}

export function clampRate(id: RhythmId, rate: number | null): number | null {
  const spec = RATE[id];
  if (!spec) return null;
  const value = rate ?? spec.def;
  return Math.round(Math.min(Math.max(value, spec.min), spec.max));
}

/** Atrial flutter conducts every 2nd, 3rd or 4th wave; the rate picks the nearest. */
export function flutterRatio(rate: number): number {
  return Math.min(4, Math.max(2, Math.round(300 / rate)));
}

const LEAD_IN = 1.2;

export function makeRecord(
  rhythm: RhythmId,
  rateIn: number | null,
  seconds: number,
  seed: number,
): EcgRecord {
  const random = rng(seed);
  const rate = clampRate(rhythm, rateIn);
  const morph = morphOf(rhythm);
  const beats: Beat[] = [];
  const ps: number[] = [];
  const prs: number[] = [];
  const end = seconds + LEAD_IN;
  let baseline: Baseline = "flat";
  let flutterStart = 0;
  const phases = BASE.map(() => random() * Math.PI * 2);

  const push = (t: number, m: Morph, pr: number | null) => {
    const last = beats.at(-1);
    beats.push({ t, rr: last ? t - last.t : 60 / (rate ?? 60), morph: m });
    if (pr !== null) {
      ps.push(t - pr);
      prs.push(pr);
    }
  };

  // Start before 0 so the strip has no empty beginning.
  let t = -LEAD_IN + random() * 0.4;
  switch (rhythm) {
    case "af": {
      baseline = "fibrillation";
      const mean = 60 / (rate ?? 100);
      while (t < end) {
        push(t, morph, null);
        t += mean * (0.6 + 0.8 * random());
      }
      break;
    }
    case "flutter": {
      baseline = "flutter";
      const ratio = flutterRatio(rate ?? 75);
      flutterStart = -LEAD_IN;
      // Each conducted flutter wave starts a QRS 0.26 s later.
      for (let k = 0; flutterStart + k * 0.2 < end; k += ratio) {
        push(flutterStart + k * 0.2 + 0.26, morph, null);
      }
      break;
    }
    case "mobitz1":
    case "mobitz2": {
      const pp = 60 / (rate ?? 80);
      const cycle = rhythm === "mobitz1" ? [0.16, 0.25, 0.31, null] : [0.18, 0.18, null];
      for (let i = 0; t < end; i++, t += pp) {
        const pr = cycle[i % cycle.length];
        if (pr == null) ps.push(t);
        else push(t + pr, morph, pr);
      }
      break;
    }
    case "avb3": {
      const pp = 60 / 80;
      for (let p = t; p < end; p += pp) ps.push(p);
      const escapeBeat = ventricularMorph(0.75);
      escapeBeat.dur = 0.13;
      const rr = 60 / (rate ?? 38);
      for (let q = t + 0.37; q < end; q += rr) push(q, escapeBeat, null);
      break;
    }
    case "pvc": {
      const rr = 60 / (rate ?? 75);
      const pvc = ventricularMorph(0.9);
      for (let i = 0; t < end; i++) {
        if (i % 4 === 3) {
          push(t - rr + 0.62 * rr, pvc, null);
          t += rr; // the compensatory pause: the next sinus beat comes on time after two cycles
        } else {
          push(t, morph, 0.16);
          t += rr;
        }
      }
      break;
    }
    case "vt": {
      const rr = 60 / (rate ?? 170);
      for (; t < end; t += rr) push(t, morph, null);
      break;
    }
    case "vf":
      baseline = "vf";
      break;
    case "asystole":
      baseline = "asystole";
      break;
    default: {
      const rr = 60 / (rate ?? 72);
      const pr = rhythm === "avb1" ? 0.28 : 0.16;
      for (; t < end; t += rr * (0.98 + 0.04 * random())) push(t, morph, pr);
    }
  }
  return { rhythm, rate, seconds, seed, beats, ps, prs, baseline, flutterStart, phases };
}

// ---------- sampling ----------

function bump(x: number, center: number, width: number): number {
  const d = (x - center) / width;
  return Math.exp(-0.5 * d * d);
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

function pWave(lead: Base, dt: number): number {
  if (lead === "V1") return 0.05 * bump(dt, 0.035, 0.016) - 0.04 * bump(dt, 0.075, 0.018);
  return P_AMP[lead] * bump(dt, 0.05, 0.022);
}

const FLUTTER_GAIN: PerBase = {
  I: 0.03,
  II: 0.2,
  V1: 0.12,
  V2: 0.06,
  V3: 0.04,
  V4: 0.04,
  V5: 0.03,
  V6: 0.03,
};
const FIB_GAIN: PerBase = { I: 0.5, II: 0.8, V1: 1.5, V2: 0.9, V3: 0.6, V4: 0.5, V5: 0.5, V6: 0.5 };
const VF_GAIN: PerBase = { I: 0.6, II: 1, V1: 0.9, V2: 1.1, V3: 1, V4: 0.9, V5: 0.8, V6: 0.7 };

function baselineAt(rec: EcgRecord, lead: Base, index: number, t: number): number {
  const ph = rec.phases[index] ?? 0;
  switch (rec.baseline) {
    case "fibrillation":
      return (
        FIB_GAIN[lead] *
        (0.03 * Math.sin(2 * Math.PI * 6.3 * t + ph) +
          0.02 * Math.sin(2 * Math.PI * 7.7 * t + 2 * ph) +
          0.015 * Math.sin(2 * Math.PI * 5.1 * t + 3 * ph))
      );
    case "flutter": {
      // A sawtooth at 300/min: a slow fall and a quick return.
      const phase = ((((t - rec.flutterStart) / 0.2) % 1) + 1) % 1;
      const saw = phase < 0.75 ? -phase / 0.75 : -(1 - phase) / 0.25;
      const sign = lead === "V1" ? -1 : 1;
      return sign * FLUTTER_GAIN[lead] * (saw + 0.5);
    }
    case "vf": {
      const envelope = 0.35 + 0.2 * Math.sin(2 * Math.PI * 0.27 * t + ph);
      return (
        VF_GAIN[lead] *
        envelope *
        (Math.sin(2 * Math.PI * 4.6 * t + ph) +
          0.6 * Math.sin(2 * Math.PI * 6.1 * t + 1.7 * ph) +
          0.4 * Math.sin(2 * Math.PI * 3.3 * t + 2.3 * ph))
      );
    }
    case "asystole":
      return 0.02 * Math.sin(2 * Math.PI * 0.23 * t + ph);
    default:
      return 0;
  }
}

/** The voltage of one modelled lead at time t, mV. */
function baseValue(rec: EcgRecord, lead: Base, index: number, t: number): number {
  let v = baselineAt(rec, lead, index, t);
  for (const p of rec.ps) {
    const dt = t - p;
    if (dt > -0.05 && dt < 0.2) v += pWave(lead, dt);
  }
  for (const beat of rec.beats) {
    const dt = t - beat.t;
    if (dt < -0.05 || dt > 0.75) continue;
    const m = beat.morph;
    for (const [c, w, a] of m.qrs[lead]) v += a * bump(dt, c, w);
    const qt = qtFor(beat.rr, m.dur);
    const tCenter = qt - 0.07;
    const tWidth = dt < tCenter ? 0.05 : 0.035;
    v += m.t[lead] * bump(dt, tCenter, tWidth);
    const st = m.st[lead];
    if (st !== 0) v += st * sigmoid((dt - m.dur) / 0.008) * sigmoid((tCenter + 0.03 - dt) / 0.02);
  }
  return v;
}

/** Limb leads from I and II. */
function derive(lead: Lead, i: number, ii: number): number | null {
  switch (lead) {
    case "III":
      return ii - i;
    case "aVR":
      return -(i + ii) / 2;
    case "aVL":
      return i - ii / 2;
    case "aVF":
      return ii - i / 2;
    default:
      return null;
  }
}

export type Samples = Record<Lead, Float32Array>;

/** Every lead from 0 to `rec.seconds`, `hz` samples a second. */
export function sampleRecord(rec: EcgRecord, hz = 500): Samples {
  const n = Math.round(rec.seconds * hz);
  const base = BASE.map(() => new Float32Array(n));
  const noise = rng(rec.seed ^ 0x9e3779b9);
  for (let k = 0; k < n; k++) {
    const t = k / hz;
    for (let b = 0; b < BASE.length; b++) {
      const arr = base[b];
      const lead = BASE[b];
      if (arr && lead) arr[k] = baseValue(rec, lead, b, t) + (noise() - 0.5) * 0.012;
    }
  }
  const [bI, bII] = base;
  const out = {} as Samples;
  for (const lead of LEADS) {
    const index = (BASE as readonly string[]).indexOf(lead);
    const found = index >= 0 ? base[index] : undefined;
    if (found) {
      out[lead] = found;
      continue;
    }
    const arr = new Float32Array(n);
    for (let k = 0; k < n; k++) arr[k] = derive(lead, bI?.[k] ?? 0, bII?.[k] ?? 0) ?? 0;
    out[lead] = arr;
  }
  return out;
}

// ---------- what the record shows ----------

export interface Findings {
  /** Ventricular rate, /min; null when there are no complexes. */
  rate: number | null;
  /** Atrial rate, /min, when P or flutter waves are countable. */
  atrialRate: number | null;
  regular: boolean | null;
  p: PKind;
  /** PR in ms when it is the same for every beat; "variable" when it changes. */
  pr: number | "variable" | null;
  /** QRS width of most complexes, ms. */
  qrs: number | null;
  /** QTc (Bazett), ms. */
  qtc: number | null;
  /** Leads with ST elevation of at least 0.1 mV, and with depression of 0.05 mV or more. */
  stUp: Lead[];
  stDown: Lead[];
}

function stOf(morph: Morph): Record<Lead, number> {
  const s = morph.st;
  const out = {} as Record<Lead, number>;
  for (const lead of LEADS) {
    const d = derive(lead, s.I, s.II);
    out[lead] = d ?? s[lead as Base];
  }
  return out;
}

/** Measurements of the simulated strip, worked out from the model, not written by hand. */
export function describe(rec: EcgRecord): Findings {
  const inside = rec.beats.filter((b) => b.t >= 0 && b.t <= rec.seconds);
  const rrs = inside.slice(1).map((b, i) => b.t - (inside[i]?.t ?? b.t));
  const mean = rrs.length ? rrs.reduce((a, b) => a + b, 0) / rrs.length : null;
  const sd = mean
    ? Math.sqrt(rrs.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, rrs.length))
    : null;
  const regular = mean && sd !== null ? sd / mean < 0.08 : null;

  const p = P_KIND[rec.rhythm];
  let atrialRate: number | null = null;
  if (p === "flutter") atrialRate = 300;
  else if (rec.ps.length > 2) {
    const sorted = [...rec.ps].sort((a, b) => a - b);
    const gaps = sorted.slice(1).map((x, i) => x - (sorted[i] ?? x));
    atrialRate = Math.round(60 / (gaps.reduce((a, b) => a + b, 0) / gaps.length));
  }

  let pr: Findings["pr"] = null;
  if (rec.prs.length > 0 && p !== "dissociated") {
    const first = rec.prs[0] ?? 0;
    pr = rec.prs.every((x) => Math.abs(x - first) < 0.005) ? Math.round(first * 1000) : "variable";
  }

  // The most common complex sets QRS, QTc and ST.
  const counts = new Map<Morph, number>();
  for (const b of inside) counts.set(b.morph, (counts.get(b.morph) ?? 0) + 1);
  const main = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const qrs = main ? Math.round(main.dur * 1000) : null;
  const typicalRr = mean ?? 1;
  const qtc = main ? Math.round((qtFor(typicalRr, main.dur) / Math.sqrt(typicalRr)) * 1000) : null;

  const st = main ? stOf(main) : null;
  const stUp = st ? LEADS.filter((l) => st[l] >= 0.1) : [];
  const stDown = st ? LEADS.filter((l) => st[l] <= -0.05) : [];

  return {
    rate: mean ? Math.round(60 / mean) : null,
    atrialRate,
    regular,
    p,
    pr,
    qrs,
    qtc,
    stUp,
    stDown,
  };
}

// ---------- paper ----------

export const SPEEDS = [25, 50] as const;
export type Speed = (typeof SPEEDS)[number];
export const GAINS = [5, 10, 20] as const;
export type Gain = (typeof GAINS)[number];

/** The standard sheet: 3 rows of 4 leads, then a long rhythm strip of lead II. */
export const SHEET_ROWS: Lead[][] = [
  ["I", "aVR", "V1", "V4"],
  ["II", "aVL", "V2", "V5"],
  ["III", "aVF", "V3", "V6"],
];

/** Paper width in mm for a whole strip; the record lasts that long at the chosen speed. */
export const PAPER_MM = 250;
/** Room for the 1 mV calibration pulse at the start of each row, mm. */
export const CAL_MM = 8;

export function secondsOnPaper(speed: Speed): number {
  return PAPER_MM / speed;
}

/** Height of one row in mm: enough for ±1.5 mV at the chosen gain, never under 20 mm. */
export function rowHeightMm(gain: Gain): number {
  return Math.max(20, Math.round(gain * 3));
}

/** Four answer options for the trainer: the right one and three others, shuffled. */
export function trainerOptions(answer: RhythmId, seed: number): RhythmId[] {
  const random = rng(seed);
  const others = RHYTHMS.filter((r) => r !== answer)
    .map((r) => ({ r, k: random() }))
    .sort((a, b) => a.k - b.k)
    .slice(0, 3)
    .map((x) => x.r);
  return [answer, ...others]
    .map((r) => ({ r, k: random() }))
    .sort((a, b) => a.k - b.k)
    .map((x) => x.r);
}

/** A random rhythm and rate for the trainer. */
export function trainerCase(seed: number): { rhythm: RhythmId; rate: number | null } {
  const random = rng(seed);
  const rhythm = RHYTHMS[Math.floor(random() * RHYTHMS.length)] ?? "sinus";
  const spec = RATE[rhythm];
  const rate = spec ? Math.round(spec.min + random() * (spec.max - spec.min)) : null;
  return { rhythm, rate };
}
