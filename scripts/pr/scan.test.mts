import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it, onTestFinished } from "vitest";
import { checkBody } from "./body-check.mts";
import { CLEAN, kinds } from "./check-fixture.mts";
import { checkPictures } from "./check.mts";
import { resolveFinding } from "./findings.mts";
import { type Finding, type Scan, readManifest, readOf } from "./media.mts";
import { parseFindings, parseScans, recordReads } from "./read.mts";
import { formatCheck } from "./report.mts";
import { FINE, capturedScreens, sketched } from "./scan-fixture.mts";
import { writeSection } from "./section.mts";
import { writeReadingSheet } from "./tiles.mts";

function scans(entries: (Partial<Scan> & { file: string | string[] })[]) {
  return parseScans(entries.map((entry) => ({ ...FINE, ...entry }))) ?? [];
}

const FILED: Finding = {
  before: true,
  id: "v3",
  issue: 3413,
  rule: "V3 one free line",
  state: "issue",
  text: "Two lines belong to nothing drawn",
};

async function retakenWith(finding: Finding) {
  const retakes = { file: "earlier/today.png", read: { ...CLEAN, findings: [finding] } };
  return capturedScreens([{ file: "today.png", read: undefined, retakes }]);
}

describe("recording a phone picture's read", () => {
  it("refuses a read with no scan answer for a phone picture, and takes a laptop's without one", async () => {
    const { folder, repository: root } = await capturedScreens([
      { file: "today.png" },
      { file: "laptop.png" },
    ]);

    const { unsketched } = await writeReadingSheet({ root, sheet: join(root, "read") });
    const [id = ""] = unsketched;

    await assert.rejects(
      recordReads({ by: "reader", entries: [], root }),
      /These phone pictures have no scan answer: \S+today\.png\./u,
    );

    await recordReads({ by: "reader", entries: [], root, scans: scans([{ file: id }]) });
    const items = (await readManifest(folder)) ?? [];

    assert.deepEqual(
      items.map((item) => [item.file, readOf(item)?.scan]),
      [
        ["today.png", FINE],
        ["laptop.png", undefined],
      ],
    );
  });

  it("refuses two free lines with no V3 finding, and a scan answer that names no phone picture", async () => {
    const { repository: root } = await capturedScreens([
      { file: "today.png" },
      { file: "laptop.png" },
    ]);

    const { unsketched } = await writeReadingSheet({ root, sheet: join(root, "read") });
    const [id = ""] = unsketched;
    const laptop = id.replace("today", "laptop");
    const lines = ["Your plan covers every surah.", "10 questions"];
    const sorted = { before: false, misleads: false, text: "Two lines belong to nothing drawn" };
    const finding = (rule: string) => parseFindings([{ ...sorted, file: id, rule }]) ?? [];
    const counted = scans([{ file: id, freeLines: lines }]);

    await assert.rejects(
      recordReads({ by: "reader", entries: finding("E3"), root, scans: counted }),
      /count two or more free lines with no V3 finding: \S+today\.png\./u,
    );

    await assert.rejects(
      recordReads({ by: "reader", entries: [], root, scans: scans([{ file: [id, laptop] }]) }),
      /name no unread phone picture under \S+: \S+laptop\.png/u,
    );

    await recordReads({ by: "reader", entries: finding("V3 one free line"), root, scans: counted });
  });

  it("refuses a finding marked as the before's on a screen the scan found new", async () => {
    const { repository: root } = await capturedScreens([{ file: "update.png" }]);
    const { unsketched } = await writeReadingSheet({ root, sheet: join(root, "read") });
    const [id = ""] = unsketched;
    const found = { file: id, misleads: false, rule: "V1", text: "Nothing is drawn" };
    const entries = (before: boolean) => parseFindings([{ ...found, before }]) ?? [];
    const drawnNew = scans([{ file: id, new: true }]);

    await assert.rejects(
      recordReads({ by: "reader", entries: entries(true), root, scans: drawnNew }),
      /new screens with a finding marked "before": true: \S+update\.png\./u,
    );

    await recordReads({ by: "reader", entries: entries(false), root, scans: drawnNew });
  });

  it("keeps a screen new through its retake, whatever the retake's scan answer says", async () => {
    const earlier = { ...CLEAN, scan: { ...FINE, new: true } };
    const retakes = { file: "earlier/update.png", read: earlier };

    const { folder, repository: root } = await capturedScreens([
      { file: "update.png", read: undefined, retakes },
    ]);

    const { unsketched } = await writeReadingSheet({ root, sheet: join(root, "read") });
    const notNew = scans([{ file: unsketched }]);
    const found = { before: true, file: unsketched, misleads: false, rule: "V1", text: "Bare" };

    await assert.rejects(
      recordReads({ by: "reader", entries: parseFindings([found]) ?? [], root, scans: notNew }),
      /new screens with a finding marked "before": true/u,
    );

    await recordReads({ by: "reader", entries: [], root, scans: notNew });
    const [item] = (await readManifest(folder)) ?? [];

    assert.equal(item && readOf(item)?.scan?.new, true);
  });

  it("counts a V3 finding the read before left on a retake, unless the reader no longer sees it", async () => {
    const lines = ["Your plan covers every surah.", "10 questions"];
    const fixed: Finding = { ...FILED, commit: "abc", state: "fixed" };

    const read = async (finding: Finding, answers: { gone: string[]; still: string[] }) => {
      const { repository: root } = await retakenWith(finding);
      const { unsketched } = await writeReadingSheet({ root, sheet: join(root, "read") });
      const counted = scans([{ file: unsketched, freeLines: lines }]);
      return recordReads({ answers, by: "reader", entries: [], root, scans: counted });
    };

    await read(FILED, { gone: [], still: [] });
    await read(fixed, { gone: [], still: [FILED.id] });

    await assert.rejects(
      read(fixed, { gone: [FILED.id], still: [] }),
      /two or more free lines with no V3 finding/u,
    );
  });

  it("takes a scan answer only whole: what the eye lands on, each free line and whether the screen is new", () => {
    const answer = { file: "after/today.png", first: "the ring", freeLines: [], new: true };

    assert.deepEqual(parseScans([answer]), [
      { files: ["after/today.png"], scan: { first: "the ring", freeLines: [], new: true } },
    ]);

    assert.equal(parseScans([{ ...answer, first: "  " }]), undefined);
    assert.equal(parseScans([{ ...answer, freeLines: 2 }]), undefined);
    assert.equal(parseScans([{ ...answer, new: undefined }]), undefined);
    assert.equal(parseScans({ ...answer }), undefined);
  });
});

