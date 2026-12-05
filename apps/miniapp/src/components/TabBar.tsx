import { BookOpen, FlaskConical, GraduationCap, HeartPulse, House, User } from "lucide-react";
import { useT } from "../lib/i18n";
import { navigate } from "../lib/router";
import { haptic } from "../lib/tg";

const TABS = [
  { path: "/", key: "home", Icon: House },
  { path: "/subjects", key: "subjects", Icon: BookOpen },
  { path: "/krok", key: "krok", Icon: GraduationCap },
  { path: "/lab", key: "lab", Icon: FlaskConical },
  { path: "/profile", key: "profile", Icon: User },
] as const;

export function activeTab(route: string): string {
  const tab = TABS.find(
    (t) => t.path !== "/" && (route === t.path || route.startsWith(`${t.path}/`)),
  );
  return tab?.path ?? "/";
}

export function TabBar({ route }: { route: string }) {
  const { t } = useT();
  const active = activeTab(route);
  return (
    <nav className="tabbar" aria-label={t.appName}>
      {/* Shown only on wide screens, where the tab bar becomes a side menu. */}
      <span className="tabbar-brand" aria-hidden="true">
        <span className="icon-tile">
          <HeartPulse size={22} />
        </span>
        {t.appName}
      </span>
      {TABS.map(({ path, key, Icon }) => (
        <button
          key={path}
          type="button"
          className={`tab${active === path ? " tab--active" : ""}`}
          aria-current={active === path ? "page" : undefined}
          onClick={() => {
            haptic.tap();
            navigate(path);
          }}
        >
          <Icon size={23} strokeWidth={active === path ? 2.3 : 1.8} />
          <span>{t.tabs[key]}</span>
        </button>
      ))}
    </nav>
  );
}
