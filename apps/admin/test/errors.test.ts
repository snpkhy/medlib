import { describe, expect, it } from "vitest";
import { ApiError } from "../src/lib/api";
import { errorText } from "../src/lib/errors";
import { t } from "../src/lib/texts";

describe("errorText", () => {
  it("explains access problems in plain words", () => {
    expect(errorText(new ApiError(0, "session expired"))).toBe(t.sessionExpired);
    expect(errorText(new ApiError(401, "unauthorized"))).toBe(t.unauthorized);
    expect(errorText(new ApiError(503, "admin is not configured"))).toBe(t.notConfigured);
    expect(errorText(new ApiError(403, "not a user", "a@gmail.com"))).toBe(
      t.notAUser("a@gmail.com"),
    );
    expect(errorText(new ApiError(403, "your role cannot change content"))).toBe(t.forbidden);
  });

  it("shows the server's reason, and points to the logs on a server failure", () => {
    expect(errorText(new ApiError(400, "a must be the index"))).toBe(
      "Помилка: a must be the index",
    );
    expect(errorText(new ApiError(500, "something went wrong on the server"))).toBe(t.serverError);
    expect(errorText(new ApiError(500, "something went wrong", undefined, "abc123"))).toBe(
      `${t.serverError} ${t.requestCode("abc123")}`,
    );
    expect(errorText(new TypeError("Failed to fetch"))).toBe("Помилка: Failed to fetch");
    expect(errorText("??")).toBe(t.loadFailed);
  });
});