describe("pr:media check, on the scan and a new screen's sketch", () => {
  it("fails a phone picture read without the scan, and passes one whose read answers it", async () => {
    const unscanned = await capturedScreens([{ file: "today.png", read: CLEAN }]);
    const scanned = await capturedScreens([{ file: "today.png", read: { ...CLEAN, scan: FINE } }]);
    const laptop = await capturedScreens([{ file: "laptop.png", read: CLEAN }]);

    assert.deepEqual(kinds(await unscanned.check()), ["unscanned"]);
    assert.deepEqual(kinds(await scanned.check()), []);
    assert.deepEqual(kinds(await laptop.check()), []);

    assert.match(
      formatCheck(await unscanned.check(), unscanned.folder),
      /^Phone picture read without the scan: .+\(1\)\n {2}today\.png\n.*FAIL: 1 read without the scan/su,
    );
  });

  it("fails a screen the reader found new until its sketch is recorded, and refuses a sketch in the PR body", async () => {
    const drawnNew = { ...CLEAN, scan: { ...FINE, new: true } };

    const { folder, repository } = await capturedScreens([
      { file: "update.png", read: drawnNew },
      { file: "today.png", read: { ...CLEAN, scan: FINE } },
    ]);

    const shown = [join(folder, "update.png"), join(folder, "today.png")];

    const missing = await checkPictures({ manifests: [folder], pictures: shown, repository });

    assert.deepEqual(
      missing.problems.map(({ kind, picture }) => [kind, picture]),
      [["no-sketch", join(folder, "update.png")]],
    );

    const out = join(repository, "tmp/pr-media");
    mkdirSync(out, { recursive: true });
    renameSync(folder, join(out, "after"));
    renameSync(sketched(repository, ["update"]), join(out, "sketch"));

    const { report, written } = await writeSection({ out, repository });
    const markdown = readFileSync(join(out, "media.md"), "utf8");

    assert.equal(written, true);
    assert.doesNotMatch(report, /sketch\.png/u);

    const passed = await checkBody({ markdown, repository, root: repository });
    assert.deepEqual(passed.problems, []);

    const copy = join(repository, "copy.png");
    cpSync(join(out, "sketch/sketch.png"), copy);

    const withSketch = await checkBody({
      markdown: `${markdown}\n![Sketch](copy.png)\n`,
      repository,
      root: repository,
    });

    assert.deepEqual(withSketch.problems, [{ kind: "sketch-in-body", picture: copy }]);
  });
});

