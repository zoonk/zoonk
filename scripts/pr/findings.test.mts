import assert from "node:assert/strict";
import { basename } from "node:path";
import { describe, it } from "vitest";
import { bodyMedia } from "./body.mts";
import { CLEAN, checkFixture, kinds } from "./check-fixture.mts";
import { literal } from "./device-section.mts";
import { closedSection, resolveFinding } from "./findings.mts";
import { type Finding, readManifest, readOf } from "./media.mts";
import { recordReads } from "./read.mts";
import { formatCheck } from "./report.mts";

const polish: Finding = {
  before: false,
  id: "polish-1",
  misleads: false,
  rule: "none: visual grouping",
  state: "open",
  text: "The helper could sit closer to its field",
};

/** craft.md asks for `none` with the principle it breaks, in whatever words the reader puts it. */
const polishWithPrinciple: Finding = {
  ...polish,
  id: "polish-2",
  rule: "none (show before you say: a meter says where the learner is)",
};

const onBase: Finding = {
  before: true,
  id: "base-1",
  misleads: false,
  rule: "E3",
  state: "open",
  text: "The chevrons end 4 px apart",
};

const broken: Finding = { ...onBase, before: false, id: "broken-1" };

const misleading: Finding = {
  ...broken,
  id: "misleads-1",
  misleads: true,
  rule: "none: wrong date",
  text: "The date reads Nov 16 for a lesson on Nov 17",
};

/** Misleads a learner, but main already draws it that way. */
const misleadingOnBase: Finding = { ...misleading, before: true, id: "misleads-base-1" };

/** A finding read before the reader sorted its findings. */
const unsorted: Finding = { id: "old-1", state: "open", text: "The gap above the list is 20 px" };

function readWith(findings: Finding[]) {
  const fixture = checkFixture();

  const { check, folder } = fixture.capture([
    fixture.shot({ file: "a.png", read: { ...CLEAN, findings } }),
    fixture.shot({ file: "b.png", read: { ...CLEAN, findings: findings.slice(0, 1) } }),
  ]);

  const findingsNow = async () => {
    const items = (await readManifest(folder)) ?? [];
    return items.flatMap((item) => readOf(item)?.findings ?? []);
  };

  return { check, findingsNow, root: fixture.repository };
}

/** An emulator's build, which names no commit, only when the app was installed. */
function emulatorBuild(installed: string) {
  return { app: "android", commit: "unknown", id: `installed ${installed}, app 1.0` };
}

