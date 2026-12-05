import {
  canEdit,
  isMediaType,
  type LocalText,
  MEDIA_MAX_BYTES,
  MEDIA_TYPES,
  type TopicMeta,
} from "@medlib/shared";
import {
  Bold,
  Heading1,
  Heading2,
  ImagePlus,
  Italic,
  Link,
  List,
  ListOrdered,
  type LucideIcon,
  MessageSquareWarning,
} from "lucide-react";
import { useRef, useState } from "react";
import { ErrorBox, FormFooter, Loading, Section, useSubmit } from "../components";
import { LessonView } from "../LessonView";
import { mediaPath } from "../lib/api";
import { applyFormat, type Edit, type Format, insertImage } from "../lib/lesson";
import { useMe } from "../lib/me";
import { t } from "../lib/texts";
import { useAsync } from "../lib/useAsync";
import type { ScreenProps } from "./types";

type Lang = "uk" | "en";

const TOOLS: [Format, LucideIcon][] = [
  ["heading", Heading1],
  ["subheading", Heading2],
  ["bold", Bold],
  ["italic", Italic],
  ["list", List],
  ["numbered", ListOrdered],
  ["note", MessageSquareWarning],
  ["link", Link],
];

const ACCEPT = Object.keys(MEDIA_TYPES).join(",");

interface Props extends ScreenProps {
  subjectId: string;
  topic: TopicMeta;
}

/** The lesson of a topic: written here, read on the website before the topic's test. */
export function LessonEditor(props: Props) {
  const { api, subjectId, topic } = props;
  const data = useAsync(`lesson:${subjectId}/${topic.id}`, () => api.topic(subjectId, topic.id));
  return (
    <Section title={t.lesson}>
      <p className="muted lesson-intro">{t.lessonIntro}</p>
      {data.error ? (
        <ErrorBox error={data.error} onRetry={data.reload} />
      ) : !data.data ? (
        <Loading />
      ) : (
        <Editor {...props} saved={data.data.lesson ?? null} />
      )}
    </Section>
  );
}

function Editor({ api, reload, subjectId, topic, saved }: Props & { saved: LocalText | null }) {
  const me = useMe();
  const editable = canEdit(me.role);
  const [texts, setTexts] = useState<Record<Lang, string>>({
    uk: saved?.uk ?? "",
    en: saved?.en ?? "",
  });
  const [exists, setExists] = useState(saved !== null);
  const [lang, setLang] = useState<Lang>("uk");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<unknown>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const { status, run, fail } = useSubmit();
  const target = { kind: "lessons", subjectId, topicId: topic.id } as const;
  const text = texts[lang];

  function apply(edit: Edit) {
    setTexts((all) => ({ ...all, [lang]: edit.text }));
    // Put the selection back after React has written the new text into the box.
    requestAnimationFrame(() => {
      box.current?.focus();
      box.current?.setSelectionRange(edit.start, edit.end);
    });
  }

  function format(kind: Format) {
    const el = box.current;
    if (!el) return;
    apply(applyFormat(text, el.selectionStart, el.selectionEnd, kind, t.lessonPlaceholders[kind]));
  }

  async function upload(picked: File | undefined) {
    if (file.current) file.current.value = "";
    if (!picked) return;
    setUploadError(null);
    if (!isMediaType(picked.type)) return setUploadError(new Error(t.lessonImageType));
    if (picked.size > MEDIA_MAX_BYTES) return setUploadError(new Error(t.lessonImageTooBig));
    const at = box.current?.selectionStart ?? text.length;
    setUploading(true);
    try {
      const key = await api.upload(picked);
      apply(insertImage(text, at, key, ""));
    } catch (error) {
      setUploadError(error);
    } finally {
      setUploading(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (texts.uk.trim() === "") return fail(new Error(t.lessonUkRequired));
    const body = texts.en.trim() ? { uk: texts.uk, en: texts.en } : { uk: texts.uk };
    if (await run(() => api.save(target, body))) {
      setExists(true);
      await reload();
    }
  }

  async function remove() {
    if (!window.confirm(t.confirmDeleteLesson)) return;
    if (await run(() => api.remove(target))) {
      setExists(false);
      setTexts({ uk: "", en: "" });
      await reload();
    }
  }

  return (
    <form className="card lesson-editor" onSubmit={save}>
      {/* biome-ignore lint/a11y/useSemanticElements: a pair of toggle buttons, not a form field */}
      <div className="lesson-langs" role="group" aria-label={t.lesson}>
        {(["uk", "en"] as const).map((l) => (
          <button
            key={l}
            type="button"
            className="ghost small"
            aria-pressed={lang === l}
            onClick={() => setLang(l)}
          >
            {t.lessonLangs[l]}
          </button>
        ))}
      </div>
      {lang === "en" && <p className="muted small-note">{t.lessonEnHint}</p>}

      <div className="lesson-panes">
        <div className="lesson-pane">
          {editable && (
            <div className="lesson-tools">
              {TOOLS.map(([kind, Icon]) => (
                <button
                  key={kind}
                  type="button"
                  className="icon-btn"
                  title={t.lessonFormats[kind]}
                  aria-label={t.lessonFormats[kind]}
                  onClick={() => format(kind)}
                >
                  <Icon size={18} aria-hidden="true" />
                </button>
              ))}
              <button
                type="button"
                className="icon-btn"
                title={t.lessonImage}
                aria-label={t.lessonImage}
                disabled={uploading}
                onClick={() => file.current?.click()}
              >
                <ImagePlus size={18} aria-hidden="true" />
              </button>
              <input
                ref={file}
                type="file"
                accept={ACCEPT}
                hidden
                onChange={(e) => void upload(e.target.files?.[0])}
              />
            </div>
          )}
          <label className="sr-only" htmlFor={`lesson-${lang}`}>
            {t.lessonEdit}: {t.lessonLangs[lang]}
          </label>
          <textarea
            id={`lesson-${lang}`}
            ref={box}
            className="lesson-box"
            value={text}
            readOnly={!editable}
            placeholder={t.lessonPlaceholder}
            onChange={(e) => setTexts((all) => ({ ...all, [lang]: e.target.value }))}
          />
          {uploading && (
            <p className="muted" role="status">
              {t.lessonUploading}
            </p>
          )}
          {uploadError ? <ErrorBox error={uploadError} /> : null}
          <details className="lesson-help">
            <summary>{t.lessonHelp}</summary>
            <ul>
              {t.lessonHelpLines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </details>
        </div>
        <div className="lesson-pane">
          <p className="lesson-pane-title">{t.lessonPreview}</p>
          <div className="lesson-preview">
            {text.trim() ? (
              <LessonView text={text} mediaUrl={mediaPath} />
            ) : (
              <p className="muted">{t.lessonEmpty}</p>
            )}
          </div>
        </div>
      </div>
      <FormFooter status={status} onDelete={exists ? remove : undefined} />
    </form>
  );
}
