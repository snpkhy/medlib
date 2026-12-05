import type { TopicMeta } from "@medlib/shared";
import { useState } from "react";
import {
  AddLink,
  Back,
  ErrorBox,
  Field,
  FormFooter,
  ItemList,
  Loading,
  NotFound,
  Section,
  useSubmit,
} from "../components";
import { topicBody, topicForm } from "../lib/forms";
import { navigate } from "../lib/router";
import { nameOf, t } from "../lib/texts";
import { useAsync } from "../lib/useAsync";
import { LessonEditor } from "./LessonEditor";
import type { ScreenProps } from "./types";

interface Props extends ScreenProps {
  subjectId: string;
  topicId: string | null;
}

export function TopicScreen({ api, catalog, reload, subjectId, topicId }: Props) {
  const subject = catalog.subjects.find((s) => s.id === subjectId);
  const topic = subject?.topics.find((x) => x.id === topicId);
  if (!subject || (topicId !== null && !topic)) {
    return <NotFound back={subject ? { name: "subject", subjectId } : { name: "home" }} />;
  }
  return (
    <>
      <Back to={{ name: "subject", subjectId }} label={nameOf(subject.name)} />
      <TopicEditor
        key={topicId ?? "+"}
        api={api}
        catalog={catalog}
        reload={reload}
        subjectId={subjectId}
        topic={topic}
        taken={subject.topics.map((x) => x.id)}
      />
      {topic && (
        <LessonEditor
          key={topic.id}
          api={api}
          catalog={catalog}
          reload={reload}
          subjectId={subjectId}
          topic={topic}
        />
      )}
      {topic && <QuestionList api={api} subjectId={subjectId} topic={topic} />}
    </>
  );
}

interface EditorProps extends ScreenProps {
  subjectId: string;
  topic: TopicMeta | undefined;
  taken: string[];
}

function TopicEditor({ api, reload, subjectId, topic, taken }: EditorProps) {
  const [form, setForm] = useState(() => topicForm(topic));
  const { status, run, fail } = useSubmit();
  const isNew = topic === undefined;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const parsed = topicBody(form, isNew ? taken : undefined);
    if (!parsed.ok) return fail(new Error(parsed.error));
    const { id, body } = parsed.value;
    if (await run(() => api.save({ kind: "topics", subjectId, topicId: id }, body))) {
      await reload();
      if (isNew) navigate({ name: "topic", subjectId, topicId: id });
    }
  }

  async function remove() {
    if (!topic) return;
    if (!window.confirm(t.confirmDeleteTopic(nameOf(topic.title), topic.ns.length))) return;
    if (await run(() => api.remove({ kind: "topics", subjectId, topicId: topic.id }))) {
      await reload();
      navigate({ name: "subject", subjectId });
    }
  }

  return (
    <form className="card" onSubmit={save}>
      <h1>{isNew ? t.newTopic : nameOf(topic.title)}</h1>
      <Field
        label={t.id}
        value={form.id}
        disabled={!isNew}
        hint={isNew ? t.idHint : t.idFixed}
        required
        onChange={(id) => setForm({ ...form, id })}
      />
      <Field label={t.num} value={form.num} onChange={(num) => setForm({ ...form, num })} />
      <Field
        label={t.titleUk}
        value={form.titleUk}
        required
        onChange={(titleUk) => setForm({ ...form, titleUk })}
      />
      <Field
        label={t.titleEn}
        value={form.titleEn}
        onChange={(titleEn) => setForm({ ...form, titleEn })}
      />
      <FormFooter status={status} onDelete={isNew ? undefined : remove} />
    </form>
  );
}

function QuestionList({
  api,
  subjectId,
  topic,
}: {
  api: ScreenProps["api"];
  subjectId: string;
  topic: TopicMeta;
}) {
  // Keyed by the question numbers too, so the list refreshes after a question is added or removed.
  const data = useAsync(`${subjectId}/${topic.id}/${topic.ns.join(",")}`, () =>
    api.topic(subjectId, topic.id),
  );
  return (
    <Section
      title={t.questions}
      action={
        <AddLink
          to={{ name: "question", subjectId, topicId: topic.id, n: null }}
          label={t.newQuestion}
        />
      }
    >
      {data.error ? (
        <ErrorBox error={data.error} onRetry={data.reload} />
      ) : !data.data ? (
        <Loading />
      ) : (
        <ItemList
          items={data.data.questions.map((q) => ({
            key: q.n,
            to: { name: "question", subjectId, topicId: topic.id, n: q.n },
            lead: q.n,
            title: q.q,
            meta: q.en ? t.bothLangs : t.ukOnly,
          }))}
        />
      )}
    </Section>
  );
}
