import { ArrowRight, Check, Timer, X } from "lucide-react";
import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { ErrorState, Loading, ProgressBar } from "../components/ui";
import { loadQuestions } from "../lib/data";
import { clock, duration, percent } from "../lib/format";
import { both, useT } from "../lib/i18n";
import {
  isFinished,
  optionOrder,
  type Session,
  type State,
  sessionScore,
  timeLeft,
} from "../lib/progress";
import { navigate } from "../lib/router";
import { actions } from "../lib/store";
import { haptic } from "../lib/tg";
import { loc, type Question, questionText } from "../lib/types";
import { useAsync } from "../lib/useAsync";
import { useNow } from "../lib/useNow";

const LETTERS = ["A", "B", "C", "D", "E", "F", "G"];
const MAX_ANSWER_MS = 5 * 60_000;

export function Quiz({ state }: { state: State }) {
  const session = state.session;

  useEffect(() => {
    if (!session) navigate("/", { replace: true });
  }, [session]);

  if (!session) return null;
  if (isFinished(session)) return <Result session={session} />;
  return <Runner session={session} />;
}

/** Counts the exam down and ends the session when the time is over. */
function ExamClock({ session }: { session: Session }) {
  const left = timeLeft(session, useNow(500));
  useEffect(() => {
    if (left <= 0) actions.finishSession();
  }, [left]);
  return (
    <span className={`counter${left < 60_000 ? " counter--alert" : ""}`}>
      <Timer size={15} className="inline-icon" /> {clock(left)}
    </span>
  );
}

function Runner({ session }: { session: Session }) {
  const { t, lang } = useT();
  const questions = useAsync(session.id, () => loadQuestions(session.qids));
  const id = session.qids[session.index];
  const question = id ? questions.data?.get(id) : undefined;
  const missing = questions.data !== null && !question;

  // A question that no longer exists in the data is skipped.
  useEffect(() => {
    if (missing) actions.next();
  }, [missing]);

  return (
    <div className="quiz">
      <div className="quiz-top">
        <button
          type="button"
          className="icon-tile icon-tile--button"
          aria-label={t.common.close}
          onClick={() => navigate(session.exam ? "/krok" : "/", { replace: true })}
        >
          <X size={22} />
        </button>
        <div className="quiz-title">
          <strong>{loc(session.title, lang)}</strong>
          <ProgressBar value={percent(session.index, session.qids.length)} />
        </div>
        <div className="quiz-meta">
          <span className="counter">
            {session.index + 1}/{session.qids.length}
          </span>
          {session.exam && <ExamClock session={session} />}
        </div>
      </div>

      {questions.error ? (
        <ErrorState onRetry={questions.reload} />
      ) : question ? (
        session.exam ? (
          <ExamQuestion key={question.id} session={session} question={question} />
        ) : (
          <StudyQuestion key={question.id} session={session} question={question} />
        )
      ) : (
        <Loading />
      )}
    </div>
  );
}

/** Study mode: the answer and explanations are revealed right after the tap. */
function StudyQuestion({ session, question }: { session: Session; question: Question }) {
  const { t, lang } = useT();
  const text = questionText(question, lang);
  const order = useMemo(
    () => optionOrder(session.id, question.id, question.o.length),
    [session.id, question.id, question.o.length],
  );
  const [picked, setPicked] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);
  const shownAt = useRef(Date.now());
  const answered = session.results[session.index] !== null;
  const last = session.index === session.qids.length - 1;

  const pick = (option: number) => {
    if (answered) return;
    const correct = option === question.a;
    setPicked(option);
    actions.answer(correct, Math.min(Date.now() - shownAt.current, MAX_ANSWER_MS));
    if (correct) haptic.success();
    else haptic.error();
  };

  return (
    <>
      <section className="question">
        <p className="eyebrow">{t.quiz.question(question.n)}</p>
        <p className="question-text">{text.q}</p>
      </section>

      <div className="options">
        {order.map((option, pos) => {
          const isCorrect = option === question.a;
          const isPicked = option === picked;
          const tone = !answered
            ? ""
            : isCorrect
              ? " opt--ok"
              : isPicked
                ? " opt--bad"
                : " opt--dim";
          const explain = answered && (isCorrect || isPicked || showAll);
          return (
            <button
              key={option}
              type="button"
              className={`opt${tone}`}
              disabled={answered}
              onClick={() => pick(option)}
            >
              <span className="opt-letter">
                {answered && isCorrect ? (
                  <Check size={18} />
                ) : answered && isPicked ? (
                  <X size={18} />
                ) : (
                  LETTERS[pos]
                )}
              </span>
              <span className="opt-body">
                <span>{text.o[option]}</span>
                {explain && <small>{text.e[option]}</small>}
              </span>
            </button>
          );
        })}
      </div>

      {answered && (
        <>
          {!showAll && (
            <button type="button" className="btn btn--ghost" onClick={() => setShowAll(true)}>
              {t.quiz.showAll}
            </button>
          )}
          <div className="quiz-bottom">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                actions.next();
                window.scrollTo(0, 0);
              }}
            >
              {last ? t.common.finish : t.common.next} <ArrowRight size={20} />
            </button>
          </div>
        </>
      )}
    </>
  );
}

