import { ArrowRight, Check, GraduationCap } from "lucide-react";
import { ErrorState, Header, Loading } from "../components/ui";
import { loadTopic } from "../lib/data";
import { useT } from "../lib/i18n";
import { type LessonCard, lessonCards } from "../lib/lesson";
import { type State, topicRun } from "../lib/progress";
import { navigate } from "../lib/router";
import { actions } from "../lib/store";
import { loc, type SubjectMeta, type TopicMeta, topicQids } from "../lib/types";
import { useAsync } from "../lib/useAsync";

/** A topic's questions with the right answers and explanations, read before its test. */
export function Lesson(props: { subject: SubjectMeta | undefined; topicId: string; state: State }) {
  const { t } = useT();
  const topic = props.subject?.topics.find((x) => x.id === props.topicId);
  if (!props.subject || !topic) return <ErrorState text={t.common.notFound} />;
  return <LessonBody subject={props.subject} topic={topic} state={props.state} />;
}

function LessonBody({
  subject,
  topic,
  state,
}: {
  subject: SubjectMeta;
  topic: TopicMeta;
  state: State;
}) {
  const { t, lang } = useT();
  const data = useAsync(`topic:${subject.id}/${topic.id}`, () => loadTopic(subject.id, topic.id));

  const startTest = () => {
    actions.startSession("topic", topic.title, topicRun(state, topicQids(subject.id, topic)));
    navigate("/quiz");
  };

  return (
    <>
      <Header title={loc(subject.name, lang)} parent={`/subjects/${subject.id}`} />

      <section className="hero">
        <p className="eyebrow">{t.lesson.label}</p>
        <h3>{loc(topic.title, lang)}</h3>
        <p>{t.lesson.intro(t.n.questions(topic.ns.length))}</p>
        <button type="button" className="btn btn--ghost" onClick={startTest}>
          {t.lesson.skip} <ArrowRight size={20} />
        </button>
      </section>

      {data.error ? (
        <ErrorState onRetry={data.reload} />
      ) : data.data ? (
        <>
          {lessonCards(data.data, lang).map((card) => (
            <Card key={card.id} card={card} />
          ))}
          <section className="card">
            <span className="card-head">
              <span className="row-icon">
                <GraduationCap size={20} />
              </span>
              <strong>{t.lesson.doneTitle}</strong>
            </span>
            <small>{t.lesson.doneText}</small>
            <button type="button" className="btn btn--primary" onClick={startTest}>
              {t.lesson.start} <ArrowRight size={20} />
            </button>
          </section>
        </>
      ) : (
        <Loading />
      )}
    </>
  );
}

function Card({ card }: { card: LessonCard }) {
  const { t } = useT();
  return (
    <article className="question">
      <p className="eyebrow">{t.quiz.question(card.n)}</p>
      <p className="question-text">{card.question}</p>
      <div className="opt opt--ok">
        <span className="opt-letter">
          <Check size={18} />
        </span>
        <span className="opt-body">
          <span>
            <span className="sr-only">{t.lesson.answer}: </span>
            {card.answer.text}
          </span>
          <small>{card.answer.why}</small>
        </span>
      </div>
      {card.others.length > 0 && (
        <details className="lesson-others">
          <summary>{t.lesson.others(card.others.length)}</summary>
          <div className="options">
            {card.others.map((o) => (
              <div key={o.i} className="opt">
                <span className="opt-body">
                  <span>{o.text}</span>
                  <small>{o.why}</small>
                </span>
              </div>
            ))}
          </div>
        </details>
      )}
    </article>
  );
}
