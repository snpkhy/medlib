import type { Theme } from "./progress";
import { tgColorScheme } from "./tg";

export type ResolvedTheme = "light" | "dark";

export const BACKGROUND: Record<ResolvedTheme, string> = { light: "#ffffff", dark: "#0c0c0e" };

/** "auto" follows Telegram when inside it, otherwise the system setting. */
export function resolveTheme(theme: Theme): ResolvedTheme {
  if (theme !== "auto") return theme;
  const system = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  return tgColorScheme() ?? system;
}
