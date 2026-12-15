import type { Message } from "grammy/types";
import { splitHashtags } from "./hashtags";

const TITLE_LENGTH = 120;

interface PostFile {
  file_id: string;
  file_unique_id: string;
  file_name?: string;
  mime_type?: string;
  file_size?: number;
}

/** What gets indexed from a channel post; null for GIFs, service messages and other empty posts. */
export function readPost(message: Message) {
  // A GIF comes with `document` set as well, but it is not study material.
  if (message.animation) return null;
  const photo = [...(message.photo ?? [])].sort(
    (a, b) => b.width * b.height - a.width * a.height,
  )[0];
  const file: PostFile | undefined = message.document ?? message.video ?? message.audio ?? photo;
  const raw = message.text ?? message.caption;
  if (!file && raw === undefined) return null;

  const { hashtags, text } = splitHashtags(
    raw ?? "",
    message.entities ?? message.caption_entities ?? [],
  );
  const firstLine = text.split("\n").find((line) => line !== "");
  const title = file?.file_name ?? firstLine;
  return {
    mediaGroupId: message.media_group_id ?? null,
    fileId: file?.file_id ?? null,
    fileUniqueId: file?.file_unique_id ?? null,
    fileName: file?.file_name ?? null,
    mimeType: file?.mime_type ?? null,
    fileSize: file?.file_size ?? null,
    title: title ? [...title].slice(0, TITLE_LENGTH).join("") : null,
    caption: text || null,
    hashtags,
  };
}
