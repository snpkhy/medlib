import type { Catalog } from "@medlib/shared";
import { AddLink, ItemList, Section } from "../components";
import { t } from "../lib/texts";

export function Home({ catalog }: { catalog: Catalog }) {
  const names = new Map(catalog.subjects.map((s) => [s.id, s.name.uk]));
  return (
    <>
      <Section
        title={t.subjects}
        action={<AddLink to={{ name: "subject", subjectId: null }} label={t.newSubject} />}
      >
        <ItemList
          items={catalog.subjects.map((s) => ({
            key: s.id,
            to: { name: "subject", subjectId: s.id },
            title: s.name.uk,
            meta: `${s.id} · ${t.topicCount(s.topics.length)} · ${t.questionCount(
              s.topics.reduce((sum, topic) => sum + topic.ns.length, 0),
            )}`,
          }))}
        />
      </Section>
      <Section
        title={t.exams}
        action={<AddLink to={{ name: "exam", examId: null }} label={t.newExam} />}
      >
        <ItemList
          items={catalog.exams.map((e) => ({
            key: e.id,
            to: { name: "exam", examId: e.id },
            title: e.name.uk,
            meta: e.subjects.map((id) => names.get(id) ?? id).join(", "),
          }))}
        />
      </Section>
    </>
  );
}
