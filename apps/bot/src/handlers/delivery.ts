import type { ChatTypeContext, Composer, Context } from "grammy";
import type { Config } from "../env";
import { isMessageGone } from "../lib/telegram-errors";
import { findDelivery, markDeleted } from "../services/delivery";
import { texts } from "../texts";

/** Sends a material as a copy of its channel post, or of its whole album (SPEC §7.5). */
export function registerDelivery(
  composer: Composer<ChatTypeContext<Context, "private">>,
  config: Config,
  db: D1Database,
): void {
  composer.callbackQuery(/^d:(\d+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const messageIds = await findDelivery(db, Number(ctx.match[1]));
    const [first] = messageIds;
    if (first === undefined) return void (await ctx.reply(texts.materialGone));

    const options = { protect_content: config.protectContent };
    try {
      const copied =
        messageIds.length === 1
          ? [await ctx.api.copyMessage(ctx.chat.id, config.channelId, first, options)]
          : await ctx.api.copyMessages(ctx.chat.id, config.channelId, messageIds, options);
      if (copied.length > 0) return;
    } catch (err) {
      if (!isMessageGone(err)) throw err;
    }
    await markDeleted(db, messageIds);
    await ctx.reply(texts.materialGone);
  });
}
