import type { Catalog } from "@medlib/shared";
import { useCallback, useEffect, useState } from "react";
import { ErrorBox, Loading } from "./components";
import { createApi } from "./lib/api";
import { hrefOf, useRoute } from "./lib/router";
import { type Route, routePath } from "./lib/routes";
import { t } from "./lib/texts";
import { useAsync } from "./lib/useAsync";
import { ExamScreen } from "./screens/ExamScreen";
import { Home } from "./screens/Home";
import { QuestionScreen } from "./screens/QuestionScreen";
import { SubjectScreen } from "./screens/SubjectScreen";
import { TopicScreen } from "./screens/TopicScreen";
import type { ScreenProps } from "./screens/types";

const api = createApi();

export function App() {
  const route = useRoute();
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

  return (
    <div className="page">
      <header className="top">
        <a className="brand" href={hrefOf({ name: "home" })}>
          {t.title}
        </a>
        {me.data && (
          <span className="muted">
            {t.signedInAs} {me.data.email}
          </span>
        )}
      </header>
      <main>
        {me.error ? (
          <ErrorBox error={me.error} onRetry={me.reload} />
        ) : catalog.error && !catalog.data ? (
          <ErrorBox error={catalog.error} onRetry={() => void reload()} />
        ) : !catalog.data ? (
          <Loading />
        ) : (
          <Screen route={route} api={api} catalog={catalog.data} reload={reload} />
        )}
      </main>
    </div>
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
  }
}
