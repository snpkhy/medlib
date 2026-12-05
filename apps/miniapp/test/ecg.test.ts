import { expect, describe as group, it } from "vitest";
import {
  clampRate,
  describe,
  flutterRatio,
  LEADS,
  makeRecord,
  RATE,
  RHYTHMS,
  rng,
  sampleRecord,
  secondsOnPaper,
  trainerCase,
  trainerOptions,
} from "../src/lib/ecg";

const record = (id: (typeof RHYTHMS)[number], rate: number | null = null, seed = 7) =>
  makeRecord(id, rate, 10, seed);

group("ecg model", () => {
  it("is the same for the same seed and changes with a new one", () => {
    const a = sampleRecord(record("af", 100, 1), 100).II;
    const b = sampleRecord(record("af", 100, 1), 100).II;
    const c = sampleRecord(record("af", 100, 2), 100).II;
    expect(Array.from(a)).toEqual(Array.from(b));
    expect(Array.from(a)).not.toEqual(Array.from(c));
  });

  it("derives the limb leads from I and II", () => {
    const s = sampleRecord(record("sinus"), 100);
    for (const k of [10, 250, 777]) {
      const i = s.I[k] ?? 0;
      const ii = s.II[k] ?? 0;
      expect(s.III[k]).toBeCloseTo(ii - i, 5);
      expect(s.aVR[k]).toBeCloseTo(-(i + ii) / 2, 5);
      expect(s.aVL[k]).toBeCloseTo(i - ii / 2, 5);
      expect(s.aVF[k]).toBeCloseTo(ii - i / 2, 5);
    }
  });

  it("samples every lead for the whole strip", () => {
    const s = sampleRecord(record("sinus"), 250);
    for (const lead of LEADS) expect(s[lead]).toHaveLength(2500);
  });

  it("keeps the rate inside the rhythm's range", () => {
    expect(clampRate("sinus", 300)).toBe(100);
    expect(clampRate("sinusBrady", 10)).toBe(30);
    expect(clampRate("vf", 120)).toBeNull();
    for (const id of RHYTHMS) {
      const spec = RATE[id];
      if (spec) expect(clampRate(id, null)).toBe(spec.def);
    }
  });
});

group("findings", () => {
  it("measures a normal sinus rhythm", () => {
    const f = describe(record("sinus", 72));
    expect(f.rate).toBeGreaterThanOrEqual(69);
    expect(f.rate).toBeLessThanOrEqual(75);
    expect(f).toMatchObject({ regular: true, p: "normal", pr: 160, qrs: 90, stUp: [] });
    expect(f.qtc).toBeGreaterThan(380);
    expect(f.qtc).toBeLessThan(420);
  });

  it("finds a long PR, wide QRS and ST changes where the model puts them", () => {
    expect(describe(record("avb1")).pr).toBe(280);
    expect(describe(record("rbbb")).qrs).toBe(130);
    expect(describe(record("lbbb")).qrs).toBe(150);
    const inferior = describe(record("stemiInferior"));
    expect(inferior.stUp).toEqual(expect.arrayContaining(["II", "III", "aVF"]));
    expect(inferior.stDown).toContain("aVL");
    const anterior = describe(record("stemiAnterior"));
    expect(anterior.stUp).toEqual(expect.arrayContaining(["V1", "V2", "V3", "V4"]));
  });

  it("makes atrial fibrillation irregular and without P waves", () => {
    const f = describe(record("af", 110));
    expect(f).toMatchObject({ regular: false, p: "fibrillation", pr: null });
  });

  it("conducts flutter 2:1, 3:1 or 4:1", () => {
    expect(flutterRatio(150)).toBe(2);
    expect(flutterRatio(100)).toBe(3);
    expect(flutterRatio(75)).toBe(4);
    const f = describe(record("flutter", 150));
    expect(f.atrialRate).toBe(300);
    expect(f.rate).toBe(150);
  });

  it("drops beats in second-degree block and dissociates them in third-degree", () => {
    const m1 = describe(record("mobitz1", 80));
    expect(m1.pr).toBe("variable");
    expect(m1.rate).toBeLessThan(80);
    const m2 = describe(record("mobitz2", 84));
    expect(m2.pr).toBe(180);
    expect(m2.atrialRate).toBe(84);
    const third = describe(record("avb3", 38));
    expect(third.pr).toBeNull();
    expect(third.atrialRate).toBe(80);
    expect(third.rate).toBe(38);
  });

  it("has no complexes in VF and asystole", () => {
    for (const id of ["vf", "asystole"] as const) {
      const f = describe(record(id));
      expect(f).toMatchObject({ rate: null, qrs: null, p: "absent" });
    }
  });

  it("gives VT a fast wide rhythm and PVCs an irregular one", () => {
    expect(describe(record("vt", 180))).toMatchObject({ rate: 180, qrs: 160, regular: true });
    expect(describe(record("pvc", 75)).regular).toBe(false);
  });
});

group("paper and trainer", () => {
  it("fits 10 s at 25 mm/s and 5 s at 50 mm/s", () => {
    expect(secondsOnPaper(25)).toBe(10);
    expect(secondsOnPaper(50)).toBe(5);
  });

  it("offers four different options with the answer among them", () => {
    for (const seed of [1, 2, 3]) {
      const options = trainerOptions("af", seed);
      expect(options).toHaveLength(4);
      expect(new Set(options).size).toBe(4);
      expect(options).toContain("af");
    }
  });

  it("picks a case with a rate the rhythm allows", () => {
    const random = rng(5);
    for (let i = 0; i < 20; i++) {
      const c = trainerCase(Math.floor(random() * 1e9));
      const spec = RATE[c.rhythm];
      if (spec) {
        expect(c.rate).toBeGreaterThanOrEqual(spec.min);
        expect(c.rate).toBeLessThanOrEqual(spec.max);
      } else expect(c.rate).toBeNull();
    }
  });
});
