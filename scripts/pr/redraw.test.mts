import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { describe, it } from "vitest";
import { checkFixture } from "./check-fixture.mts";
import { outdatedSince } from "./inputs.mts";
import { capturedBy, sameCodeSince } from "./redraw.mts";

describe("whether a retake draws the same code as the picture read", () => {
  const fixture = checkFixture();
  const { current, older, repository, shot } = fixture;
  const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: repository, encoding: "utf8" });
  const outdated = outdatedSince(repository);
  const sameCode = sameCodeSince({ outdatedBy: async (item) => outdated(item), repository });

  const built = (commit: string, changes?: string) =>
    shot({ build: { app: "main", changes, commit, id: "build" }, file: "a.png" });

  it.each([
    ["one commit", built(current), built(current), true],
    ["the same uncommitted changes", built(current, "d1"), built(current, "d1"), true],
    ["other uncommitted changes", built(current, "d1"), built(current, "d2"), false],
    ["a later commit that changed only docs", built(current), built(head.trim()), true],
    ["a later commit that changed what draws it", built(older), built(head.trim()), false],
    ["an older commit", built(head.trim()), built(current), false],
    ["an unknown build", built("unknown"), built(current), false],
    [
      "another app's build of the same commit",
      built(current),
      shot({ build: { app: "admin", commit: current, id: "admin build" }, file: "a.png" }),
      false,
    ],
  ])("says %s is %s", async (_case, earlier, now, expected) => {
    assert.equal(await sameCode(earlier, now), expected);
  });
});

describe("what a capture did to draw its pictures", () => {
  it("names the learner it signed in as, so another learner's screen at the same path is read again", () => {
    const steps = JSON.stringify(["/today"]);
    const ana = capturedBy({ email: "a@zoonk.test", steps });

    assert.equal(ana, capturedBy({ email: "a@zoonk.test", steps }));
    assert.notEqual(ana, capturedBy({ email: "b@zoonk.test", steps }));
    assert.notEqual(ana, capturedBy({ steps }));
  });
});
