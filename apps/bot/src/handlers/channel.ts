import type { Bot } from "grammy";
import type { Config } from "../env";
import { noSubjectKeyboard } from "../lib/keyboards";
import { indexMessage } from "../services/materials";
import { texts } from "../texts";

export function registerChannel(bot: Bot, config: Config, db: D1Database): void {
  bot
    .on(["channel_post", "edited_channel_post"])
    .filter((ctx) => ctx.chat.id === config.channelId)
    .use(async (ctx) => {
      const messageId = ctx.msg.message_id;
      const indexed = await indexMessage(db, ctx.msg, messageId);
      // Admins hear about a new post or album once; edits would repeat it.
      if (!ctx.channelPost || !indexed?.firstOfAlbum || indexed.subjectId !== null) return;

      const sent = await Promise.allSettled(
        [...config.adminIds].map((adminId) =>
          ctx.api.sendMessage(adminId, texts.noSubject(messageId), {
            reply_markup: noSubjectKeyboard(messageId),
          }),
        ),
      );
      for (const result of sent) {
        if (result.status === "rejected") console.error("failed to notify admin", result.reason);
      }
    });
}
