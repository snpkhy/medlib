import { ArrowRight, GraduationCap, Timer } from "lucide-react";
import { useState } from "react";
import { ErrorState, Header, ProgressBar, SectionLabel, Segmented } from "../components/ui";
import { examOpensAt, myCourse } from "../lib/course";
import { clock, percent } from "../lib/format";
import { dict, useT } from "../lib/i18n";
import {
  EXAM_MS_PER_QUESTION,
  EXAM_SIZES,
  isFinished,
  type State,
  shuffle,
  timeLeft,
} from "../lib/progress";
import { navigate } from "../lib/router";
import { actions } from "../lib/store";
import { type Catalog, examSubjects, loc, subjectQids } from "../lib/types";
import { useNow } from "../lib/useNow";

export function Krok({ catalog, state }: { catalog: Catalog; state: State }) {
  const { t, lang } = useT();
  const now = useNow(1000);
  const running = state.session?.exam && !isFinished(state.session) ? state.session : null;
  const first = catalog.exams[0];
  const [picked, setPicked] = useState(running?.exam?.id ?? first?.id);
  const [wanted, setWanted] = useState<number>(EXAM_SIZES[0]);
  const exam = catalog.exams.find((e) => e.id === picked) ?? first;
  if (!exam) return <ErrorState text={t.common.notFound} />;

  const pool = examSubjects(catalog, exam).filter((s) => s.topics.length > 0);
  const all = pool.flatMap(subjectQids);
  const sizes = EXAM_SIZES.filter((n) => n <= all.length);
  const size = sizes.find((n) => n === wanted) ?? sizes[0] ?? all.length;
  // Results saved before there were several exams belong to the first one.
  const history = state.exams.filter((e) => (e.exam ?? first?.id) === exam.id);
  const opensAt = examOpensAt(exam, myCourse(catalog, state.course));

  const start = () => {
    actions.startSession(
      "exam",
      {
        uk: `${loc(exam.name, "uk")} · ${dict("uk").session.exam}`,
        en: `${loc(exam.name, "en")} · ${dict("en").session.exam}`,
      },
      shuffle(all).slice(0, size),
      exam.id,
    );
    navigate("/quiz");
  };

  return (
    <>
      <Header title={t.krok.title} icon={<GraduationCap size={22} />} />

      {catalog.exams.length > 1 && (
        <Segmented
          label={t.krok.pick}
          value={exam.id}
          onChange={setPicked}
          options={catalog.exams.map((e) => ({ value: e.id, label: loc(e.name, lang) }))}
        />
      )}

      {running && (running.exam?.id ?? first?.id) === exam.id ? (
        <section className="hero">
          <p className="eyebrow">{t.krok.inProgress}</p>
          <h3>{t.home.questionOf(running.index + 1, running.qids.length)}</h3>
          <p>
            <Timer size={16} className="inline-icon" /> {t.krok.left(clock(timeLeft(running, now)))}
          </p>
          <ProgressBar value={percent(running.index, running.qids.length)} />
          <button type="button" className="btn btn--primary" onClick={() => navigate("/quiz")}>
            {t.common.continue} <ArrowRight size={20} />
          </button>
        </section>
      ) : opensAt !== null ? (
        <section className="hero">
          <p className="eyebrow">{t.krok.heroLabel}</p>
          <h3>{t.course.opensAt(loc(exam.name, lang), opensAt)}</h3>
          <p>{t.course.opensAtText}</p>
        </section>
      ) : all.length === 0 ? (
        <section className="hero">
          <p className="eyebrow">{t.subjects.soon}</p>
          <h3>{t.krok.soonTitle(loc(exam.name, lang))}</h3>
          <p>{t.krok.soonText}</p>
        </section>
      ) : (
        <section className="hero">
          <p className="eyebrow">{t.krok.heroLabel}</p>
          <h3>{loc(exam.name, lang)}</h3>
          <p>{t.krok.heroText}</p>
          <p>{t.krok.pool(pool.map((s) => loc(s.name, lang)).join(", "))}</p>
          <Segmented
            label={t.krok.size}
            value={size}
            onChange={setWanted}
            options={sizes.map((n) => ({
              value: n,
              label: `${n} · ${t.n.minutes((n * EXAM_MS_PER_QUESTION) / 60_000)}`,
            }))}
          />
          <button type="button" className="btn btn--primary" onClick={start}>
            {t.krok.start} <ArrowRight size={20} />
          </button>
        </section>
      )}

      <SectionLabel>{t.krok.history}</SectionLabel>
      {history.length === 0 ? (
        <p className="note">{t.krok.noHistory}</p>
      ) : (
        <div className="list">
          {history.map((e) => (
            <div key={e.at} className="row">
              <span className="row-icon">{percent(e.correct, e.total)}%</span>
              <span className="row-text">
                <strong>{t.krok.attempt(e.correct, e.total)}</strong>
                <small>
                  {new Date(e.at).toLocaleDateString(lang === "uk" ? "uk-UA" : "en-GB", {
                    day: "numeric",
                    month: "long",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </small>
              </span>
            </div>
          ))}
        </div>
      )}

      <SectionLabel>{t.krok.booklets}</SectionLabel>
      <p className="note">{t.krok.bookletsText}</p>
    </>
  );
}
