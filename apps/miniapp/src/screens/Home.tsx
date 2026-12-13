import {
  ArrowRight,
  Box,
  ChevronRight,
  GraduationCap,
  House,
  LayoutGrid,
  Moon,
  RotateCcw,
  Sun,
  Target,
} from "lucide-react";
import { Header, ProgressBar, SectionLabel } from "../components/ui";
import { courseSubjects, myCourse } from "../lib/course";
import { percent } from "../lib/format";
import { both, useT } from "../lib/i18n";
import {
  dayKey,
  dueIds,
  isFinished,
  mistakeIds,
  SESSION_LIMIT,
  type State,
  streak,
  tally,
} from "../lib/progress";
import { navigate } from "../lib/router";
import { actions } from "../lib/store";
import { tgUser } from "../lib/tg";
import { resolveTheme } from "../lib/theme";
import { type Catalog, type Course, loc, subjectQids } from "../lib/types";
import { SubjectIcon } from "./Subjects";

/** The subjects of the student's course, with a way to everything else. */
function CourseSubjects(props: { catalog: Catalog; state: State; course: Course }) {
  const { t, lang } = useT();
  const subjects = courseSubjects(props.catalog, props.course);
  return (
    <>
      <SectionLabel>{t.course.subjects(props.course)}</SectionLabel>
      {subjects.length === 0 && <p className="note">{t.course.none(props.course)}</p>}
      <div className="list">
        {subjects.map((s) => {
          const done = tally(props.state, subjectQids(s));
          return (
            <button
              key={s.id}
              type="button"
              className="row"
              onClick={() => navigate(`/subjects/${s.id}`)}
            >
              <SubjectIcon id={s.id} />
              <span className="row-text">
                <strong>{loc(s.name, lang)}</strong>
                <small>
                  {s.topics.length === 0
                    ? t.subjects.soon
                    : t.subjects.done(done.answered, done.total)}
                </small>
              </span>
              <ChevronRight size={20} className="chev" />
            </button>
          );
        })}
        <button type="button" className="row" onClick={() => navigate("/subjects")}>
          <span className="row-icon">
            <LayoutGrid size={20} />
          </span>
          <span className="row-text">
            <strong>{t.course.all}</strong>
          </span>
          <ChevronRight size={20} className="chev" />
        </button>
      </div>
    </>
  );
}

export function Home({ catalog, state }: { catalog: Catalog; state: State }) {
  const { t, lang } = useT();
  const now = Date.now();
  const today = state.days[dayKey(now)] ?? { n: 0, ok: 0, ms: 0 };
  const due = dueIds(state, now);
  const mistakes = mistakeIds(state);
  const session = state.session && !isFinished(state.session) ? state.session : null;
  const started = Object.keys(state.q).length > 0;
  const days = streak(state, now);
  const dark = resolveTheme(state.theme) === "dark";
  const course = myCourse(catalog, state.course);

  const start = (mode: "review" | "mistakes", ids: string[]) => {
    actions.startSession(
      mode,
      both((d) => d.session[mode]),
      ids.slice(0, SESSION_LIMIT),
    );
    navigate("/quiz");
  };

  return (
    <>
      <Header
        title={t.home.title}
        icon={<House size={22} />}
        aside={
          <>
            <button
              type="button"
              className="chip-btn"
              aria-label={t.profile.language}
              onClick={() => actions.setLang(lang === "uk" ? "en" : "uk")}
            >
              {lang === "uk" ? "UA" : "EN"}
            </button>
            <button
              type="button"
              className="chip-btn"
              aria-label={t.profile.theme}
              onClick={() => actions.setTheme(dark ? "light" : "dark")}
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </>
        }
      />

      <div className="columns">
        <div className="column">
          {session ? (
            <section className="hero">
              <p className="eyebrow">{session.exam ? t.krok.inProgress : t.home.continueLabel}</p>
              <h3>{loc(session.title, lang)}</h3>
              <p>{t.home.questionOf(session.index + 1, session.qids.length)}</p>
              <ProgressBar value={percent(session.index, session.qids.length)} />
              <button type="button" className="btn btn--primary" onClick={() => navigate("/quiz")}>
                {t.common.continue} <ArrowRight size={20} />
              </button>
            </section>
          ) : (
            <section className="hero">
              <p className="eyebrow">{started ? t.home.nextLabel : t.home.startLabel}</p>
              <h3>{started ? t.home.nextTitle : t.home.firstTitle(tgUser()?.first_name)}</h3>
              <p>{started ? t.home.nextText : t.home.firstText}</p>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => navigate("/subjects")}
              >
                {t.home.toSubjects} <ArrowRight size={20} />
              </button>
            </section>
          )}

          <SectionLabel>{t.home.today}</SectionLabel>
          <div className="tiles">
            <div className="tile">
              <strong>{today.n}</strong>
              <span>{t.home.answers}</span>
            </div>
            <div className="tile">
              <strong>{today.n > 0 ? `${percent(today.ok, today.n)}%` : "—"}</strong>
              <span>{t.home.accuracy}</span>
            </div>
            <div className="tile">
              <strong>{days}</strong>
              <span>{t.n.daysInRow(days)}</span>
            </div>
          </div>
        </div>
        <div className="column">
          {course !== null && <CourseSubjects catalog={catalog} state={state} course={course} />}
          <SectionLabel>{t.home.review}</SectionLabel>
          <div className="list">
            <button
              type="button"
              className="row"
              disabled={due.length === 0}
              onClick={() => start("review", due)}
            >
              <span className="row-icon">
                <RotateCcw size={20} />
              </span>
              <span className="row-text">
                <strong>{t.home.dueTitle}</strong>
                <small>
                  {due.length > 0 ? t.home.dueSome(t.n.questions(due.length)) : t.home.dueNone}
                </small>
              </span>
              {due.length > 0 && <ChevronRight size={20} className="chev" />}
            </button>
            <button
              type="button"
              className="row"
              disabled={mistakes.length === 0}
              onClick={() => start("mistakes", mistakes)}
            >
              <span className="row-icon">
                <Target size={20} />
              </span>
              <span className="row-text">
                <strong>{t.home.mistakesTitle}</strong>
                <small>
                  {mistakes.length > 0
                    ? t.home.mistakesSome(t.n.questions(mistakes.length))
                    : t.home.mistakesNone}
                </small>
              </span>
              {mistakes.length > 0 && <ChevronRight size={20} className="chev" />}
            </button>
          </div>

          <SectionLabel>{t.home.more}</SectionLabel>
          <div className="list">
            <button type="button" className="row" onClick={() => navigate("/krok")}>
              <span className="row-icon">
                <GraduationCap size={20} />
              </span>
              <span className="row-text">
                <strong>{t.home.exam}</strong>
                <small>{t.home.examText}</small>
              </span>
              <ChevronRight size={20} className="chev" />
            </button>
            <button type="button" className="row" onClick={() => navigate("/lab")}>
              <span className="row-icon">
                <Box size={20} />
              </span>
              <span className="row-text">
                <strong>{t.home.atlas}</strong>
                <small>{t.home.atlasText}</small>
              </span>
              <ChevronRight size={20} className="chev" />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
