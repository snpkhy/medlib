import { useEffect, useState } from "react";
import { LANG_KEY, type Lang, lang, parseLang, setLang, t } from "./texts";

/** The saved language; call once before the first render. */
export function loadLang(): void {
  try {
    setLang(parseLang(localStorage.getItem(LANG_KEY)));
  } catch {
    setLang("uk");
  }
}

/** The admin's language and a way to change it; the change re-renders whoever holds the hook. */
export function useLang(): [Lang, (next: Lang) => void] {
  const [current, setCurrent] = useState<Lang>(lang);

  useEffect(() => {
    document.documentElement.lang = current;
    document.title = `${t.brand} — ${t.brandSub}`;
  }, [current]);

  function choose(next: Lang) {
    setLang(next);
    setCurrent(next);
    try {
      localStorage.setItem(LANG_KEY, next);
    } catch {
      // Private mode: the choice lasts until the page closes.
    }
  }
  return [current, choose];
}
