/**
 * Where the bot keeps each user's chosen course. The study app will share it through the content
 * API later; until then it lives in the bot's D1, and only this module needs to change.
 */
export interface CourseStore {
  get(userId: number): Promise<number | null>;
  set(userId: number, course: number): Promise<void>;
}

export function d1CourseStore(db: D1Database): CourseStore {
  return {
    async get(userId) {
      const row = await db
        .prepare("SELECT course FROM user_course WHERE user_id = ?")
        .bind(userId)
        .first<{ course: number }>();
      return row?.course ?? null;
    },
    async set(userId, course) {
      await db
        .prepare(
          `INSERT INTO user_course (user_id, course, updated_at) VALUES (?1, ?2, unixepoch())
           ON CONFLICT(user_id) DO UPDATE SET course = ?2, updated_at = unixepoch()`,
        )
        .bind(userId, course)
        .run();
    },
  };
}
