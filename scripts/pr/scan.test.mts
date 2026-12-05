import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { describe, it, onTestFinished } from "vitest";
import { CLEAN, kinds, sha256 } from "./check-fixture.mts";
import { checkPictures } from "./check.mts";
import { resolveFinding } from "./findings.mts";
import { type Finding, type ManifestItem, type Scan, readManifest, readOf } from "./media.mts";
import { parseFindings, parseScans, recordReads } from "./read.mts";
import { formatCheck } from "./report.mts";
import { FINE, capturedScreens, sketched } from "./scan-fixture.mts";
import { writeReadingSheet } from "./tiles.mts";

function scans(entries: (Partial<Scan> & { file: string | string[] })[]) {
  return parseScans(entries.map((entry) => ({ ...FINE, ...entry }))) ?? [];
}

describe("the scan on the reader's sheet", () => {
  it("puts the scan and each phone picture's squint copy before any craft question", async () => {
    const { folder, repository } = await capturedScreens([
      { file: "today.png" },
      { file: "laptop.png" },
    ]);

    const root = repository;
    const { path } = await writeReadingSheet({ root, sheet: join(root, "read") });
    const sheet = await readFile(path, "utf8");
    const phone = sheet.indexOf("today.png\n");
    const laptop = sheet.slice(sheet.indexOf("laptop.png\n"));

    assert.ok(sheet.indexOf("## First, the scan") < sheet.indexOf("## Then the craft pass"));
    assert.ok(sheet.indexOf("## Then the craft pass") < phone);
    assert.match(sheet, /What the eye lands on.+V1 finding/u);
    assert.match(sheet, /Each free line.+V3 finding/u);
    assert.match(sheet, /Each fact that is only written.+V2 finding/u);
    assert.ok(sheet.indexOf("Squint copy, to open first") < sheet.indexOf("Whole screen", phone));
    assert.ok(!laptop.slice(0, laptop.indexOf("Whole screen")).includes("Squint copy"));
    assert.match(sheet, /pnpm pr:media read --by "<who read>" --scan <scan\.json> --findings/u);

    const squint = /squinted\]\((?<link>[^)]+)\)/u.exec(sheet)?.groups?.link ?? "";
    const { width } = await sharp(join(root, "read", squint)).metadata();

    assert.equal(width, 390);
    assert.ok(existsSync(join(folder, "today.png")));
  });

  it("asks no scan when no phone picture is left to read", async () => {
    const { repository: root } = await capturedScreens([{ file: "laptop.png" }]);
    const { path } = await writeReadingSheet({ root, sheet: join(root, "read") });
    const sheet = await readFile(path, "utf8");

    assert.ok(!sheet.includes("the scan"));
    assert.ok(!sheet.includes("--scan"));
  });

  it("lists a phone picture read without the scan again, and no laptop picture already read", async () => {
    const { repository: root } = await capturedScreens([
      { file: "today.png", read: CLEAN },
      { file: "laptop.png", read: CLEAN },
    ]);

    const { count, path } = await writeReadingSheet({ root, sheet: join(root, "read") });
    const sheet = await readFile(path, "utf8");

    assert.equal(count, 1);
    assert.ok(sheet.includes("today.png"));
    assert.ok(!sheet.includes("laptop.png"));
  });

  it("shows a screen's sketch beside it, and names the phone pictures with neither a before nor a sketch", async () => {
    const { repository: root } = await capturedScreens([
      { file: "today.png" },
      { file: "goal.png" },
    ]);

    sketched(root, ["today"]);

    const { path, unsketched } = await writeReadingSheet({ root, sheet: join(root, "read") });
    const sheet = await readFile(path, "utf8");
    const today = sheet.slice(sheet.indexOf("today.png\n"), sheet.indexOf("goal.png\n"));

    assert.match(
      today,
      /Sketch, drawn before it was built: !\[[^\]]+\]\(\.\.\/sketch\/sketch\.png\)/u,
    );

    assert.ok(!sheet.slice(sheet.indexOf("goal.png\n")).includes("Sketch, drawn"));

    assert.deepEqual(
      unsketched.map((id) => id.replace(/^.+\//u, "")),
      ["goal.png"],
    );
  });
});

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

  it("fails a screen the reader found new until its sketch is recorded and shown with it", async () => {
    const drawnNew = { ...CLEAN, scan: { ...FINE, new: true } };

    const { folder, repository } = await capturedScreens([
      { file: "update.png", read: drawnNew },
      { file: "today.png", read: { ...CLEAN, scan: FINE } },
    ]);

    const shown = [join(folder, "update.png"), join(folder, "today.png")];

    const check = async (manifests: string[], pictures = shown) =>
      checkPictures({ manifests, pictures, repository });

    const missing = await check([folder]);

    assert.deepEqual(
      missing.problems.map(({ kind, picture }) => [kind, picture]),
      [["no-sketch", join(folder, "update.png")]],
    );

    const sketches = sketched(repository, ["update"]);
    const sketch = join(sketches, "sketch.png");
    const hidden = await check([folder, sketches]);

    assert.deepEqual(hidden.problems, [
      { detail: sketch, kind: "sketch-not-shown", picture: join(folder, "update.png") },
    ]);

    assert.deepEqual(kinds(await check([folder, sketches], [...shown, sketch])), []);

    const copy = join(repository, "copy.png");
    cpSync(sketch, copy);

    assert.deepEqual(kinds(await check([folder, sketches], [...shown, copy])), []);
  });

  it("takes one sketch for a screen on several platforms, whatever order the folders load in", async () => {
    const drawnNew = { ...CLEAN, scan: { ...FINE, new: true } };

    const { folder, repository } = await capturedScreens([
      { file: "web-next.png", read: drawnNew },
      { file: "ios-next.png", read: drawnNew },
    ]);

    const sketchFolder = (name: string, sketches: Record<string, string[]>) => {
      const to = join(repository, name);
      mkdirSync(to, { recursive: true });

      const items = Object.entries(sketches).map(([text, screens]): ManifestItem => {
        writeFileSync(join(to, `${text}.png`), text);
        return { file: `${text}.png`, kind: "shot", screens, sha256: sha256(text), side: "sketch" };
      });

      writeFileSync(join(to, "capture.json"), JSON.stringify(items));
      return to;
    };

    const web = sketchFolder("web", { shared: ["web-next"] });
    const ios = sketchFolder("ios", { leftover: ["ios-next"], shared: ["ios-next"] });
    const screens = [join(folder, "web-next.png"), join(folder, "ios-next.png")];

    const check = async (manifests: string[], shown: string[]) =>
      kinds(await checkPictures({ manifests, pictures: [...screens, ...shown], repository }));

    assert.deepEqual(await check([folder, web, ios], [join(web, "shared.png")]), []);

    const orders = [
      [ios, folder, web],
      [folder, web, ios],
    ];

    const shown = [join(web, "shared.png"), join(ios, "leftover.png")];
    const results = await Promise.all(orders.map(async (manifests) => check(manifests, shown)));

    assert.deepEqual(results, [[], []]);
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
