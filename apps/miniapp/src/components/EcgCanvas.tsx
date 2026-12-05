import { useEffect, useRef, useState } from "react";
import {
  CAL_MM,
  type EcgRecord,
  type Gain,
  type Lead,
  PAPER_MM,
  rowHeightMm,
  type Samples,
  SHEET_ROWS,
  type Speed,
  sampleRecord,
} from "../lib/ecg";

const HZ = 500;

/** Paper looks like paper in both themes. */
const PAPER = {
  bg: "#fff6f7",
  small: "rgba(226, 74, 96, 0.16)",
  big: "rgba(226, 74, 96, 0.42)",
  trace: "#1b1219",
  label: "#1b1219",
};

/** Readable on a phone: below this the sheet scrolls sideways inside its frame. */
const MIN_PX_PER_MM = 3;

function useWidth(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(entry.contentRect.width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

function setupCanvas(canvas: HTMLCanvasElement, cssW: number, cssH: number) {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  const ctx = canvas.getContext("2d");
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

function drawGrid(ctx: CanvasRenderingContext2D, wMm: number, hMm: number, px: number) {
  ctx.fillStyle = PAPER.bg;
  ctx.fillRect(0, 0, wMm * px, hMm * px);
  for (let mm = 0; mm <= Math.max(wMm, hMm); mm++) {
    const big = mm % 5 === 0;
    ctx.strokeStyle = big ? PAPER.big : PAPER.small;
    ctx.lineWidth = big ? 0.9 : 0.5;
    if (mm <= wMm) {
      ctx.beginPath();
      ctx.moveTo(mm * px, 0);
      ctx.lineTo(mm * px, hMm * px);
      ctx.stroke();
    }
    if (mm <= hMm) {
      ctx.beginPath();
      ctx.moveTo(0, mm * px);
      ctx.lineTo(wMm * px, mm * px);
      ctx.stroke();
    }
  }
}

interface Trace {
  samples: Float32Array;
  from: number;
  to: number;
  xMm: number;
  baseMm: number;
}

function drawTrace(
  ctx: CanvasRenderingContext2D,
  trace: Trace,
  px: number,
  mmPerS: number,
  gain: number,
) {
  const { samples, from, to, xMm, baseMm } = trace;
  const start = Math.max(0, Math.floor(from * HZ));
  const end = Math.min(samples.length, Math.ceil(to * HZ));
  ctx.beginPath();
  for (let k = start; k < end; k++) {
    const x = (xMm + (k / HZ - from) * mmPerS) * px;
    const y = (baseMm - (samples[k] ?? 0) * gain) * px;
    if (k === start) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

/** The 1 mV, 0.2 s calibration pulse at the start of a row. */
function drawCal(
  ctx: CanvasRenderingContext2D,
  baseMm: number,
  px: number,
  mmPerS: number,
  gain: number,
) {
  const w = 0.2 * mmPerS;
  ctx.beginPath();
  ctx.moveTo(1 * px, baseMm * px);
  ctx.lineTo(2 * px, baseMm * px);
  ctx.lineTo(2 * px, (baseMm - gain) * px);
  ctx.lineTo((2 + w) * px, (baseMm - gain) * px);
  ctx.lineTo((2 + w) * px, baseMm * px);
  ctx.lineTo((CAL_MM - 0.5) * px, baseMm * px);
  ctx.stroke();
}

function label(ctx: CanvasRenderingContext2D, text: string, xMm: number, yMm: number, px: number) {
  ctx.fillStyle = PAPER.label;
  ctx.font = `700 ${Math.max(10, 3 * px)}px "Manrope Variable", sans-serif`;
  ctx.fillText(text, xMm * px, yMm * px);
}

export interface PaperProps {
  record: EcgRecord;
  speed: Speed;
  gain: Gain;
  /** "sheet" shows 12 leads and a lead II strip; a lead shows one long strip. */
  layout: "sheet" | Lead;
  title: string;
}

/** An ECG printed on grid paper, redrawn when the record, the settings or the width change. */
export function EcgPaper({ record, speed, gain, layout, title }: PaperProps) {
  const [frame, width] = useWidth();
  const canvas = useRef<HTMLCanvasElement>(null);
  const samples = useSamples(record);

  useEffect(() => {
    const el = canvas.current;
    if (!el || width === 0) return;
    const rowH = rowHeightMm(gain);
    const rows = layout === "sheet" ? 4 : 1;
    const rowMm = layout === "sheet" ? rowH : Math.round(rowH * 1.6);
    const wMm = CAL_MM + PAPER_MM;
    const hMm = rows * rowMm + 2;
    const px = Math.max(MIN_PX_PER_MM, width / wMm);
    const ctx = setupCanvas(el, wMm * px, hMm * px);
    if (!ctx) return;
    drawGrid(ctx, wMm, hMm, px);
    ctx.strokeStyle = PAPER.trace;
    ctx.lineWidth = Math.max(1.1, px * 0.32);
    ctx.lineJoin = "round";
    const seconds = record.seconds;

    const strip = (lead: Lead, row: number) => {
      const base = row * rowMm + rowMm * 0.6 + 1;
      drawCal(ctx, base, px, speed, gain);
      drawTrace(
        ctx,
        { samples: samples[lead], from: 0, to: seconds, xMm: CAL_MM, baseMm: base },
        px,
        speed,
        gain,
      );
      label(ctx, lead, CAL_MM + 1, row * rowMm + 5, px);
    };

    if (layout !== "sheet") {
      strip(layout, 0);
      return;
    }
    const span = seconds / 4;
    const colMm = PAPER_MM / 4;
    SHEET_ROWS.forEach((leads, row) => {
      const base = row * rowMm + rowMm * 0.6 + 1;
      drawCal(ctx, base, px, speed, gain);
      leads.forEach((lead, col) => {
        const xMm = CAL_MM + col * colMm;
        drawTrace(
          ctx,
          { samples: samples[lead], from: col * span, to: (col + 1) * span, xMm, baseMm: base },
          px,
          speed,
          gain,
        );
        label(ctx, lead, xMm + 1, row * rowMm + 5, px);
        if (col > 0) {
          ctx.beginPath();
          ctx.moveTo(xMm * px, (base - 3) * px);
          ctx.lineTo(xMm * px, (base + 3) * px);
          ctx.stroke();
        }
      });
    });
    strip("II", 3);
  }, [samples, record.seconds, speed, gain, layout, width]);

  return (
    <div className="ecg-frame" ref={frame}>
      <canvas ref={canvas} role="img" aria-label={title} />
    </div>
  );
}

function useSamples(record: EcgRecord): Samples {
  const cache = useRef<{ record: EcgRecord; samples: Samples } | null>(null);
  if (cache.current?.record !== record)
    cache.current = { record, samples: sampleRecord(record, HZ) };
  return cache.current.samples;
}

const WINDOW_S = 6;
const GAP_S = 0.2;

/** A bedside monitor: lead II sweeps across a dark screen; the heart blinks on every beat. */
export function EcgMonitor({
  record,
  rateText,
  title,
}: {
  record: EcgRecord;
  rateText: string;
  title: string;
}) {
  const [frame, width] = useWidth();
  const canvas = useRef<HTMLCanvasElement>(null);
  const heart = useRef<HTMLSpanElement>(null);
  const samples = useSamples(record);

  useEffect(() => {
    const el = canvas.current;
    if (!el || width === 0) return;
    const h = Math.round(Math.min(320, Math.max(200, width * 0.42)));
    const ctx = setupCanvas(el, width, h);
    if (!ctx) return;
    const lead = samples.II;
    const total = record.seconds;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const started = performance.now();
    const yOf = (v: number) => h * 0.6 - v * h * 0.28;
    const at = (t: number) => lead[Math.floor((((t % total) + total) % total) * HZ)] ?? 0;
    let raf = 0;

    const draw = (now: number) => {
      const elapsed = still ? WINDOW_S - GAP_S : (now - started) / 1000;
      const head = elapsed % WINDOW_S;
      const cycle = elapsed - head;
      ctx.fillStyle = "#04110b";
      ctx.fillRect(0, 0, width, h);
      ctx.strokeStyle = "rgba(61, 255, 143, 0.08)";
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += width / 30) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += width / 30) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      ctx.strokeStyle = "#3dff8f";
      ctx.lineWidth = 2;
      ctx.shadowColor = "rgba(61, 255, 143, 0.7)";
      ctx.shadowBlur = 6;
      ctx.beginPath();
      let drawing = false;
      for (let x = 0; x < width; x++) {
        const ts = (x / width) * WINDOW_S;
        const behind = ts <= head;
        if (!behind && ts < head + GAP_S) {
          drawing = false;
          continue;
        }
        const t = behind ? cycle + ts : cycle - WINDOW_S + ts;
        const y = yOf(at(t));
        if (drawing) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
        drawing = true;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
      // The bright dot at the head of the sweep.
      ctx.fillStyle = "#c9ffe0";
      ctx.beginPath();
      ctx.arc((head / WINDOW_S) * width, yOf(at(elapsed)), 3, 0, Math.PI * 2);
      ctx.fill();

      const tNow = ((elapsed % total) + total) % total;
      const beat = record.beats.some((b) => tNow - b.t >= 0 && tNow - b.t < 0.15);
      heart.current?.classList.toggle("beat", beat);
      if (!still) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [samples, record, width]);

  return (
    <div className="ecg-monitor" ref={frame}>
      <canvas ref={canvas} role="img" aria-label={title} />
      <div className="ecg-monitor-hr">
        <span className="ecg-heart" ref={heart} aria-hidden="true">
          ♥
        </span>
        {rateText}
      </div>
    </div>
  );
}
