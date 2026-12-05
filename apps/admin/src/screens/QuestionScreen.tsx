import type { Question, TopicMeta } from "@medlib/shared";
import { useState } from "react";
import { Back, ErrorBox, Field, FormFooter, Loading, NotFound, useSubmit } from "../components";
import {
  addOption,
  nextQuestionNumber,
  type OptionForm,
  questionBody,
  questionForm,
  removeOption,
} from "../lib/forms";
import { navigate } from "../lib/router";
import { nameOf, t } from "../lib/texts";
import { useAsync } from "../lib/useAsync";
import type { ScreenProps } from "./types";

interface Props extends ScreenProps {
  subjectId: string;
  topicId: string;
  n: string | null;
}

export function QuestionScreen({ api, catalog, reload, subjectId, topicId, n }: Props) {
  const topic = catalog.subjects
    .find((s) => s.id === subjectId)
    ?.topics.find((x) => x.id === topicId);
  const back = { name: "topic", subjectId, topicId } as const;
  const data = useAsync(`${subjectId}/${topicId}/${n ?? "+"}`, () =>
    n === null ? Promise.resolve(null) : api.topic(subjectId, topicId),
  );

  if (!topic) return <NotFound back={{ name: "home" }} />;
  if (n === null) {
    return (
      <Editor
        api={api}
        catalog={catalog}
        reload={reload}
        subjectId={subjectId}
        topic={topic}
        question={undefined}
      />
    );
  }
  if (data.error) {
    return (
      <>
        <Back to={back} label={nameOf(topic.title)} />
        <ErrorBox error={data.error} onRetry={data.reload} />
      </>
    );
  }
  if (!data.data) return <Loading />;
  const question = data.data.questions.find((q) => q.n === n);
  if (!question) return <NotFound back={back} />;
  return (
    <Editor
      key={n}
      api={api}
      catalog={catalog}
      reload={reload}
      subjectId={subjectId}
      topic={topic}
      question={question}
    />
  );
}

interface EditorProps extends ScreenProps {
  subjectId: string;
  topic: TopicMeta;
  question: Question | undefined;
}

function Editor({ api, reload, subjectId, topic, question }: EditorProps) {
  const [form, setForm] = useState(() => questionForm(question, nextQuestionNumber(topic.ns)));
  const { status, run, fail } = useSubmit();
  const isNew = question === undefined;
  const back = { name: "topic", subjectId, topicId: topic.id } as const;

  const setOption = (index: number, patch: Partial<OptionForm>) =>
    setForm({
      ...form,
      options: form.options.map((o, i) => (i === index ? { ...o, ...patch } : o)),
    });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const parsed = questionBody(form, isNew ? topic.ns : undefined);
    if (!parsed.ok) return fail(new Error(parsed.error));
    const { id, body } = parsed.value;
    const target = { kind: "questions", subjectId, topicId: topic.id, n: id } as const;
    if (await run(() => api.save(target, body))) {
      await reload();
      if (isNew) navigate(back);
    }
  }

  async function remove() {
    if (!question) return;
    if (!window.confirm(t.confirmDeleteQuestion(question.n))) return;
    const target = { kind: "questions", subjectId, topicId: topic.id, n: question.n } as const;
    if (await run(() => api.remove(target))) {
      await reload();
      navigate(back);
    }
  }

  return (
    <>
      <Back to={back} label={nameOf(topic.title)} />
      <form className="card" onSubmit={save}>
        <h1>{isNew ? t.newQuestion : `${t.question} ${question.n}`}</h1>
        <Field
          label={t.qNumber}
          value={form.n}
          disabled={!isNew}
          hint={isNew ? t.idHint : t.idFixed}
          required
          onChange={(value) => setForm({ ...form, n: value })}
        />
        <Field
          label={t.qText}
          value={form.q}
          multiline
          required
          onChange={(q) => setForm({ ...form, q })}
        />
        <label className="check">
          <input
            type="checkbox"
            checked={form.withEn}
            onChange={(e) => setForm({ ...form, withEn: e.target.checked })}
          />
          {t.withEn}
        </label>
        {form.withEn && (
          <Field
            label={t.enQ}
            value={form.enQ}
            multiline
            required
            onChange={(enQ) => setForm({ ...form, enQ })}
          />
        )}

        <fieldset className="options">
          <legend>{t.options}</legend>
          {form.options.map((option, i) => (
            // Options have no id of their own; their place in the list is what the API stores.
            // biome-ignore lint/suspicious/noArrayIndexKey: the index is the option's identity
            <div key={i} className={i === form.a ? "option correct" : "option"}>
              <div className="option-head">
                <label className="check">
                  <input
                    type="radio"
                    name="correct"
                    checked={i === form.a}
                    onChange={() => setForm({ ...form, a: i })}
                  />
                  {String.fromCharCode(65 + i)} · {t.correct}
                </label>
                {form.options.length > 2 && (
                  <button
                    type="button"
                    className="ghost small"
                    aria-label={`${t.removeOption} ${String.fromCharCode(65 + i)}`}
                    onClick={() => setForm(removeOption(form, i))}
                  >
                    ✕
                  </button>
                )}
              </div>
              <Field
                label={t.optionText}
                value={option.text}
                required
                onChange={(text) => setOption(i, { text })}
              />
              <Field
                label={t.optionWhy}
                value={option.why}
                multiline
                onChange={(why) => setOption(i, { why })}
              />
              {form.withEn && (
                <>
                  <Field
                    label={t.enOption}
                    value={option.enText}
                    required
                    onChange={(enText) => setOption(i, { enText })}
                  />
                  <Field
                    label={t.enWhy}
                    value={option.enWhy}
                    multiline
                    onChange={(enWhy) => setOption(i, { enWhy })}
                  />
                </>
              )}
            </div>
          ))}
          <button type="button" className="ghost" onClick={() => setForm(addOption(form))}>
            + {t.addOption}
          </button>
        </fieldset>
        <FormFooter status={status} onDelete={isNew ? undefined : remove} />
      </form>
    </>
  );
}
