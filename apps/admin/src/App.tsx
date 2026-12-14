import { type Catalog, canEdit, canManageUsers } from "@medlib/shared";
import {
  GraduationCap,
  HeartPulse,
  LayoutGrid,
  LogOut,
  Menu,
  Monitor,
  Moon,
  ScrollText,
  Sun,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ErrorBox, Loading } from "./components";
import { createApi } from "./lib/api";
import { MeContext } from "./lib/me";
import { hrefOf, useRoute } from "./lib/router";
import { type Route, routePath } from "./lib/routes";
import { initialOf } from "./lib/stats";
import { LANG_NAMES, LANGS, t } from "./lib/texts";
import { THEME_CHOICES, type ThemeChoice } from "./lib/theme";
import { useAsync } from "./lib/useAsync";
import { useLang } from "./lib/useLang";
import { useTheme } from "./lib/useTheme";
import { CoursesScreen } from "./screens/CoursesScreen";
import { ExamScreen } from "./screens/ExamScreen";
import { Home } from "./screens/Home";
import { LogsScreen } from "./screens/LogsScreen";
import { QuestionScreen } from "./screens/QuestionScreen";
import { SubjectScreen } from "./screens/SubjectScreen";
import { TopicScreen } from "./screens/TopicScreen";
import type { ScreenProps } from "./screens/types";
import { UsersScreen } from "./screens/UsersScreen";

/** Access signs out on this path of the protected host; there is nothing to sign out of locally. */
const SIGN_OUT = "/cdn-cgi/access/logout";
const isLocal = ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);

const api = createApi();

