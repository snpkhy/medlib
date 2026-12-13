import { GrammyError } from "grammy";

const NO_USER = /user not found|member not found|PARTICIPANT_ID_INVALID/i;

/** Telegram has no record of the user in the chat, which means they are not in it. */
export function isUnknownUser(err: unknown): boolean {
  return err instanceof GrammyError && err.error_code === 400 && NO_USER.test(err.description);
}
