import type { Composer, Context, InlineKeyboard } from "grammy";
import type { Config } from "../env";
import { noSubjectKeyboard } from "../lib/keyboards";
import { type Indexed, indexMessage } from "../services/materials";
import { texts } from "../texts";

export function registerChannel(bot: Composer<Context>, config: Config, db: D1Database): void {
  bot
    .on(["channel_post", "edited_channel_post"])
    .filter((ctx) => ctx.chat.id === config.channelId)
    .use(async (ctx) => {
      const messageId = ctx.msg.message_id;
      const tellAdmins = async (text: string, keyboard?: InlineKeyboard) => {
        const sent = await Promise.allSettled(
          [...config.adminIds].map((adminId) =>
            ctx.api.sendMessage(adminId, text, keyboard && { reply_markup: keyboard }),
          ),
        );
        for (const result of sent) {
          if (result.status === "rejected") console.error("failed to notify admin", result.reason);
        }
      };

      // The webhook answers 200 even on errors and channel history cannot be read, so a post
      // that was not stored comes back only if an admin forwards it.
      let indexed: Indexed | null;
      try {
        indexed = await indexMessage(db, ctx.msg, messageId);
      } catch (error) {
        console.error("failed to index channel post", messageId, error);
        await tellAdmins(texts.notIndexed(messageId));
        return;
      }
      // Edits would repeat the alert. Albums are not reported: their hashtags may arrive with a
      // later item, which this update cannot know.
      if (!ctx.channelPost || ctx.msg.media_group_id || indexed?.subjectId !== null) return;

      await tellAdmins(texts.noSubject(messageId), noSubjectKeyboard(messageId));
    });
}
