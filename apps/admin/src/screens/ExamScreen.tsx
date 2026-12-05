import type { ExamMeta } from "@medlib/shared";
import { useState } from "react";
import { Back, Field, FormFooter, NotFound, useSubmit } from "../components";
import { examBody, examForm, toggle } from "../lib/forms";
import { navigate } from "../lib/router";
import { nameOf, t } from "../lib/texts";
import type { ScreenProps } from "./types";

export function ExamScreen({
  api,
  catalog,
  reload,
  examId,
}: ScreenProps & { examId: string | null }) {
  const exam = catalog.exams.find((e) => e.id === examId);
  if (examId !== null && !exam) return <NotFound back={{ name: "home" }} />;
  return (
    <>
      <Back to={{ name: "home" }} />
      <ExamEditor key={examId ?? "+"} api={api} catalog={catalog} reload={reload} exam={exam} />
    </>
  );
}

function ExamEditor({ api, catalog, reload, exam }: ScreenProps & { exam: ExamMeta | undefined }) {
  const [form, setForm] = useState(() => examForm(exam));
  const { status, run, fail } = useSubmit();
  const isNew = exam === undefined;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const parsed = examBody(form, isNew ? catalog.exams.map((x) => x.id) : undefined);
    if (!parsed.ok) return fail(new Error(parsed.error));
    const { id, body } = parsed.value;
    if (await run(() => api.save({ kind: "exams", examId: id }, body))) {
      await reload();
      if (isNew) navigate({ name: "exam", examId: id });
    }
  }

  async function remove() {
    if (!exam) return;
    if (!window.confirm(t.confirmDeleteExam(nameOf(exam.name)))) return;
    if (await run(() => api.remove({ kind: "exams", examId: exam.id }))) {
      await reload();
      navigate({ name: "home" });
    }
  }

  return (
    <form className="card" onSubmit={save}>
      <h1>{isNew ? t.newExam : nameOf(exam.name)}</h1>
      <Field
        label={t.id}
        value={form.id}
        disabled={!isNew}
        hint={isNew ? t.idHint : t.idFixed}
        required
        onChange={(id) => setForm({ ...form, id })}
      />
      <Field
        label={t.nameUk}
        value={form.nameUk}
        required
        onChange={(nameUk) => setForm({ ...form, nameUk })}
      />
      <Field
        label={t.nameEn}
        value={form.nameEn}
        onChange={(nameEn) => setForm({ ...form, nameEn })}
      />
      <fieldset className="subjects">
        <legend>{t.examSubjects}</legend>
        {catalog.subjects.map((s) => (
          <label key={s.id} className="check">
            <input
              type="checkbox"
              checked={form.subjects.includes(s.id)}
              onChange={() => setForm({ ...form, subjects: toggle(form.subjects, s.id) })}
            />
            {nameOf(s.name)}
          </label>
        ))}
      </fieldset>
      <FormFooter status={status} onDelete={isNew ? undefined : remove} />
    </form>
  );
}
