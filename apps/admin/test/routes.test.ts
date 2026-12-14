import { describe, expect, it } from "vitest";
import { parentRoute, parseRoute, type Route, routePath } from "../src/lib/routes";

const routes: Route[] = [
  { name: "home" },
  { name: "subject", subjectId: "anatomy" },
  { name: "subject", subjectId: null },
  { name: "topic", subjectId: "anatomy", topicId: "topic22a" },
  { name: "topic", subjectId: "anatomy", topicId: null },
  { name: "question", subjectId: "anatomy", topicId: "t1", n: "1.12" },
  { name: "question", subjectId: "anatomy", topicId: "t1", n: null },
  { name: "exam", examId: "krok1" },
  { name: "exam", examId: null },
  { name: "users" },
  { name: "logs" },
  { name: "courses" },
];

describe("routes", () => {
  it("round-trips every screen", () => {
    for (const route of routes) expect(parseRoute(routePath(route))).toEqual(route);
  });

  it("uses + for a new item", () => {
    expect(routePath({ name: "topic", subjectId: "anatomy", topicId: null })).toBe("/s/anatomy/+");
  });

  it("sends unknown or invalid paths home", () => {
    for (const path of ["/", "/nope", "/s", "/s/Bad Id", "/s/+/t1", "/s/a/+/1", "/s/a/b/c/d"]) {
      expect(parseRoute(path)).toEqual({ name: "home" });
    }
  });

  it("goes up one level", () => {
    expect(parentRoute({ name: "question", subjectId: "a", topicId: "t", n: "1" })).toEqual({
      name: "topic",
      subjectId: "a",
      topicId: "t",
    });
    expect(parentRoute({ name: "topic", subjectId: "a", topicId: null })).toEqual({
      name: "subject",
      subjectId: "a",
    });
    expect(parentRoute({ name: "exam", examId: "x" })).toEqual({ name: "home" });
  });
});