describe("closing a scan finding", () => {
  const drawn: Finding = {
    before: false,
    id: "scan-1",
    misleads: false,
    rule: "V2 drawn before written",
    state: "open",
    text: "The lessons outside the plan are drawn like the plan's own",
  };

  const onBase: Finding = { ...drawn, before: true, id: "scan-2" };
  const craft: Finding = { ...drawn, id: "craft-1", rule: "E3" };

  it("never closes one the PR drew on the builder's account of the screen", async () => {
    const read = { ...CLEAN, findings: [drawn, onBase, craft], scan: FINE };
    const { built, folder, repository: root } = await capturedScreens([{ file: "unit.png", read }]);

    const why = { reason: "Their nesting under the fold row is the carrier", state: "not-a-fault" };

    await assert.rejects(
      resolveFinding({ id: drawn.id, root, state: { ...why, state: "not-a-fault" } }),
      /scan-1 is a V2 drawn before written finding on what this PR drew.+--fixed <commit>.+--exception/su,
    );

    await assert.rejects(
      resolveFinding({ id: drawn.id, root, state: { commit: built, state: "fixed" } }),
      /scan-1 was read on a picture built from \S+, which already has \S+: that commit fixed nothing/u,
    );

    await resolveFinding({ id: craft.id, root, state: { ...why, state: "not-a-fault" } });
    await resolveFinding({ id: onBase.id, root, state: { issue: 3413, state: "issue" } });

    await resolveFinding({
      id: drawn.id,
      root,
      state: { grantedBy: "the owner", state: "exception" },
    });

    const [item] = (await readManifest(folder)) ?? [];

    assert.deepEqual(item && readOf(item)?.findings.map(({ state }) => state), [
      "exception",
      "issue",
      "not-a-fault",
    ]);
  });

  it("refuses the explanation when any read gave the same id to a scan finding the PR drew", async () => {
    const { repository: root } = await capturedScreens([
      { file: "unit.png", read: { ...CLEAN, findings: [{ ...craft, id: "same" }], scan: FINE } },
      { file: "goal.png", read: { ...CLEAN, findings: [{ ...drawn, id: "same" }], scan: FINE } },
    ]);

    await assert.rejects(
      resolveFinding({ id: "same", root, state: { reason: "Fine", state: "not-a-fault" } }),
      /same is a V2 drawn before written finding on what this PR drew/u,
    );
  });

  it("fails the check on one a record closed as not a fault", async () => {
    const explained: Finding = {
      ...drawn,
      reason: "The nesting is the carrier",
      state: "not-a-fault",
    };

    const read = { ...CLEAN, findings: [explained, { ...explained, id: "craft-1", rule: "E3" }] };
    const { check } = await capturedScreens([{ file: "unit.png", read: { ...read, scan: FINE } }]);
    const { problems } = await check();

    assert.deepEqual(
      problems.map(({ detail, kind }) => [kind, detail?.slice(0, 6)]),
      [["finding", "scan-1"]],
    );
  });

  it("asks the repository, not the capture folder, whether the read picture already had the fix", async () => {
    const read = { ...CLEAN, findings: [drawn], scan: FINE };
    const { built, folder, repository } = await capturedScreens([{ file: "unit.png", read }]);
    const root = mkdtempSync(join(tmpdir(), "pr-media-outside-"));

    onTestFinished(() => rmSync(root, { force: true, recursive: true }));

    cpSync(folder, root, { recursive: true });

    await assert.rejects(
      resolveFinding({ id: drawn.id, repository, root, state: { commit: built, state: "fixed" } }),
      /already has \S+: that commit fixed nothing/u,
    );
  });
});
