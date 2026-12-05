import type { Theme } from "./progress";
import { tgColorScheme } from "./tg";

export type ResolvedTheme = "light" | "dark";

export const BACKGROUND: Record<ResolvedTheme, string> = { light: "#f6f3f7", dark: "#120a0d" };

/** "auto" follows Telegram when inside it, otherwise the system setting. */
export function resolveTheme(theme: Theme): ResolvedTheme {
  if (theme !== "auto") return theme;
  const system = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  return tgColorScheme() ?? system;
}
