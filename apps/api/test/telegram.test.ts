import { describe, expect, it } from "vitest";
import { INIT_DATA_MAX_AGE, verifyInitData } from "../src/telegram";
import { BOT_TOKEN, initDataFor, NOW, signInitData } from "./helpers";

const user = JSON.stringify({ id: 42, first_name: "Test" });

describe("verifyInitData", () => {
  it("accepts init data signed with the bot token and names the user", async () => {
    expect(await verifyInitData(initDataFor(42), BOT_TOKEN, NOW)).toEqual({ id: 42 });
  });

  it("accepts data exactly 24 hours old and refuses older", async () => {
    expect(INIT_DATA_MAX_AGE).toBe(24 * 60 * 60);
    expect(await verifyInitData(initDataFor(7, INIT_DATA_MAX_AGE), BOT_TOKEN, NOW)).toEqual({
      id: 7,
    });
    expect(await verifyInitData(initDataFor(7, INIT_DATA_MAX_AGE + 1), BOT_TOKEN, NOW)).toBeNull();
  });

  it("refuses data dated in the future beyond a minute of clock skew", async () => {
    expect(await verifyInitData(initDataFor(7, -60), BOT_TOKEN, NOW)).toEqual({ id: 7 });
    expect(await verifyInitData(initDataFor(7, -61), BOT_TOKEN, NOW)).toBeNull();
  });

  it("refuses data signed with another bot's token", async () => {
    expect(await verifyInitData(initDataFor(42, 60, "999:other"), BOT_TOKEN, NOW)).toBeNull();
  });

  it("refuses data whose fields were changed after signing", async () => {
    const forged = initDataFor(42).replace("%22id%22%3A42", "%22id%22%3A43");
    expect(forged).not.toBe(initDataFor(42));
    expect(await verifyInitData(forged, BOT_TOKEN, NOW)).toBeNull();
  });

  it("refuses a hash that is missing, malformed or wrong", async () => {
    const params = new URLSearchParams(initDataFor(42));
    const hash = params.get("hash") ?? "";
    params.delete("hash");
    expect(await verifyInitData(params.toString(), BOT_TOKEN, NOW)).toBeNull();
    params.set("hash", "zz");
    expect(await verifyInitData(params.toString(), BOT_TOKEN, NOW)).toBeNull();
    params.set("hash", `${hash.slice(0, -1)}${hash.endsWith("0") ? "1" : "0"}`);
    expect(await verifyInitData(params.toString(), BOT_TOKEN, NOW)).toBeNull();
  });

  it("refuses empty or oversized data and a repeated field", async () => {
    expect(await verifyInitData("", BOT_TOKEN, NOW)).toBeNull();
    expect(
      await verifyInitData(`${initDataFor(42)}&x=${"a".repeat(5000)}`, BOT_TOKEN, NOW),
    ).toBeNull();
    expect(await verifyInitData(`${initDataFor(42)}&auth_date=${NOW}`, BOT_TOKEN, NOW)).toBeNull();
  });

  it("refuses signed data without a usable user or auth_date", async () => {
    const at = String(NOW);
    const cases: Record<string, string>[] = [
      { auth_date: at },
      { auth_date: at, user: "not json" },
      { auth_date: at, user: JSON.stringify({ first_name: "No id" }) },
      { auth_date: at, user: JSON.stringify({ id: -5 }) },
      { auth_date: at, user: JSON.stringify({ id: 1.5 }) },
      { auth_date: at, user: JSON.stringify({ id: "42" }) },
      { user },
      { auth_date: "soon", user },
    ];
    for (const fields of cases) {
      expect(await verifyInitData(signInitData(fields), BOT_TOKEN, NOW)).toBeNull();
    }
  });

  it("checks every field, including Telegram's third-party signature", async () => {
    const fields = { auth_date: String(NOW), user, signature: "abc", chat_type: "private" };
    expect(await verifyInitData(signInitData(fields), BOT_TOKEN, NOW)).toEqual({ id: 42 });
  });
});
