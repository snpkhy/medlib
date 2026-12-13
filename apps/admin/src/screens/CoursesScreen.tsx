import { COURSES, type Course, canEdit, type SubjectMeta } from "@medlib/shared";
import { useState } from "react";
import { Back, ErrorBox, PageHead, Section, useSubmit } from "../components";
import { addCourse, removeCourse, subjectsOffCourse, subjectsOnCourse } from "../lib/courses";
import { useMe } from "../lib/me";
import { hrefOf } from "../lib/router";
import { nameOf, t } from "../lib/texts";
import type { ScreenProps } from "./types";

export function CoursesScreen({ api, catalog, reload }: ScreenProps) {
  const me = useMe();
  const { status, run } = useSubmit();

  if (!canEdit(me.role)) {
    return (
      <>
        <Back to={{ name: "home" }} />
        <p className="muted">{t.forbidden}</p>
      </>
    );
  }

  async function save(subject: SubjectMeta, courses: Course[]) {
    const target = { kind: "courses", subjectId: subject.id } as const;
    if (await run(() => api.save(target, { courses }))) await reload();
  }

  const busy = status.kind === "busy";
  return (
    <>
      <PageHead title={t.courses} sub={t.coursesIntro} />
      {status.kind === "error" && <ErrorBox error={status.error} />}
      {COURSES.map((course) => (
        <CourseSection
          key={course}
          course={course}
          on={subjectsOnCourse(catalog, course)}
          off={subjectsOffCourse(catalog, course)}
          busy={busy}
          onAdd={(s) => save(s, addCourse(s.courses, course))}
          onRemove={(s) => save(s, removeCourse(s.courses, course))}
        />
      ))}
    </>
  );
}

function CourseSection({
  course,
  on,
  off,
  busy,
  onAdd,
  onRemove,
}: {
  course: Course;
  on: SubjectMeta[];
  off: SubjectMeta[];
  busy: boolean;
  onAdd: (subject: SubjectMeta) => Promise<void>;
  onRemove: (subject: SubjectMeta) => Promise<void>;
}) {
  const [picked, setPicked] = useState("");
  const toAdd = off.find((s) => s.id === picked);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!toAdd) return;
    await onAdd(toAdd);
    setPicked("");
  }

  return (
    <Section title={t.courseTitle(course)}>
      {on.length === 0 ? (
        <p className="muted">{t.noSubjectsOnCourse}</p>
      ) : (
        <div>
          {on.map((subject) => (
            <div key={subject.id} className="users-row">
              <a className="who" href={hrefOf({ name: "subject", subjectId: subject.id })}>
                {nameOf(subject.name)}
              </a>
              <button
                type="button"
                className="danger small"
                disabled={busy}
                aria-label={t.removeFromCourseLabel(nameOf(subject.name), course)}
                onClick={() => void onRemove(subject)}
              >
                {t.removeFromCourse}
              </button>
            </div>
          ))}
        </div>
      )}
      {off.length === 0 ? (
        <p className="muted">{t.allSubjectsOnCourse}</p>
      ) : (
        <form className="add-user" onSubmit={add}>
          <select
            aria-label={t.subjectToAdd(course)}
            value={picked}
            onChange={(e) => setPicked(e.target.value)}
          >
            <option value="">{t.pickSubject}</option>
            {off.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {nameOf(subject.name)}
              </option>
            ))}
          </select>
          <button type="submit" disabled={busy || !toAdd}>
            {t.add}
          </button>
        </form>
      )}
    </Section>
  );
}
