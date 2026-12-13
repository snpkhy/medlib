import type { ChatTypeContext, Composer, Context } from "grammy";
import type { Config } from "../env";
import { indexMessage } from "../services/materials";
import { texts } from "../texts";

export function registerAdmin(
  composer: Composer<ChatTypeContext<Context, "private">>,
  config: Config,
  db: D1Database,
): void {
  // Old posts are imported by forwarding them; a reaction confirms each without flooding the chat.
  composer
    .on("message:forward_origin")
    .filter((ctx) => config.adminIds.has(ctx.from.id))
    .use(async (ctx, next) => {
      const origin = ctx.msg.forward_origin;
      if (origin.type !== "channel" || origin.chat.id !== config.channelId) return next();

      const indexed = await indexMessage(db, ctx.msg, origin.message_id);
      if (!indexed) await ctx.react("🤷");
      else await ctx.react(indexed.subjectId === null ? "🤔" : "👍");
    });

  // Placeholder until /untagged (phase 6) lands.
  composer
    .callbackQuery(/^a:tag:/)
    .filter((ctx) => config.adminIds.has(ctx.from.id))
    .use((ctx) => ctx.answerCallbackQuery({ text: texts.comingSoon }));
}
