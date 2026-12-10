/** Thin, defensive wrapper over the Telegram Mini Apps bridge (telegram-web-app.js). */

interface TgUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
}

interface TgWebApp {
  initData: string;
  initDataUnsafe: { user?: TgUser };
  colorScheme: "light" | "dark";
  ready(): void;
  expand(): void;
  isVersionAtLeast(version: string): boolean;
  setHeaderColor(color: string): void;
  setBackgroundColor(color: string): void;
  setBottomBarColor(color: string): void;
  disableVerticalSwipes(): void;
  onEvent(event: string, cb: () => void): void;
  offEvent(event: string, cb: () => void): void;
  BackButton: {
    show(): void;
    hide(): void;
    onClick(cb: () => void): void;
    offClick(cb: () => void): void;
  };
  HapticFeedback: {
    impactOccurred(style: "light" | "medium" | "heavy"): void;
    notificationOccurred(type: "success" | "warning" | "error"): void;
    selectionChanged(): void;
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TgWebApp };
  }
}

const webApp: TgWebApp | undefined =
  typeof window !== "undefined" ? window.Telegram?.WebApp : undefined;

/** True only when the page was really opened by a Telegram client. */
export const inTelegram: boolean = Boolean(webApp?.initData);

const tg: TgWebApp | undefined = inTelegram ? webApp : undefined;

function safely(fn: () => void): void {
  try {
    fn();
  } catch {
    // Old Telegram clients throw on unsupported methods; ignore.
  }
}

export function tgInit(): void {
  if (!tg) return;
  safely(() => tg.ready());
  safely(() => tg.expand());
  // Keep vertical swipes for scrolling the question instead of collapsing the app.
  if (tg.isVersionAtLeast("7.7")) safely(() => tg.disableVerticalSwipes());
}

export function tgUser(): TgUser | null {
  return tg?.initDataUnsafe.user ?? null;
}

/** Characters that draw nothing: spaces, controls, fillers, zero-width and the blank Braille cell. */
const BLANK_NAME = /^[\p{White_Space}\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\u2800]*$/u;

/**
 * The name to show, from the parts that have something visible in them, or undefined when none
 * has. Telegram accepts names made only of invisible characters.
 */
export function displayName(...parts: (string | undefined)[]): string | undefined {
  const visible = parts.flatMap((part) => (part && !BLANK_NAME.test(part) ? [part.trim()] : []));
  return visible.join(" ") || undefined;
}

export function tgColorScheme(): "light" | "dark" | null {
  return tg?.colorScheme ?? null;
}

export function onTgThemeChange(cb: () => void): () => void {
  if (!tg) return () => {};
  tg.onEvent("themeChanged", cb);
  return () => tg.offEvent("themeChanged", cb);
}

export function tgSetColors(background: string): void {
  if (!tg) return;
  if (tg.isVersionAtLeast("6.1")) {
    safely(() => tg.setHeaderColor(background));
    safely(() => tg.setBackgroundColor(background));
  }
  if (tg.isVersionAtLeast("7.10")) safely(() => tg.setBottomBarColor(background));
}

/** Shows the native back button while mounted. Returns a cleanup function. */
export function tgBackButton(onBack: () => void): () => void {
  if (!tg?.isVersionAtLeast("6.1")) return () => {};
  tg.BackButton.onClick(onBack);
  safely(() => tg.BackButton.show());
  return () => {
    tg.BackButton.offClick(onBack);
    safely(() => tg.BackButton.hide());
  };
}

export const haptic = {
  success(): void {
    if (tg?.isVersionAtLeast("6.1"))
      safely(() => tg.HapticFeedback.notificationOccurred("success"));
  },
  error(): void {
    if (tg?.isVersionAtLeast("6.1")) safely(() => tg.HapticFeedback.notificationOccurred("error"));
  },
  tap(): void {
    if (tg?.isVersionAtLeast("6.1")) safely(() => tg.HapticFeedback.selectionChanged());
  },
};
