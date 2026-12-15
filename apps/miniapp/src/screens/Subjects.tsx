import {
  Atom,
  Bone,
  BookOpen,
  Check,
  ChevronRight,
  Dna,
  FlaskConical,
  Languages,
  type LucideIcon,
  Microscope,
  ScrollText,
  Shuffle,
} from "lucide-react";
import { ErrorState, Header, ProgressBar, SectionLabel } from "../components/ui";
import { myCourse, splitByCourse } from "../lib/course";
import { percent } from "../lib/format";
import { dict, useT } from "../lib/i18n";
import { hasRead, lessonPath, topicEntry } from "../lib/lesson";
import { SESSION_LIMIT, type State, shuffle, tally, topicRun } from "../lib/progress";
import { navigate } from "../lib/router";
import { actions } from "../lib/store";
import {
  type Catalog,
  type LocalText,
  loc,
  type SubjectMeta,
  subjectQids,
  topicQids,
} from "../lib/types";

const ICONS: Record<string, LucideIcon> = {
  anatomy: Bone,
  chemistry: FlaskConical,
  biology: Dna,
  english: Languages,
  histology: Microscope,
  latin: ScrollText,
  physics: Atom,
};

export function SubjectIcon({ id }: { id: string }) {
  const Icon = ICONS[id] ?? BookOpen;
  return (
    <span className="row-icon">
      <Icon size={20} />
    </span>
  );
}

function SubjectCard({ subject, state }: { subject: SubjectMeta; state: State }) {
  const { t, lang } = useT();
  if (subject.topics.length === 0) {
    return (
      <div className="card card--soon">
        <span className="card-head">
          <SubjectIcon id={subject.id} />
          <strong>{loc(subject.name, lang)}</strong>
          <span className="badge">{t.subjects.soon}</span>
        </span>
      </div>
    );
  }
  const total = tally(state, subjectQids(subject));
  return (
    <button
      type="button"
      className="card card--link"
      onClick={() => navigate(`/subjects/${subject.id}`)}
    >
      <span className="card-head">
        <SubjectIcon id={subject.id} />
        <strong>{loc(subject.name, lang)}</strong>
        <ChevronRight size={20} className="chev" />
      </span>
      <small>
        {t.subjects.summary(t.n.topics(subject.topics.length), t.n.questions(total.total))}
      </small>
      <ProgressBar value={percent(total.answered, total.total)} />
      <small>{t.subjects.done(total.answered, total.total)}</small>
    </button>
  );
}

function SubjectCards({ subjects, state }: { subjects: SubjectMeta[]; state: State }) {
  return (
    <div className="stack stack--cards">
      {subjects.map((s) => (
        <SubjectCard key={s.id} subject={s} state={state} />
      ))}
    </div>
  );
}

export function Subjects({ catalog, state }: { catalog: Catalog; state: State }) {
  const { t } = useT();
  const course = myCourse(catalog, state.course);
  const parts = course === null ? null : { course, ...splitByCourse(catalog, course) };
  return (
    <>
      <Header title={t.subjects.title} icon={<BookOpen size={22} />} />
      {parts === null ? (
        <SubjectCards subjects={catalog.subjects} state={state} />
      ) : (
        <>
          <SectionLabel>{t.course.subjects(parts.course)}</SectionLabel>
          {parts.mine.length === 0 ? (
            <p className="note">{t.course.none(parts.course)}</p>
          ) : (
            <SubjectCards subjects={parts.mine} state={state} />
          )}
          {parts.rest.length > 0 && (
            <>
              <SectionLabel>{t.course.all}</SectionLabel>
              <SubjectCards subjects={parts.rest} state={state} />
            </>
          )}
        </>
      )}
    </>
  );
}

export function Subject({ subject, state }: { subject: SubjectMeta | undefined; state: State }) {
  const { t, lang } = useT();
  if (!subject) return <ErrorState text={t.common.notFound} />;
  if (subject.topics.length === 0) {
    return (
      <>
        <Header title={loc(subject.name, lang)} parent="/subjects" icon={<BookOpen size={22} />} />
        <p className="note note--center">{t.subjects.soonText}</p>
      </>
    );
  }

  const all = subjectQids(subject);
  const total = tally(state, all);
  const randomTitle: LocalText = {
    uk: dict("uk").session.random(loc(subject.name, "uk")),
    en: dict("en").session.random(loc(subject.name, "en")),
  };

  const run = (mode: "topic" | "random", title: LocalText, ids: string[]) => {
    actions.startSession(mode, title, ids);
    navigate("/quiz");
  };

  return (
    <>
      <Header title={loc(subject.name, lang)} parent="/subjects" icon={<BookOpen size={22} />} />

      <section className="hero">
        <p className="eyebrow">{t.subjects.progress}</p>
        <h3>{t.subjects.ofTotal(total.answered, total.total)}</h3>
        <p>
          {total.answered > 0
            ? t.subjects.correctShare(percent(total.correct, total.answered))
            : t.subjects.noAnswers}
        </p>
        <ProgressBar value={percent(total.answered, total.total)} />
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => run("random", randomTitle, shuffle(all).slice(0, SESSION_LIMIT))}
        >
          <Shuffle size={20} /> {t.subjects.random(SESSION_LIMIT)}
        </button>
      </section>

      {t.subjects.ukOnly && <p className="note">{t.subjects.ukOnly}</p>}

      <SectionLabel>{t.subjects.topics}</SectionLabel>
      <div className="list">
        {subject.topics.map((topic) => {
          const ids = topicQids(subject.id, topic);
          const done = tally(state, ids);
          const left = done.total - done.answered;
          const complete = left === 0;
          const withLesson = topicEntry(topic) === "lesson";
          const read = withLesson && hasRead(state, subject.id, topic.id);
          return (
            <button
              key={topic.id}
              type="button"
              className="row"
              onClick={() =>
                withLesson
                  ? navigate(lessonPath(subject.id, topic.id))
                  : run("topic", topic.title, topicRun(state, ids))
              }
            >
              <span className={`row-icon${complete ? " row-icon--ok" : ""}`}>
                {complete ? <Check size={20} /> : (topic.num ?? "•")}
              </span>
              <span className="row-text">
                <strong className="clamp">{loc(topic.title, lang)}</strong>
                <small>
                  {withLesson && (
                    <span className={read ? "lesson-mark lesson-mark--read" : "lesson-mark"}>
                      {read ? t.lesson.readMark : t.lesson.first}
                    </span>
                  )}
                  {t.n.questions(done.total)}
                  {complete
                    ? ` · ${t.subjects.correctPct(percent(done.correct, done.total))}`
                    : done.answered > 0
                      ? ` · ${t.subjects.left(left)}`
                      : ""}
                </small>
                {done.answered > 0 && !complete && (
                  <ProgressBar value={percent(done.answered, done.total)} />
                )}
              </span>
              <ChevronRight size={20} className="chev" />
            </button>
          );
        })}
      </div>
    </>
  );
}