describe("closing a finding", () => {
  it("files polish and faults already on the base in an issue, misleading ones too, and the check passes them", async () => {
    const findings = [polish, polishWithPrinciple, onBase, misleadingOnBase, unsorted];
    const { check, findingsNow, root } = readWith(findings);

    for (const { id } of findings) {
      // oxlint-disable-next-line no-await-in-loop -- Each close rewrites the same manifest.
      await resolveFinding({ id, root, state: { issue: 2790, state: "issue" } });
    }

    const result = await check();

    assert.deepEqual(kinds(result), []);
    assert.match(formatCheck(result, root), /^Findings: 5 filed in an issue;/mu);
    const closed = await findingsNow();
    assert.ok(closed.every((finding) => finding.state === "issue"));
  });

  it("refuses an issue for what the PR brought that misleads a learner or breaks a rule", async () => {
    const { findingsNow, root } = readWith([misleading, broken]);
    const state = { issue: 2790, state: "issue" } as const;

    await assert.rejects(resolveFinding({ id: misleading.id, root, state }), /must fix/u);
    await assert.rejects(resolveFinding({ id: broken.id, root, state }), /rule E3/u);
    const open = await findingsNow();
    assert.ok(open.every((finding) => finding.state === "open"));
  });

  it("closes any finding as not a fault with the reason, the check passing it", async () => {
    const { check, root } = readWith([misleading]);
    const reason = "The seed's lesson is dated Nov 16; the screen shows it right";

    await resolveFinding({ id: misleading.id, root, state: { reason, state: "not-a-fault" } });

    assert.deepEqual(kinds(await check()), []);
  });

  it("closes a finding on the read a retake kept, before the retake is read", async () => {
    const fixture = checkFixture();
    const retakes = { file: "earlier/a.png", read: { ...CLEAN, findings: [broken] } };
    const { folder } = fixture.capture([fixture.shot({ file: "a.png", read: undefined, retakes })]);
    const state = { commit: fixture.current, state: "fixed" } as const;

    await resolveFinding({ id: broken.id, root: fixture.repository, state });
    const [item] = (await readManifest(folder)) ?? [];

    assert.deepEqual(
      item && "retakes" in item && item.retakes?.read.findings.map((finding) => finding.state),
      ["fixed"],
    );
  });

  it("closes as fixed a finding the reader no longer sees on a retake read before any resolve", async () => {
    const fixture = checkFixture();
    const scanFault: Finding = { ...broken, rule: "V3 two free lines" };
    const retakes = { file: "earlier/a.png", read: { ...CLEAN, findings: [scanFault] } };
    const { check } = fixture.capture([fixture.shot({ file: "a.png", read: undefined, retakes })]);
    const root = fixture.repository;

    await recordReads({
      answers: { gone: [scanFault.id], still: [] },
      by: "reader",
      entries: [],
      root,
    });

    const result = await check();
    assert.deepEqual(kinds(result), []);

    assert.deepEqual(
      result.findings?.map(({ state }) => state),
      ["fixed"],
    );
  });

  it.each([
    ["installed after the fix, so the reader saw it", "2026-01-01T12:01:01.000Z", "open"],
    ["installed before the fix", "2026-01-01T12:00:59.000Z", "fixed"],
  ])("closes a finding on an emulator picture %s only by a later one", async (_case, at, state) => {
    const fixture = checkFixture();

    const { folder } = fixture.capture([
      fixture.shot({
        build: { app: "android", commit: "unknown", id: `installed ${at}, app 1.0` },
        device: "Pixel 9, Android 16",
        file: "emulator.png",
        platform: "android",
        read: { ...CLEAN, findings: [broken] },
      }),
    ]);

    const fixed = { commit: fixture.current, state: "fixed" } as const;
    const closing = resolveFinding({ id: broken.id, root: fixture.repository, state: fixed });

    await (state === "open"
      ? assert.rejects(
          closing,
          /from Pixel 9, Android 16, which already has \S+: that commit fixed nothing/u,
        )
      : closing);

    const items = (await readManifest(folder)) ?? [];
    const states = items.flatMap((item) => readOf(item)?.findings ?? []).map((one) => one.state);
    assert.deepEqual(states, [state]);
  });

  it.each([
    ["installed after the fix, so it already had it", "2026-01-01T12:01:01.000Z", true],
    ["installed before the fix", "2026-01-01T12:00:59.000Z", false],
  ])(
    "refuses --gone on an emulator reinstall whose earlier install was %s",
    async (_case, at, refused) => {
      const fixture = checkFixture();

      fixture.capture([
        fixture.shot({
          build: emulatorBuild("2026-01-01T12:10:00.000Z"),
          device: "Pixel 9, Android 16",
          file: "emulator.png",
          platform: "android",
          read: undefined,
          retakes: {
            build: emulatorBuild(at),
            file: "earlier/emulator.png",
            read: { ...CLEAN, findings: [broken] },
          },
        }),
      ]);

      const reading = recordReads({
        answers: { gone: [broken.id], still: [] },
        by: "reader",
        entries: [],
        root: fixture.repository,
      });

      await (refused
        ? assert.rejects(
            reading,
            /already had their fix, so no change fixed these findings: broken-1/u,
          )
        : reading);
    },
  );

  it("refuses an exception with no one who granted it, and a not-a-fault with no reason", async () => {
    const { findingsNow, root } = readWith([polish]);
    const exception = { grantedBy: "   ", state: "exception" } as const;
    const reason = { reason: " ", state: "not-a-fault" } as const;

    await assert.rejects(resolveFinding({ id: polish.id, root, state: exception }), /who granted/u);
    await assert.rejects(resolveFinding({ id: polish.id, root, state: reason }), /why/u);
    const open = await findingsNow();
    assert.ok(open.every((finding) => finding.state === "open"));
  });

  it("names a finding it can't find", async () => {
    const { root } = readWith([polish]);

    await assert.rejects(
      resolveFinding({ id: "nowhere", root, state: { issue: 1, state: "issue" } }),
      /No finding nowhere/u,
    );
  });
});

describe("the PR's list of findings closed without a fix", () => {
  it("lists each once with its pictures and how it closed, and leaves out the fixed and the open", async () => {
    const fixture = checkFixture();

    const findings: Finding[] = [
      { ...polish, issue: 2790, state: "issue" },
      {
        ...onBase,
        reason: "Craft's deliberate choice: a hovered row | passes (media/plan.png)",
        state: "not-a-fault",
      },
      { ...broken, grantedBy: "the user", state: "exception" },
      { ...misleading, commit: fixture.current, state: "fixed" },
      unsorted,
    ];

    const { folder } = fixture.capture([
      fixture.shot({ file: "a.png", read: { ...CLEAN, findings } }),
      fixture.shot({ file: "b.png", read: { ...CLEAN, findings: findings.slice(0, 1) } }),
    ]);

    const where = basename(folder);
    const firstPicture = literal(`${where}/a.png`);
    const secondPicture = literal(`${where}/b.png`);

    const section = await closedSection(fixture.repository);

    assert.equal(
      section,
      [
        "## Findings closed without a fix",
        "",
        "| Finding | Pictures | Closed |",
        "| --- | --- | --- |",
        `| The helper could sit closer to its field | ${firstPicture}, ${secondPicture} | Filed in #2790 |`,
        `| The chevrons end 4 px apart | ${firstPicture} | Not a fault: Craft\\'s deliberate choice\\: a hovered row \\| passes \\(media\\/plan\\.png\\) |`,
        `| The chevrons end 4 px apart | ${firstPicture} | Exception granted by the user |`,
      ].join("\n"),
    );

    assert.deepEqual(bodyMedia(section), { images: [], unsupported: [] });
  });

  it("says when nothing closed without a fix", async () => {
    const fixture = checkFixture();
    fixture.capture([fixture.shot({ file: "a.png" })]);

    assert.equal(await closedSection(fixture.repository), "No finding closed without a fix.");
  });

  it("keeps picture paths with a backtick or table delimiter out of the media scan", async () => {
    const fixture = checkFixture();

    fixture.capture([
      fixture.shot({
        file: "plan`detail|phone.png",
        read: { ...CLEAN, findings: [{ ...polish, issue: 2790, state: "issue" }] },
      }),
    ]);

    const section = await closedSection(fixture.repository);
    assert.deepEqual(bodyMedia(section), { images: [], unsupported: [] });
  });
});
