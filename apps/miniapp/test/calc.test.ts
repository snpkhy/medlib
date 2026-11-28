import { describe, expect, it } from "vitest";
import {
  bmi,
  bmiClass,
  bsa,
  dripRate,
  egfr,
  gfrStage,
  meanArterialPressure,
} from "../src/lib/calc";

describe("bmi", () => {
  it("weight / height²", () => {
    expect(bmi(70, 175)).toBeCloseTo(22.86, 2);
    expect(bmi(100, 200)).toBeCloseTo(25, 5);
  });

  it("WHO classes at the boundaries", () => {
    expect(bmiClass(18.4)).toBe("under");
    expect(bmiClass(18.5)).toBe("normal");
    expect(bmiClass(24.9)).toBe("normal");
    expect(bmiClass(25)).toBe("over");
    expect(bmiClass(30)).toBe("obese1");
    expect(bmiClass(35)).toBe("obese2");
    expect(bmiClass(40)).toBe("obese3");
  });

  it("rejects missing or impossible input", () => {
    expect(bmi(Number.NaN, 175)).toBeNull();
    expect(bmi(70, 0)).toBeNull();
    expect(bmi(-70, 175)).toBeNull();
  });
});

describe("bsa (Mosteller)", () => {
  it("√(kg × cm / 3600)", () => {
    expect(bsa(70, 175)).toBeCloseTo(1.845, 3);
    expect(bsa(60, 60)).toBeCloseTo(1, 5);
  });
});

describe("egfr (CKD-EPI 2021)", () => {
  // Reference values computed from the published equation:
  // 142 × min(Scr/κ,1)^α × max(Scr/κ,1)^-1.200 × 0.9938^age × 1.012 [female]
  it("male, creatinine exactly at κ (0.9 mg/dL)", () => {
    expect(egfr(0.9 * 88.4, 50, "male")).toBeCloseTo(142 * 0.9938 ** 50, 6);
  });

  it("female, creatinine exactly at κ (0.7 mg/dL)", () => {
    expect(egfr(0.7 * 88.4, 50, "female")).toBeCloseTo(142 * 0.9938 ** 50 * 1.012, 6);
  });

  it("uses the -1.2 exponent above κ and α below it", () => {
    expect(egfr(1.8 * 88.4, 40, "male")).toBeCloseTo(142 * 2 ** -1.2 * 0.9938 ** 40, 6);
    expect(egfr(0.35 * 88.4, 40, "female")).toBeCloseTo(
      142 * 0.5 ** -0.241 * 0.9938 ** 40 * 1.012,
      6,
    );
  });

  it("falls with age and with creatinine", () => {
    expect(egfr(80, 70, "male")).toBeLessThan(egfr(80, 30, "male") as number);
    expect(egfr(160, 50, "male")).toBeLessThan(egfr(80, 50, "male") as number);
  });

  it("is for adults only", () => {
    expect(egfr(80, 17, "male")).toBeNull();
  });

  it("KDIGO categories", () => {
    expect(gfrStage(95)).toBe("G1");
    expect(gfrStage(90)).toBe("G1");
    expect(gfrStage(60)).toBe("G2");
    expect(gfrStage(59)).toBe("G3a");
    expect(gfrStage(44)).toBe("G3b");
    expect(gfrStage(29)).toBe("G4");
    expect(gfrStage(14)).toBe("G5");
  });
});

describe("meanArterialPressure", () => {
  it("(SBP + 2 × DBP) / 3", () => {
    expect(meanArterialPressure(120, 80)).toBeCloseTo(93.33, 2);
  });

  it("rejects diastolic above systolic", () => {
    expect(meanArterialPressure(80, 120)).toBeNull();
  });
});

describe("dripRate", () => {
  it("1000 mL over 8 h with a 20 drops/mL set", () => {
    const r = dripRate(1000, 8, 20);
    expect(r?.mlPerHour).toBeCloseTo(125, 5);
    expect(r?.dropsPerMin).toBeCloseTo(41.67, 2);
  });

  it("with a 60 drops/mL set, drops per minute equal mL per hour", () => {
    const r = dripRate(500, 4, 60);
    expect(r?.dropsPerMin).toBeCloseTo(r?.mlPerHour ?? 0, 6);
  });
});
