import { User } from "lucide-react";
import { useState } from "react";
import { Header, SectionLabel, Segmented } from "../components/ui";
import { hasCourses } from "../lib/course";
import { duration, percent } from "../lib/format";
import { useT } from "../lib/i18n";
import { type State, streak, tally, totals } from "../lib/progress";
import { actions, progressSynced } from "../lib/store";
import { inTelegram, tgUser } from "../lib/tg";
import { resolveTheme } from "../lib/theme";
import { type Catalog, COURSES, subjectQids } from "../lib/types";

export function Profile({ catalog, state }: { catalog: Catalog; state: State }) {
  const { t, lang } = useT();
  const [confirmReset, setConfirmReset] = useState(false);
  const user = tgUser();
  const name = user ? [user.first_name, user.last_name].filter(Boolean).join(" ") : t.profile.guest;
  const all = tally(state, catalog.subjects.flatMap(subjectQids));
  const sum = totals(state);
  const days = streak(state, Date.now());

  return (
    <>
      <Header title={t.profile.title} icon={<User size={22} />} />

      <section className="hero profile">
        <span className="avatar">{name.slice(0, 1).toUpperCase()}</span>
        <div>
          <h3>{name}</h3>
          <p>
            {progressSynced
              ? t.profile.syncedNote
              : inTelegram
                ? t.profile.telegramNote
                : t.profile.guestNote}
          </p>
        </div>
      </section>
      {!progressSynced && <p className="note">{t.profile.loginSoon}</p>}

      <SectionLabel>{t.profile.stats}</SectionLabel>
      <div className="tiles tiles--2">
        <div className="tile">
          <strong>
            {all.answered}/{all.total}
          </strong>
          <span>{t.profile.done}</span>
        </div>
        <div className="tile">
          <strong>{sum.answers > 0 ? `${percent(sum.correct, sum.answers)}%` : "—"}</strong>
          <span>{t.profile.accuracy}</span>
        </div>
        <div className="tile">
          <strong>{duration(sum.ms, lang)}</strong>
          <span>{t.profile.time}</span>
        </div>
        <div className="tile">
          <strong>{days}</strong>
          <span>{t.n.daysInRow(days)}</span>
        </div>
      </div>

      {hasCourses(catalog) && (
        <>
          <SectionLabel>{t.course.label}</SectionLabel>
          <Segmented
            label={t.course.label}
            value={state.course ?? 0}
            onChange={(value) => actions.chooseCourse(value || null)}
            options={[
              ...COURSES.map((n) => ({ value: n, label: String(n) })),
              { value: 0 as const, label: t.course.any },
            ]}
          />
        </>
      )}

      <SectionLabel>{t.profile.language}</SectionLabel>
      <Segmented
        label={t.profile.language}
        value={lang}
        onChange={actions.setLang}
        options={[
          { value: "uk", label: "Українська" },
          { value: "en", label: "English" },
        ]}
      />

      <SectionLabel>{t.profile.theme}</SectionLabel>
      <Segmented
        label={t.profile.theme}
        value={resolveTheme(state.theme)}
        onChange={actions.setTheme}
        options={[
          { value: "light", label: t.profile.light },
          { value: "dark", label: t.profile.dark },
        ]}
      />

      <SectionLabel>{t.profile.data}</SectionLabel>
      {confirmReset ? (
        <div className="card">
          <strong>{t.profile.resetTitle}</strong>
          <small>{t.profile.resetText}</small>
          <div className="actions">
            <button type="button" className="btn btn--soft" onClick={() => setConfirmReset(false)}>
              {t.common.cancel}
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                actions.resetProgress();
                setConfirmReset(false);
              }}
            >
              {t.profile.resetDo}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn--soft" onClick={() => setConfirmReset(true)}>
          {t.profile.reset}
        </button>
      )}
    </>
  );
}
