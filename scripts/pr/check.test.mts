import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "vitest";
import { checkBody } from "./body-check.mts";
import { CLEAN, checkFixture, kinds, sha256 } from "./check-fixture.mts";
import { deviceSection } from "./device-section.mts";
import { type ManifestItem, type Read } from "./media.mts";
import { formatCheck } from "./report.mts";

const fixture = checkFixture();
const { capture, shot } = fixture;

describe("pr:media check", () => {
  it("passes after pictures bound to the current build and read, ignoring unrelated commits", async () => {
    const result = await capture([shot({ file: "today.png" })]).check();

    assert.deepEqual(result.problems, []);
    assert.equal(result.checked, 1);
  });

  it("passes an old before picture from an unknown build with no read: it is provenance only", async () => {
    const before = shot({
      build: { app: "main", changes: sha256("draft"), commit: fixture.older, id: "unknown" },
      file: "today-before.png",
      read: undefined,
      side: "before",
    });

    const result = await capture([before]).check();

    assert.deepEqual(result.problems, []);
  });

  it("passes a picture gh already uploaded, so a later edit of the body's text needs no retake", async () => {
    const markdown = [
      "![Today](https://github.com/user-attachments/assets/0f1e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b)",
      "![Elsewhere](https://example.com/today.png)",
    ].join("\n\n");

    const result = await checkBody({
      markdown,
      repository: fixture.repository,
      root: fixture.repository,
    });

    assert.deepEqual(kinds(result), ["remote"]);
    assert.match(result.problems[0]?.picture ?? "", /example\.com/u);
  });

  it("fails a picture in the body that no manifest records", async () => {
    const { check, folder } = capture([shot({ file: "today.png" })]);
    writeFileSync(join(folder, "copied.png"), "gathered by hand");

    assert.deepEqual(kinds(await check(["today.png", "copied.png"])), ["unrecorded"]);
  });

  it("fails an after picture from an unknown build", async () => {
    const item = shot({
      build: { app: "main", commit: fixture.current, id: "unknown" },
      file: "a.png",
    });

    assert.deepEqual(kinds(await capture([item]).check()), ["unknown-build"]);
  });

  it("fails an after picture built with uncommitted changes", async () => {
    const build = { app: "main", changes: sha256("draft"), commit: fixture.current, id: "build-1" };

    assert.deepEqual(kinds(await capture([shot({ build, file: "a.png" })]).check()), [
      "uncommitted",
    ]);
  });

  it("passes an after picture through later commits and merges, which a retake isn't owed for", async () => {
    const later = checkFixture();
    const picture = later.capture([later.shot({ file: "a.png" })]);
    const { repository } = later;
    const git = (...args: string[]) => execFileSync("git", args, { cwd: repository });

    git("switch", "-qc", "lane");
    later.commit("packages/ui/src/row.tsx", "a lane's row");
    git("switch", "-q", "-");
    later.commit("apps/main/src/app/today/page.tsx");
    later.commit(".gitattributes");
    git("merge", "-q", "--no-edit", "lane");

    const result = await picture.check();

    assert.deepEqual(result.problems, []);
  });

  it("fails an after picture nobody read", async () => {
    assert.deepEqual(kinds(await capture([shot({ file: "a.png", read: undefined })]).check()), [
      "unread",
    ]);
  });

  it("fails an open finding and a fix the picture predates, and passes a granted exception", async () => {
    const read: Read = {
      ...CLEAN,
      findings: [
        { id: "a-1", state: "open", text: "the date stops short of the edge" },
        { commit: fixture.current, id: "a-2", state: "fixed", text: "the gap is 12 px" },
        { grantedBy: "the user", id: "a-3", state: "exception", text: "the day bar is 40 px" },
        { id: "a-4", issue: 2790, state: "issue", text: "the chevrons end 4 px apart" },
        { id: "a-5", reason: "the seed's date", state: "not-a-fault", text: "the date is Nov 16" },
      ],
    };

    const build = { app: "main", commit: fixture.older, id: "build-1" };
    const result = await capture([shot({ build, file: "a.png", read })]).check();

    assert.deepEqual(kinds(result), ["finding", "fixed-not-retaken"]);
  });

  it.each([
    ["installed after the fix", "installed 2026-01-01T12:01:01.000Z, app 1.0", []],
    [
      "installed before the fix",
      "installed 2026-01-01T12:00:59.000Z, app 1.0",
      ["fixed-not-retaken"],
    ],
    ["missing the install time", "unknown", ["fixed-not-retaken"]],
  ])("checks a fixed finding on an emulator capture %s", async (_scenario, id, expected) => {
    const item = shot({
      build: { app: "android", commit: "unknown", id },
      device: "Pixel 9, Android 16",
      file: "emulator.png",
      platform: "android",
      read: {
        ...CLEAN,
        findings: [{ commit: fixture.current, id: "a-1", state: "fixed", text: "the row wraps" }],
      },
    });

    const { folder } = capture([item]);
    const { repository } = fixture;
    const link = relative(repository, join(folder, item.file));
    const markdown = deviceSection([{ item, link }]);
    const result = await checkBody({ markdown, repository, root: repository });

    assert.deepEqual(kinds(result), expected);
  });

  it("passes the records written before findings were sorted, and counts how each closed", async () => {
    const read: Read = {
      ...CLEAN,
      findings: [
        { commit: fixture.current, id: "a-1", state: "fixed", text: "the gap is 12 px" },
        { grantedBy: "the user", id: "a-2", state: "exception", text: "the day bar is 40 px" },
        { id: "a-3", issue: 2790, state: "issue", text: "the chevrons end 4 px apart" },
      ],
    };

    const { check, folder } = capture([
      shot({ file: "a.png", read }),
      shot({ file: "b.png", read: { ...read, findings: read.findings.slice(0, 1) } }),
    ]);

    const result = await check();
    const lines = formatCheck(result, folder).split("\n");

    assert.deepEqual(result.problems, []);

    assert.ok(
      lines.includes(
        "Findings: 1 fixed, 1 filed in an issue, 1 by an exception the PR's owner recorded",
      ),
    );
  });

  it("holds a native picture with no capture record as pending, never as passed", async () => {
    const pending: ManifestItem = {
      file: "apple-today.png",
      kind: "shot",
      platform: "apple",
      read: CLEAN,
      sha256: sha256("apple-today.png"),
      side: "after",
    };

    assert.deepEqual(kinds(await capture([pending]).check()), ["pending"]);
  });

  it("passes an existing before picture registered by hand with where it came from", async () => {
    const registered: ManifestItem = {
      file: "today-before.png",
      kind: "shot",
      platform: "web",
      sha256: sha256("today-before.png"),
      side: "before",
      source: "B1/shots/before/today-learn-maya-top-phone.png",
    };

    const result = await capture([registered]).check();

    assert.deepEqual(result.problems, []);
  });
});

