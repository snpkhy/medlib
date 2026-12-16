import type { ChatTypeContext, Composer, Context } from "grammy";
import type { Config } from "../env";
import { joinChannelKeyboard } from "../lib/keyboards";
import { isUnknownUser } from "../lib/telegram-errors";
import { checkMembership } from "../services/membership";
import { texts } from "../texts";

/** Lets only channel members and admins past this point (SPEC §7.7). */
export function registerAccess(
  composer: Composer<ChatTypeContext<Context, "private">>,
  config: Config,
  db: D1Database,
): void {
  composer.use(async (ctx, next) => {
    const userId = ctx.from?.id;
    if (userId === undefined) return;
    if (config.adminIds.has(userId)) return next();

    const getMember = (id: number) =>
      ctx.api.getChatMember(config.channelId, id).catch((err: unknown) => {
        if (isUnknownUser(err)) return null;
        throw err;
      });
    const now = Math.floor(Date.now() / 1000);
    if (await checkMembership(db, getMember, userId, config.membershipTtlSeconds, now)) {
      return next();
    }

    if (ctx.callbackQuery) await ctx.answerCallbackQuery();
    const url = config.channelInviteUrl;
    if (url) {
      await ctx.reply(texts.notMemberWithLink, { reply_markup: joinChannelKeyboard(url) });
    } else {
      await ctx.reply(texts.notMember);
    }
  });
}
