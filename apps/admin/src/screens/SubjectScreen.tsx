import { canEdit, type SubjectMeta } from "@medlib/shared";
import { useState } from "react";
import {
  AddLink,
  Back,
  Field,
  FormFooter,
  ItemList,
  NotFound,
  Section,
  useSubmit,
} from "../components";
import { examsUsing, subjectBody, subjectForm } from "../lib/forms";
import { useMe } from "../lib/me";
import { hrefOf, navigate } from "../lib/router";
import { nameOf, t } from "../lib/texts";
import type { ScreenProps } from "./types";

export function SubjectScreen({
  api,
  catalog,
  reload,
  subjectId,
}: ScreenProps & { subjectId: string | null }) {
  const subject = catalog.subjects.find((s) => s.id === subjectId);
  if (subjectId !== null && !subject) return <NotFound back={{ name: "home" }} />;
  return (
    <>
      <Back to={{ name: "home" }} label={t.subjects} />
      <SubjectEditor
        key={subjectId ?? "+"}
        api={api}
        catalog={catalog}
        reload={reload}
        subject={subject}
      />
      {subject && <SubjectCourses subject={subject} />}
      {subject && (
        <Section
          title={t.topics}
          action={
            <AddLink
              to={{ name: "topic", subjectId: subject.id, topicId: null }}
              label={t.newTopic}
            />
          }
        >
          <ItemList
            items={subject.topics.map((topic) => ({
              key: topic.id,
              to: { name: "topic", subjectId: subject.id, topicId: topic.id },
              lead: topic.num || "·",
              title: nameOf(topic.title),
              meta: t.questionCount(topic.ns.length),
            }))}
          />
        </Section>
      )}
    </>
  );
}

function SubjectCourses({ subject }: { subject: SubjectMeta }) {
  const edit = canEdit(useMe().role);
  return (
    <Section
      title={t.courses}
      action={
        edit && (
          <a className="button small" href={hrefOf({ name: "courses" })}>
            {t.editCourses}
          </a>
        )
      }
    >
      <p className="muted">{t.subjectCourses(subject.courses ?? [])}</p>
    </Section>
  );
}

function SubjectEditor({
  api,
  catalog,
  reload,
  subject,
}: ScreenProps & { subject: SubjectMeta | undefined }) {
  const [form, setForm] = useState(() => subjectForm(subject));
  const { status, run, fail } = useSubmit();
  const isNew = subject === undefined;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const parsed = subjectBody(form, isNew ? catalog.subjects.map((s) => s.id) : undefined);
    if (!parsed.ok) return fail(new Error(parsed.error));
    const { id, body } = parsed.value;
    if (await run(() => api.save({ kind: "subjects", subjectId: id }, body))) {
      await reload();
      if (isNew) navigate({ name: "subject", subjectId: id });
    }
  }

  async function remove() {
    if (!subject) return;
    const exams = examsUsing(catalog, subject.id);
    if (exams.length > 0) {
      return fail(new Error(t.usedByExams(exams.map((x) => nameOf(x.name)).join(", "))));
    }
    if (!window.confirm(t.confirmDeleteSubject(nameOf(subject.name), subject.topics.length)))
      return;
    if (await run(() => api.remove({ kind: "subjects", subjectId: subject.id }))) {
      await reload();
      navigate({ name: "home" });
    }
  }

  return (
    <form className="card" onSubmit={save}>
      <h1>{isNew ? t.newSubject : nameOf(subject.name)}</h1>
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
      <FormFooter status={status} onDelete={isNew ? undefined : remove} />
    </form>
  );
}