export function App() {
  const route = useRoute();
  const [theme, setTheme] = useTheme();
  const [lang, setLang] = useLang();
  // Asking who the editor is first also tells whether Access lets this browser in at all.
  const me = useAsync("me", api.me);
  const [catalog, setCatalog] = useState<{ data: Catalog | null; error: unknown }>({
    data: null,
    error: null,
  });

  const reload = useCallback(async () => {
    try {
      setCatalog({ data: await api.catalog(), error: null });
    } catch (error) {
      setCatalog((c) => ({ data: c.data, error }));
    }
  }, []);

  // Load the catalog again on every screen change, so edits by other editors show up.
  const path = routePath(route);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `path` is the trigger, not an input
  useEffect(() => {
    if (me.data) void reload();
  }, [me.data, reload, path]);

  // On a phone the menu is a drawer; it closes whenever the screen changes.
  const [menuOpen, setMenuOpen] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `path` is the trigger, not an input
  useEffect(() => setMenuOpen(false), [path]);

  const section =
    route.name === "users" || route.name === "logs" || route.name === "courses"
      ? route.name
      : "content";
  const navLink = (name: typeof section) =>
    section === name ? "nav-link nav-link--active" : "nav-link";
  return (
    <div className="shell">
      <header className="mobilebar">
        <Brand />
        <button
          type="button"
          className="icon-btn"
          aria-label={t.menu}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(true)}
        >
          <Menu size={22} />
        </button>
      </header>
      {menuOpen && (
        <button
          type="button"
          className="scrim"
          aria-label={t.closeMenu}
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside className={menuOpen ? "side side--open" : "side"}>
        <div className="side-head">
          <Brand />
          <button
            type="button"
            className="icon-btn side-close"
            aria-label={t.closeMenu}
            onClick={() => setMenuOpen(false)}
          >
            <X size={20} />
          </button>
        </div>
        <nav className="nav">
          <a
            className={navLink("content")}
            href={hrefOf({ name: "home" })}
            aria-current={section === "content" ? "page" : undefined}
          >
            <LayoutGrid size={19} />
            {t.content}
          </a>
          {me.data && canEdit(me.data.role) && (
            <a
              className={navLink("courses")}
              href={hrefOf({ name: "courses" })}
              aria-current={section === "courses" ? "page" : undefined}
            >
              <GraduationCap size={19} />
              {t.courses}
            </a>
          )}
          {me.data && canManageUsers(me.data.role) && (
            <a
              className={navLink("users")}
              href={hrefOf({ name: "users" })}
              aria-current={section === "users" ? "page" : undefined}
            >
              <Users size={19} />
              {t.users}
            </a>
          )}
          {me.data && canManageUsers(me.data.role) && (
            <a
              className={navLink("logs")}
              href={hrefOf({ name: "logs" })}
              aria-current={section === "logs" ? "page" : undefined}
            >
              <ScrollText size={19} />
              {t.logs}
            </a>
          )}
        </nav>
        <div className="side-foot">
          {me.data && (
            <div className="me">
              <span className="avatar" aria-hidden="true">
                {initialOf(me.data.email)}
              </span>
              <span className="me-text">
                <span className="me-email">{me.data.email}</span>
                <span className="badge">{t.roleNames[me.data.role]}</span>
              </span>
            </div>
          )}
          <div className="prefs">
            {/* biome-ignore lint/a11y/useSemanticElements: a group of toggle buttons, not a form */}
            <div className="theme theme--lang" role="group" aria-label={t.language}>
              {LANGS.map((choice) => (
                <button
                  key={choice}
                  type="button"
                  lang={choice}
                  aria-pressed={lang === choice}
                  onClick={() => setLang(choice)}
                >
                  {LANG_NAMES[choice]}
                </button>
              ))}
            </div>
            {/* biome-ignore lint/a11y/useSemanticElements: a group of toggle buttons, not a form */}
            <div className="theme" role="group" aria-label={t.theme}>
              {THEME_CHOICES.map((choice) => {
                const Icon = THEME_ICONS[choice];
                return (
                  <button
                    key={choice}
                    type="button"
                    aria-pressed={theme === choice}
                    aria-label={t.themeNames[choice]}
                    title={t.themeNames[choice]}
                    onClick={() => setTheme(choice)}
                  >
                    <Icon size={16} />
                  </button>
                );
              })}
            </div>
          </div>
          {!isLocal && (
            <a className="nav-link" href={SIGN_OUT}>
              <LogOut size={19} />
              {t.signOut}
            </a>
          )}
        </div>
      </aside>
      <main className="content">
        {me.error ? (
          <ErrorBox error={me.error} onRetry={me.reload} />
        ) : catalog.error && !catalog.data ? (
          <ErrorBox error={catalog.error} onRetry={() => void reload()} />
        ) : !catalog.data ? (
          <Loading />
        ) : me.data ? (
          <MeContext.Provider value={me.data}>
            {/* A new key per screen replays the entrance animation. */}
            <div className="screen" key={path}>
              <Screen route={route} api={api} catalog={catalog.data} reload={reload} />
            </div>
          </MeContext.Provider>
        ) : null}
      </main>
    </div>
  );
}

const THEME_ICONS: Record<ThemeChoice, typeof Sun> = { system: Monitor, light: Sun, dark: Moon };

function Brand() {
  return (
    <a className="brand" href={hrefOf({ name: "home" })}>
      <span className="brand-tile" aria-hidden="true">
        <HeartPulse size={20} />
      </span>
      <span className="brand-text">
        {t.brand}
        <small>{t.brandSub}</small>
      </span>
    </a>
  );
}

function Screen({ route, ...props }: ScreenProps & { route: Route }) {
  switch (route.name) {
    case "home":
      return <Home catalog={props.catalog} />;
    case "subject":
      return <SubjectScreen {...props} subjectId={route.subjectId} />;
    case "topic":
      return <TopicScreen {...props} subjectId={route.subjectId} topicId={route.topicId} />;
    case "question":
      return (
        <QuestionScreen
          {...props}
          subjectId={route.subjectId}
          topicId={route.topicId}
          n={route.n}
        />
      );
    case "exam":
      return <ExamScreen {...props} examId={route.examId} />;
    case "users":
      return <UsersScreen api={props.api} />;
    case "logs":
      return <LogsScreen api={props.api} catalog={props.catalog} />;
    case "courses":
      return <CoursesScreen {...props} />;
  }
}