describe("pr:media check, on a native app's build stamp", () => {
  const apple = checkFixture();
  const stamp = { changesDigest: "", commit: apple.current, dirty: false };
  const picture = { file: "settings.png", platform: "apple" as const, scale: 3 };

  it("fails an Apple picture built with uncommitted changes", async () => {
    const dirty = { ...stamp, changesDigest: sha256("draft"), dirty: true };
    const result = await apple.capture([apple.shot({ ...picture, build: dirty })]).check();

    assert.deepEqual(kinds(result), ["uncommitted"]);
  });

  it("passes a clean Apple picture through later commits to the app and the packages", async () => {
    const clean = apple.capture([apple.shot({ ...picture, build: stamp })]);

    apple.commit("apps/apple/App.swift");
    apple.commit("packages/core/src/plans/plan.ts");

    const result = await clean.check();

    assert.deepEqual(result.problems, []);
  });
});

describe("pr:media check, on an Android render's build stamp", () => {
  const android = checkFixture();
  const picture = { file: "plan-phone.png", platform: "android" as const, scale: 2.625 };
  const stamp = { commit: android.current, uncommitted: "clean" };

  it("fails a render from an uncommitted tree, or one whose cleanliness wasn't recorded", async () => {
    const results = await Promise.all(
      [sha256("draft"), "unknown"].map(async (uncommitted) =>
        android.capture([android.shot({ ...picture, build: { ...stamp, uncommitted } })]).check(),
      ),
    );

    assert.deepEqual(
      results.map((result) => kinds(result)),
      [["uncommitted"], ["uncommitted"]],
    );
  });

  it("passes a clean render through later commits to the app and the packages it reads", async () => {
    const clean = android.capture([android.shot({ ...picture, build: stamp })]);

    android.commit("apps/android/Plan.kt");
    android.commit("packages/core/src/profile/questions/profile-native-fixtures.json");

    const result = await clean.check();

    assert.deepEqual(result.problems, []);
  });
});
