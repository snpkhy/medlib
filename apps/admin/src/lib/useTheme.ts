import { useEffect, useState, useSyncExternalStore } from "react";
import { parseThemeChoice, resolveTheme, THEME_KEY, type ThemeChoice } from "./theme";

const query = "(prefers-color-scheme: dark)";

function subscribe(cb: () => void): () => void {
  const media = window.matchMedia(query);
  media.addEventListener("change", cb);
  return () => media.removeEventListener("change", cb);
}

function readChoice(): ThemeChoice {
  try {
    return parseThemeChoice(localStorage.getItem(THEME_KEY));
  } catch {
    return "system";
  }
}

/** The saved theme choice, applied to <html data-theme>. Follows the system on "system". */
export function useTheme(): [ThemeChoice, (choice: ThemeChoice) => void] {
  const [choice, setChoice] = useState(readChoice);
  const systemDark = useSyncExternalStore(subscribe, () => window.matchMedia(query).matches);

  useEffect(() => {
    document.documentElement.dataset.theme = resolveTheme(choice, systemDark);
  }, [choice, systemDark]);

  function choose(next: ThemeChoice) {
    setChoice(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Private mode: the choice lasts until the page closes.
    }
  }
  return [choice, choose];
}
