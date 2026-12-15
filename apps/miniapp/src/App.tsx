import { Fragment, type ReactNode, useEffect } from "react";
import { activeTab, TabBar } from "./components/TabBar";
import { ErrorState, Loading } from "./components/ui";
import { needsCoursePick } from "./lib/course";
import { loadCatalog } from "./lib/data";
import { resolveLang } from "./lib/i18n";
import { labParent } from "./lib/lab";
import { parseLessonPath, topicEntry } from "./lib/lesson";
import type { State } from "./lib/progress";
import { up, useRoute } from "./lib/router";
import { useAppState, useSyncing } from "./lib/store";
import { onTgThemeChange, tgBackButton, tgSetColors } from "./lib/tg";
import { BACKGROUND, resolveTheme } from "./lib/theme";
import type { Catalog } from "./lib/types";
import { useAsync } from "./lib/useAsync";
import { AtlasModel } from "./screens/Atlas";
import { Calc } from "./screens/Calc";
import { CoursePick } from "./screens/CoursePick";
import { Ecg } from "./screens/Ecg";
import { Home } from "./screens/Home";
import { Krok } from "./screens/Krok";
import { AtlasList, CalcList, ExternalList, ExternalModel, Lab } from "./screens/Lab";
import { Lesson } from "./screens/Lesson";
import { Profile } from "./screens/Profile";
import { Quiz } from "./screens/Quiz";
import { Subject, Subjects } from "./screens/Subjects";

/** Parent screen for the native Telegram back button; null on tab roots. */
export function parentOf(route: string): string | null {
  if (route === "/quiz") return "/";
  const lesson = parseLessonPath(route);
  if (lesson) return `/subjects/${lesson.subjectId}`;
  const lab = labParent(route);
  if (lab) return lab;
  const tab = activeTab(route);
  return tab !== "/" && route !== tab ? tab : null;
}

function useTheme(theme: State["theme"]): void {
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const resolved = resolveTheme(theme);
      document.documentElement.dataset.theme = resolved;
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute("content", BACKGROUND[resolved]);
      tgSetColors(BACKGROUND[resolved]);
    };
    apply();
    media.addEventListener("change", apply);
    const off = onTgThemeChange(apply);
    return () => {
      media.removeEventListener("change", apply);
      off();
    };
  }, [theme]);
}

/** Screens that need the question catalog. */
function withCatalog(route: string, catalog: Catalog, state: State): ReactNode {
  if (route === "/subjects") return <Subjects catalog={catalog} state={state} />;
  const lesson = parseLessonPath(route);
  if (lesson) {
    const subject = catalog.subjects.find((s) => s.id === lesson.subjectId);
    // A topic without a lesson has a test only: the link opens the topic list.
    const topic = subject?.topics.find((x) => x.id === lesson.topicId);
    return topic && topicEntry(topic) === "lesson" ? (
      <Lesson subject={subject} topicId={lesson.topicId} state={state} />
    ) : (
      <Subject subject={subject} state={state} />
    );
  }
  if (route.startsWith("/subjects/")) {
    const id = route.slice("/subjects/".length);
    return <Subject subject={catalog.subjects.find((s) => s.id === id)} state={state} />;
  }
  if (route === "/krok") return <Krok catalog={catalog} state={state} />;
  if (route === "/profile") return <Profile catalog={catalog} state={state} />;
  return <Home catalog={catalog} state={state} />;
}

/** Lab screens work without the question catalog. */
function labScreen(route: string): ReactNode | null {
  if (route === "/lab") return <Lab />;
  if (route === "/lab/atlas") return <AtlasList />;
  if (route === "/lab/calc") return <CalcList />;
  if (route === "/lab/ext") return <ExternalList />;
  if (route === "/lab/ecg") return <Ecg />;
  if (route.startsWith("/lab/ext/")) return <ExternalModel id={route.slice("/lab/ext/".length)} />;
  if (route.startsWith("/lab/atlas/")) return <AtlasModel id={route.slice("/lab/atlas/".length)} />;
  if (route.startsWith("/lab/calc/")) return <Calc id={route.slice("/lab/calc/".length)} />;
  return null;
}

export function App() {
  const route = useRoute();
  const state = useAppState();
  const catalog = useAsync("catalog", loadCatalog);
  useTheme(state.theme);
  const syncing = useSyncing();

  const lang = resolveLang(state);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const parent = parentOf(route);
  useEffect(() => {
    if (!parent) return;
    return tgBackButton(() => up(parent));
  }, [parent]);

  if (route === "/quiz") {
    return (
      <main className="app">
        <Quiz state={state} />
      </main>
    );
  }

  // Asked over whatever tab the app was opened on; a running test is not interrupted.
  if (catalog.data && !syncing && needsCoursePick(catalog.data, state.course)) {
    return (
      <main className="app">
        <CoursePick />
      </main>
    );
  }

  let screen = labScreen(route);
  if (!screen) {
    if (catalog.error) screen = <ErrorState onRetry={catalog.reload} />;
    else if (catalog.data) screen = withCatalog(route, catalog.data, state);
    else screen = <Loading />;
  }

  return (
    <main className="app app--tabs">
      {/* A new key per route remounts the screen, so it plays its entrance animation. */}
      <Fragment key={route}>{screen}</Fragment>
      <TabBar route={route} />
    </main>
  );
}
