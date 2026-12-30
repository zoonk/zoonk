import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { placeFindings } from "./main-action.mts";
import { type PageWords } from "./words.mts";

const levels = (words: PageWords, path = "/join/abc", app = "main") =>
  placeFindings(words, { app, path }).map((finding) => finding.level);

describe("where a screen's main action sits", () => {
  const page: PageWords = {
    aboveAction: null,
    action: null,
    actionPinned: null,
    kind: "app",
    longestButton: null,
    primaryOutsideBar: ["Join"],
    titleTop: null,
    unpinned: "Join",
    words: 10,
  };

  it("fails a screen whose main action isn't in the bar", () => {
    assert.deepEqual(levels(page), ["fail"]);
  });

  it("only asks about a filled button beside the bar's own or in a part of the page", () => {
    assert.deepEqual(levels({ ...page, unpinned: null }), ["warn"]);
  });

  it("leaves sign-in's steps and marketing pages alone", () => {
    assert.deepEqual(levels(page, "/auth/en/login/company", "api"), []);
    assert.deepEqual(levels({ ...page, kind: "marketing" }), []);
    assert.deepEqual(levels(page, "/auth/en/login/failed", "api"), ["fail"]);
  });
});
