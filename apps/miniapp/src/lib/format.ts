import type { Lang } from "./types";

/** Ukrainian plural form: plural(5, ["питання", "питання", "питань"]) → "питань". */
export function plural(n: number, forms: readonly [string, string, string]): string {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return forms[2];
  if (last === 1) return forms[0];
  if (last >= 2 && last <= 4) return forms[1];
  return forms[2];
}

export function percent(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

const UNITS: Record<Lang, { s: string; m: string; h: string }> = {
  uk: { s: "с", m: "хв", h: "год" },
  en: { s: "s", m: "min", h: "h" },
};

export function duration(ms: number, lang: Lang): string {
  const u = UNITS[lang];
  const totalSec = Math.round(ms / 1000);
  if (totalSec < 60) return `${totalSec} ${u.s}`;
  const totalMin = Math.round(totalSec / 60);
  if (totalMin < 60) return `${totalMin} ${u.m}`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m > 0 ? `${h} ${u.h} ${m} ${u.m}` : `${h} ${u.h}`;
}

/** Countdown clock: 1:05:09 or 12:34. */
export function clock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
