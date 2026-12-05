import type { Catalog } from "@medlib/shared";
import { BookOpen, ChevronRight, GraduationCap, Layers, ListChecks } from "lucide-react";
import { AddLink, ItemList, PageHead, Section } from "../components";
import { hrefOf } from "../lib/router";
import { catalogStats } from "../lib/stats";
import { t } from "../lib/texts";

export function Home({ catalog }: { catalog: Catalog }) {
  const names = new Map(catalog.subjects.map((s) => [s.id, s.name.uk]));
  const stats = catalogStats(catalog);
  const tiles = [
    { label: t.subjects, value: stats.subjects, Icon: BookOpen },
    { label: t.topics, value: stats.topics, Icon: Layers },
    { label: t.questions, value: stats.questions, Icon: ListChecks },
    { label: t.examsShort, value: stats.exams, Icon: GraduationCap },
  ];
  return (
    <>
      <PageHead title={t.content} sub={t.contentIntro} />
      <div className="stats">
        {tiles.map(({ label, value, Icon }) => (
          <div key={label} className="stat">
            <span className="stat-icon" aria-hidden="true">
              <Icon size={20} />
            </span>
            <span>
              <strong>{value.toLocaleString("uk-UA")}</strong>
              <small>{label}</small>
            </span>
          </div>
        ))}
      </div>
      <Section
        title={t.subjects}
        action={<AddLink to={{ name: "subject", subjectId: null }} label={t.newSubject} />}
      >
        {catalog.subjects.length === 0 ? (
          <p className="muted">{t.noItems}</p>
        ) : (
          <ul className="subject-grid">
            {catalog.subjects.map((s) => {
              const questions = s.topics.reduce((sum, topic) => sum + topic.ns.length, 0);
              return (
                <li key={s.id}>
                  <a className="subject-card" href={hrefOf({ name: "subject", subjectId: s.id })}>
                    <span className="subject-icon" aria-hidden="true">
                      <BookOpen size={20} />
                    </span>
                    <span className="item-text">
                      <span className="item-title">{s.name.uk}</span>
                      <small className="muted">
                        {t.topicCount(s.topics.length)} · {t.questionCount(questions)}
                      </small>
                      <code>{s.id}</code>
                    </span>
                    <ChevronRight className="chev" size={18} aria-hidden="true" />
                  </a>
                </li>
              );
            })}
          </ul>
        )}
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