/** Exam mode: the choice can be changed until "Next"; nothing is revealed before the end. */
function ExamQuestion({ session, question }: { session: Session; question: Question }) {
  const { t, lang } = useT();
  const text = questionText(question, lang);
  const order = useMemo(
    () => optionOrder(session.id, question.id, question.o.length),
    [session.id, question.id, question.o.length],
  );
  const [picked, setPicked] = useState<number | null>(null);
  const [confirming, setConfirming] = useState(false);
  const shownAt = useRef(Date.now());
  const last = session.index === session.qids.length - 1;
  const unanswered = session.results.filter((r) => r === null).length - (picked === null ? 0 : 1);

  const commit = () => {
    if (picked !== null) {
      actions.answer(picked === question.a, Math.min(Date.now() - shownAt.current, MAX_ANSWER_MS));
    }
  };
  const next = () => {
    commit();
    actions.next();
    window.scrollTo(0, 0);
  };
  const handIn = () => {
    commit();
    actions.finishSession();
    window.scrollTo(0, 0);
  };

  return (
    <>
      <section className="question">
        <p className="eyebrow">{t.quiz.question(question.n)}</p>
        <p className="question-text">{text.q}</p>
      </section>

      <div className="options">
        {order.map((option, pos) => (
          <button
            key={option}
            type="button"
            className={`opt${option === picked ? " opt--picked" : ""}`}
            aria-pressed={option === picked}
            onClick={() => {
              haptic.tap();
              setPicked(option);
            }}
          >
            <span className="opt-letter">{LETTERS[pos]}</span>
            <span className="opt-body">
              <span>{text.o[option]}</span>
            </span>
          </button>
        ))}
      </div>

      <p className="note note--center">{t.quiz.examHint}</p>

      {confirming ? (
        <div className="card">
          <strong>{t.quiz.handInTitle}</strong>
          <small>{t.quiz.handInText(unanswered)}</small>
          <div className="actions">
            <button type="button" className="btn btn--soft" onClick={() => setConfirming(false)}>
              {t.common.cancel}
            </button>
            <button type="button" className="btn btn--primary" onClick={handIn}>
              {t.common.finish}
            </button>
          </div>
        </div>
      ) : (
        !last && (
          <button type="button" className="btn btn--ghost" onClick={() => setConfirming(true)}>
            {t.quiz.handIn}
          </button>
        )
      )}

      {/* While the hand-in question is open, its own buttons replace the floating one. */}
      {!confirming && (
        <div className="quiz-bottom">
          <button type="button" className="btn btn--primary" onClick={last ? handIn : next}>
            {last ? t.common.finish : picked === null ? t.common.skip : t.common.next}{" "}
            <ArrowRight size={20} />
          </button>
        </div>
      )}
    </>
  );
}

function Result({ session }: { session: Session }) {
  const { t, lang } = useT();
  const { answered, correct } = sessionScore(session);
  const exam = Boolean(session.exam);
  // In an exam every question counts; in study mode only the ones that were answered.
  const total = exam ? session.qids.length : answered;
  const score = percent(correct, total);
  const redo = session.qids.filter((_, i) =>
    exam ? session.results[i] !== 1 : session.results[i] === 0,
  );
  const verdict = t.quiz.verdicts[score >= 90 ? 3 : score >= 70 ? 2 : score >= 50 ? 1 : 0];
  const r = 52;
  const circumference = 2 * Math.PI * r;

  const leave = (path: string) => {
    actions.closeSession();
    navigate(path, { replace: true });
  };

  return (
    <div className="quiz result">
      <svg className="ring" viewBox="0 0 120 120" role="img" aria-label={t.quiz.result(score)}>
        <circle cx="60" cy="60" r={r} className="ring-track" />
        <circle
          cx="60"
          cy="60"
          r={r}
          className="ring-value"
          style={{ "--ring-full": circumference } as CSSProperties}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - score / 100)}
        />
        <text x="60" y="60" textAnchor="middle" dominantBaseline="central">
          {score}%
        </text>
      </svg>
      <h2>{verdict}</h2>
      <p className="muted">{loc(session.title, lang)}</p>

      <div className="tiles">
        <div className="tile">
          <strong>
            {correct}/{total}
          </strong>
          <span>{t.quiz.correct}</span>
        </div>
        <div className="tile">
          <strong>{exam ? total - answered : answered - correct}</strong>
          <span>{exam ? t.quiz.unanswered : t.quiz.mistakes}</span>
        </div>
        <div className="tile">
          <strong>{duration(session.ms, lang)}</strong>
          <span>{t.quiz.time}</span>
        </div>
      </div>

      <div className="stack">
        {redo.length > 0 && (
          <button
            type="button"
            className="btn btn--primary"
            onClick={() =>
              actions.startSession(
                "mistakes",
                both((d) => d.session.mistakes),
                redo,
              )
            }
          >
            {t.quiz.redoMistakes(t.n.questions(redo.length))}
          </button>
        )}
        <button
          type="button"
          className={`btn ${redo.length > 0 ? "btn--soft" : "btn--primary"}`}
          onClick={() => leave(exam ? "/krok" : "/subjects")}
        >
          {exam ? t.quiz.toKrok : t.quiz.toSubjects}
        </button>
        <button type="button" className="btn btn--ghost" onClick={() => leave("/")}>
          {t.quiz.toHome}
        </button>
      </div>
    </div>
  );
}
