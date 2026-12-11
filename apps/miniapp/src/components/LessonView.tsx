import { type Inline, type LessonBlock, parseLesson } from "@medlib/shared";
import type { ReactNode } from "react";
import { tgOpenLink } from "../lib/tg";

/** Inline text as React elements; never HTML, so a lesson cannot inject markup. */
function inline(nodes: Inline[]): ReactNode[] {
  return nodes.map((node, i) => {
    switch (node.kind) {
      case "text":
        return node.text;
      case "bold":
        // biome-ignore lint/suspicious/noArrayIndexKey: inline parts have no identity of their own
        return <strong key={i}>{inline(node.children)}</strong>;
      case "italic":
        // biome-ignore lint/suspicious/noArrayIndexKey: inline parts have no identity of their own
        return <em key={i}>{inline(node.children)}</em>;
      case "link":
        return (
          <a
            // biome-ignore lint/suspicious/noArrayIndexKey: inline parts have no identity of their own
            key={i}
            href={node.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              if (tgOpenLink(node.href)) e.preventDefault();
            }}
          >
            {inline(node.children)}
          </a>
        );
      default:
        return null;
    }
  });
}

function block(b: LessonBlock, key: number, mediaUrl: (key: string) => string): ReactNode {
  switch (b.kind) {
    case "heading":
      return b.level === 2 ? (
        <h2 key={key}>{inline(b.children)}</h2>
      ) : (
        <h3 key={key}>{inline(b.children)}</h3>
      );
    case "paragraph":
      return <p key={key}>{inline(b.children)}</p>;
    case "note":
      return <aside key={key}>{inline(b.children)}</aside>;
    case "list": {
      const items = b.items.map((item, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: list items are in a fixed order
        <li key={i}>{inline(item)}</li>
      ));
      return b.ordered ? <ol key={key}>{items}</ol> : <ul key={key}>{items}</ul>;
    }
    case "image":
      return (
        <figure key={key}>
          <img src={mediaUrl(b.key)} alt={b.alt} loading="lazy" />
          {b.alt && <figcaption>{b.alt}</figcaption>}
        </figure>
      );
  }
}

/** A lesson as the student sees it. */
export function LessonView({
  text,
  mediaUrl,
}: {
  text: string;
  mediaUrl: (key: string) => string;
}) {
  return (
    <div className="lesson-text">{parseLesson(text).map((b, i) => block(b, i, mediaUrl))}</div>
  );
}
