import { ArrowRight, BookOpenCheck, CheckCircle2 } from "lucide-react";
import { LessonView } from "../components/LessonView";
import { ErrorState, Header, Loading } from "../components/ui";
import { loadTopic, mediaUrl } from "../lib/data";
import { useT } from "../lib/i18n";
import { hasRead } from "../lib/lesson";
import { type State, topicRun } from "../lib/progress";
import { navigate } from "../lib/router";
import { actions } from "../lib/store";
import { loc, type SubjectMeta, type TopicMeta, topicQids } from "../lib/types";
import { useAsync } from "../lib/useAsync";

/** A topic's lesson, written in the admin; its test opens once the lesson is read. */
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
  const read = hasRead(state, subject.id, topic.id);
  const lesson = data.data?.lesson;

  const startTest = () => {
    actions.markRead(subject.id, topic.id);
    actions.startSession("topic", topic.title, topicRun(state, topicQids(subject.id, topic)));
    navigate("/quiz");
  };

  return (
    <>
      <Header title={loc(subject.name, lang)} parent={`/subjects/${subject.id}`} />

      <section className="hero lesson-hero">
        <p className="eyebrow">{t.lesson.label}</p>
        <h3>{loc(topic.title, lang)}</h3>
        <p>{read ? t.lesson.readAgain : t.lesson.intro}</p>
        {read && (
          <button type="button" className="btn btn--ghost" onClick={startTest}>
            {t.lesson.toTest} <ArrowRight size={20} />
          </button>
        )}
      </section>

      {data.error ? (
        <ErrorState onRetry={data.reload} />
      ) : !data.data ? (
        <Loading />
      ) : (
        <>
          {lesson && (
            <article className="card lesson-card">
              <LessonView text={loc(lesson, lang)} mediaUrl={mediaUrl} />
            </article>
          )}
          <section className="card">
            <span className="card-head">
              <span className="row-icon">
                {read ? <CheckCircle2 size={20} /> : <BookOpenCheck size={20} />}
              </span>
              <strong>{read ? t.lesson.readTitle : t.lesson.doneTitle}</strong>
            </span>
            <small>{t.lesson.doneText(t.n.questions(topic.ns.length))}</small>
            <button type="button" className="btn btn--primary" onClick={startTest}>
              {read ? t.lesson.toTest : t.lesson.done} <ArrowRight size={20} />
            </button>
          </section>
        </>
      )}
    </>
  );
}
