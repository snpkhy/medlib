import type { ChatMember } from "grammy/types";

/** True for a status that lets the user read the channel (SPEC §7.7). */
export function isChannelMember(member: ChatMember): boolean {
  switch (member.status) {
    case "creator":
    case "administrator":
    case "member":
      return true;
    case "restricted":
      return member.is_member;
    default:
      return false;
  }
}

/**
 * Whether `userId` is in the channel. A member stays cached for `ttlSeconds`; a non-member is
 * stored too but asked about again, so a user who has just joined is let in at once.
 */
export async function checkMembership(
  db: D1Database,
  getMember: (userId: number) => Promise<ChatMember | null>,
  userId: number,
  ttlSeconds: number,
  now: number,
): Promise<boolean> {
  const hit = await db
    .prepare(
      "SELECT 1 FROM membership_cache WHERE user_id = ? AND is_member = 1 AND checked_at > ?",
    )
    .bind(userId, now - ttlSeconds)
    .first();
  if (hit) return true;

  const member = await getMember(userId);
  const isMember = member !== null && isChannelMember(member);
  await db
    .prepare(
      `INSERT INTO membership_cache (user_id, is_member, checked_at) VALUES (?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET is_member = excluded.is_member,
         checked_at = excluded.checked_at`,
    )
    .bind(userId, Number(isMember), now)
    .run();
  return isMember;
}
