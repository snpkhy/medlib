import { GrammyError } from "grammy";

const GONE = /message to copy not found|message not found|messages? to copy|MESSAGE_ID_INVALID/i;
const NO_USER = /user not found|member not found|PARTICIPANT_ID_INVALID/i;

/** Telegram says the channel post no longer exists. */
export function isMessageGone(err: unknown): boolean {
  return err instanceof GrammyError && err.error_code === 400 && GONE.test(err.description);
}

/** Telegram has no record of the user in the chat, which means they are not in it. */
export function isUnknownUser(err: unknown): boolean {
  return err instanceof GrammyError && err.error_code === 400 && NO_USER.test(err.description);
}

/** The edit would leave the message as it is, e.g. after a double tap. */
export function isNotModified(err: unknown): boolean {
  return (
    err instanceof GrammyError &&
    err.error_code === 400 &&
    /message is not modified/i.test(err.description)
  );
}
