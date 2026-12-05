/** Light or dark look of the admin: the editor's choice, or the system's. */
export type ThemeChoice = "system" | "light" | "dark";
export type Theme = "light" | "dark";

export const THEME_KEY = "medlib-admin-theme";
export const THEME_CHOICES: ThemeChoice[] = ["system", "light", "dark"];

/** Reads a saved choice; anything unknown means "system". */
export function parseThemeChoice(value: string | null): ThemeChoice {
  return value === "light" || value === "dark" ? value : "system";
}

export function resolveTheme(choice: ThemeChoice, systemDark: boolean): Theme {
  if (choice === "system") return systemDark ? "dark" : "light";
  return choice;
}
