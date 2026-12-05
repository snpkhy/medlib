/**
 * Editing a lesson in a plain text box: the toolbar buttons turn into Markdown around the
 * selection (see packages/shared/src/lesson.ts for the syntax the app understands).
 */

/** The text after an edit and the selection to put back. */
export interface Edit {
  text: string;
  start: number;
  end: number;
}

export type Format =
  | "bold"
  | "italic"
  | "heading"
  | "subheading"
  | "list"
  | "numbered"
  | "note"
  | "link";

const WRAP: Partial<Record<Format, string>> = { bold: "**", italic: "*" };
const PREFIX: Partial<Record<Format, string>> = {
  heading: "# ",
  subheading: "## ",
  list: "- ",
  note: "> ",
};
/** Any line prefix the toolbar adds, so a new one replaces the old one. */
const ANY_PREFIX = /^(#{1,2} |[-*] |\d+[.)] |> )/;

function lineBounds(text: string, start: number, end: number): [number, number] {
  const from = text.lastIndexOf("\n", start - 1) + 1;
  const next = text.indexOf("\n", end > start && text[end - 1] === "\n" ? end - 1 : end);
  return [from, next === -1 ? text.length : next];
}

/**
 * Applies a toolbar format to the selection [start, end). An empty selection gets `placeholder`
 * so the editor sees where to type. A line format already on every line is taken off again.
 */
export function applyFormat(
  text: string,
  start: number,
  end: number,
  format: Format,
  placeholder: string,
): Edit {
  const wrap = WRAP[format];
  if (wrap || format === "link") {
    const inner = text.slice(start, end) || placeholder;
    const open = format === "link" ? "[" : (wrap ?? "");
    const close = format === "link" ? "](https://)" : (wrap ?? "");
    const next = text.slice(0, start) + open + inner + close + text.slice(end);
    if (format === "link") {
      // Select "https://" so the editor can paste the address over it.
      const url = start + open.length + inner.length + 2;
      return { text: next, start: url, end: url + "https://".length };
    }
    return { text: next, start: start + open.length, end: start + open.length + inner.length };
  }

  const [from, to] = lineBounds(text, start, end);
  const lines = text.slice(from, to).split("\n");
  const prefixOf = (i: number) => (format === "numbered" ? `${i + 1}. ` : (PREFIX[format] ?? ""));
  const has = (line: string, i: number) =>
    format === "numbered" ? /^\d+[.)] /.test(line) : line.startsWith(prefixOf(i));
  const filled = lines.map((line, i) => [line, i] as const).filter(([line]) => line.trim() !== "");
  const off = filled.length > 0 && filled.every(([line, i]) => has(line, i));
  const changed = lines.map((line, i) => {
    if (line.trim() === "" && lines.length > 1) return line;
    const bare = line.replace(ANY_PREFIX, "");
    if (off) return bare;
    return prefixOf(i) + (bare || (lines.length === 1 ? placeholder : ""));
  });
  const block = changed.join("\n");
  return {
    text: text.slice(0, from) + block + text.slice(to),
    start: from,
    end: from + block.length,
  };
}

/** Puts an image on a line of its own at the cursor, with blank lines around it. */
export function insertImage(text: string, at: number, key: string, caption: string): Edit {
  const before = text.slice(0, at);
  const after = text.slice(at);
  const line = `![${caption.replace(/[[\]\n]/g, " ").trim()}](media/${key})`;
  const lead =
    before === "" ? "" : before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  const trail =
    after === "" ? "\n" : after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n";
  const next = before + lead + line + trail + after;
  const cursor = before.length + lead.length + line.length + trail.length;
  return { text: next, start: cursor, end: cursor };
}
