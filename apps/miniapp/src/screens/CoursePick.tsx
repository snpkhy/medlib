import { GraduationCap } from "lucide-react";
import { Header } from "../components/ui";
import { useT } from "../lib/i18n";
import { actions } from "../lib/store";
import { COURSES } from "../lib/types";

/** The first-run question; the answer can be changed in the profile. */
export function CoursePick() {
  const { t } = useT();
  return (
    <>
      <Header title={t.course.ask} icon={<GraduationCap size={22} />} />
      <p className="note">{t.course.why}</p>
      <div className="tiles">
        {COURSES.map((n) => (
          <button
            key={n}
            type="button"
            className="btn btn--soft"
            onClick={() => actions.chooseCourse(n)}
          >
            {t.course.number(n)}
          </button>
        ))}
      </div>
      <button type="button" className="btn btn--ghost" onClick={actions.skipCourse}>
        {t.common.skip}
      </button>
    </>
  );
}
