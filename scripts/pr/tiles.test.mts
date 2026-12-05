import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, renameSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import sharp from "sharp";
import { describe, it } from "vitest";
import { type CaptureItem, type ManifestItem, type Read, readManifest, readOf } from "./media.mts";
import { parseFindings, recordReads } from "./read.mts";
import { tileBoxes, writeReadingSheet } from "./tiles.mts";

const PIXELS = 1_150_000;
const SIDE = 1568;
const PHONE = { height: 2532, width: 1170 };
const WIDE = { height: 1440, width: 2560 };

function covers(tiles: ReturnType<typeof tileBoxes>, width: number, height: number): boolean {
  return [0, Math.floor(width / 2), width - 1].every((x) =>
    [0, Math.floor(height / 2), height - 1].every((y) =>
      tiles.some((t) => x >= t.left && x < t.left + t.width && y >= t.top && y < t.top + t.height),
    ),
  );
}

describe("cutting a picture into tiles a reader sees at original size", () => {
  it("leaves a picture that already fits whole", () => {
    assert.deepEqual(tileBoxes({ height: 844, width: 390 }), [
      { height: 844, left: 0, top: 0, width: 390 },
    ]);
  });

  it("cuts a tall phone picture into full-width strips that overlap and stay under the limits", () => {
    const tiles = tileBoxes(PHONE);

    const overlapping = tiles
      .slice(1)
      .every((tile, index) => tile.top < (tiles[index]?.top ?? 0) + (tiles[index]?.height ?? 0));

    assert.equal(tiles.length, 3);
    assert.ok(tiles.every((tile) => tile.width === PHONE.width));
    assert.ok(tiles.every((tile) => tile.width * tile.height <= PIXELS));
    assert.ok(overlapping);
    assert.ok(covers(tiles, PHONE.width, PHONE.height));
  });

  it("splits a picture wider than a side's limit into columns too", () => {
    const tiles = tileBoxes(WIDE);

    assert.ok(tiles.every((tile) => tile.width <= SIDE && tile.height <= SIDE));
    assert.ok(tiles.every((tile) => tile.width * tile.height <= PIXELS));
    assert.ok(covers(tiles, WIDE.width, WIDE.height));
  });
});

/** An after or before record of a phone picture of `name`. */
function item(name: string, side: CaptureItem["side"]): CaptureItem {
  return {
    build: { app: "main", commit: "c0ffee", id: "build" },
    file: `${name}.png`,
    kind: "shot",
    locale: "en",
    name,
    platform: "web",
    pointer: "coarse",
    scale: 3,
    scheme: "light",
    sha256: name,
    side,
    steps: "steps",
    viewport: "phone",
  };
}

/** A capture root with a before and an after of `today`, and an after of a new screen. */
async function capturedRoot({
  after = [item("today", "after"), item("goal", "after")],
  before = [item("today", "before")] as ManifestItem[],
} = {}) {
  const root = mkdtempSync(join(tmpdir(), "pr-media-sheet-"));

  const png = await sharp({ create: { background: "#fff", channels: 4, height: 40, width: 40 } })
    .png()
    .toBuffer();

  const sides = { after, before };

  for (const [side, items] of Object.entries(sides)) {
    mkdirSync(join(root, side));
    writeFileSync(join(root, side, "capture.json"), JSON.stringify(items));

    const files = items.flatMap((one) =>
      "retakes" in one ? [one.file, one.retakes?.file ?? []] : [one.file],
    );

    for (const file of files.flat()) {
      mkdirSync(join(root, side, dirname(file)), { recursive: true });
      writeFileSync(join(root, side, file), png);
    }
  }

  return root;
}

describe("the reader's sheet", () => {
  it("identifies the clean and unmeasured capture folders alongside readings with findings", async () => {
    const root = mkdtempSync(join(tmpdir(), "pr-media-measurement-"));

    const [clean, missing, flagged] = await Promise.all([
      capturedRoot({ before: [] }),
      capturedRoot({ before: [] }),
      capturedRoot({ before: [] }),
    ]);

    renameSync(clean, join(root, "clean"));
    renameSync(missing, join(root, "missing"));
    renameSync(flagged, join(root, "flagged"));
    writeFileSync(join(root, "clean/after/alignment.json"), JSON.stringify({ findings: [] }));

    writeFileSync(
      join(root, "flagged/after/alignment.json"),
      JSON.stringify({ findings: [{ level: "fail", message: "Rows are off their line" }] }),
    );

    const { path } = await writeReadingSheet({ root, sheet: join(root, "read") });
    const sheet = await readFile(path, "utf8");

    assert.ok(sheet.includes("- clean/after · Alignment checks ran and found nothing."));
    assert.ok(sheet.includes("- missing/after · No alignment.json."));
    assert.ok(sheet.includes("- flagged/after · fail: Rows are off their line"));
  });

  it("shows the before pictures only after the blind pass, for the sort", async () => {
    const root = await capturedRoot();
    const { path } = await writeReadingSheet({ root, sheet: join(root, "read") });
    const sheet = await readFile(path, "utf8");
    const sort = sheet.indexOf("## Then sort each finding");

    assert.ok(sort > sheet.indexOf("## Then the words"));
    assert.ok(sheet.indexOf("before/today.png") > sort);
    assert.ok(sheet.includes("- after/today.png: [before/today.png](../before/today.png)"));
    assert.match(sheet, /- after\/goal\.png: no before, so everything on it is this change's/u);
  });

  it("pairs the same scene within each persona's capture folder", async () => {
    const root = mkdtempSync(join(tmpdir(), "pr-media-personas-"));
    const [ana, pedro] = await Promise.all([capturedRoot(), capturedRoot()]);
    renameSync(ana, join(root, "ana"));
    renameSync(pedro, join(root, "pedro"));

    const { path } = await writeReadingSheet({ root, sheet: join(root, "read") });
    const sheet = await readFile(path, "utf8");

    assert.ok(
      sheet.includes("- ana/after/today.png: [ana/before/today.png](../ana/before/today.png)"),
    );

    assert.ok(
      sheet.includes(
        "- pedro/after/today.png: [pedro/before/today.png](../pedro/before/today.png)",
      ),
    );
  });

  it("asks only whether each finding on a retake is gone, and leaves out the pictures already read", async () => {
    const fixed = {
      commit: "c0ffee",
      id: "f-1",
      state: "fixed" as const,
      text: "The title is cut",
    };

    const earlier: Read = { at: "2026-11-14T12:00:00.000Z", by: "reader", findings: [fixed] };
    const retakes = { file: "earlier/today.png", read: { ...earlier, retake: true as const } };

    const root = await capturedRoot({
      after: [
        { ...item("today", "after"), retakes },
        { ...item("goal", "after"), read: earlier },
      ],
    });

    const { count, path, third } = await writeReadingSheet({ root, sheet: join(root, "read") });
    const sheet = await readFile(path, "utf8");

    assert.deepEqual([count, third], [1, 0]);
    assert.ok(sheet.includes("## Check the fixes"));

    assert.ok(
      sheet.includes("Read before: ![after/today.png, read before](../after/earlier/today.png)"),
    );

    assert.ok(
      sheet.includes("Found on the picture read before:\n- `f-1` The title is cut, marked fixed\n"),
    );

    assert.ok(sheet.includes("--gone <id>... --still <id>..."));
    assert.ok(!sheet.includes("## Then sort each finding"));
    assert.ok(!sheet.includes("goal"));
  });

  it("warns of a third round only when a checked fix didn't hold, whatever resolve did since", async () => {
    const open = { id: "o-1", state: "open" as const, text: "The title is cut" };
    const earlier: Read = { at: "2026-11-14T12:00:00.000Z", by: "reader", findings: [] };

    const found =
      parseFindings([
        { before: false, file: "after/today.png", misleads: false, rule: "E9", text: "New gap" },
      ]) ?? [];

    /** Reads the retake, then retakes it again with every kept finding marked fixed, as resolve does. */
    const nextRound = async (
      findings: Read["findings"],
      answers: { gone: string[]; still: string[] },
    ) => {
      const retakes = { file: "earlier/today.png", read: { ...earlier, findings } };
      const root = await capturedRoot({ after: [{ ...item("today", "after"), retakes }] });
      await recordReads({ answers, by: "reader", entries: findings.length > 0 ? [] : found, root });

      const [read] = ((await readManifest(join(root, "after"))) ?? []).flatMap(
        (one) => readOf(one) ?? [],
      );

      const fixed = (read?.findings ?? []).map((one) => ({
        ...one,
        commit: "c0ffee",
        state: "fixed" as const,
      }));

      const again = {
        file: "earlier/today.png",
        read: { ...read, at: earlier.at, by: "reader", findings: fixed },
      };

      writeFileSync(
        join(root, "after", "capture.json"),
        JSON.stringify([{ ...item("today", "after"), retakes: again }]),
      );

      const { third } = await writeReadingSheet({ root, sheet: join(root, "read") });
      return third;
    };

    assert.equal(await nextRound([], { gone: [], still: [] }), 0);
    assert.equal(await nextRound([open], { gone: [], still: ["o-1"] }), 1);
    assert.equal(await nextRound([open], { gone: ["o-1"], still: [] }), 0);
  });

  it("gives a whole read to a retake whose earlier picture was gone", async () => {
    const earlier: Read = { at: "2026-11-14T12:00:00.000Z", by: "reader", findings: [] };

    const root = await capturedRoot({
      after: [{ ...item("today", "after"), retakes: { read: earlier } }],
    });

    const { path } = await writeReadingSheet({ root, sheet: join(root, "read") });
    const sheet = await readFile(path, "utf8");

    assert.ok(sheet.includes("## 1. after/today.png"));
    assert.ok(!sheet.includes("## Check the fixes"));
  });

  it("gives two pictures whose names differ only in a separator their own tiles", async () => {
    const root = await capturedRoot({
      after: [item("screen-two", "after"), { ...item("two", "after"), file: "screen/two.png" }],
      before: [],
    });

    const { path } = await writeReadingSheet({ root, sheet: join(root, "read") });
    const sheet = await readFile(path, "utf8");

    const folders = new Set(
      sheet.matchAll(/\(tiles\/(?<folder>[^/]+)\/1\.png\)/gu).map((match) => match.groups?.folder),
    );

    assert.equal(folders.size, 2);
  });

  it("offers a registered before picture to match an after, and calls none new while one is left", async () => {
    const registered: ManifestItem = {
      file: "old-today.png",
      kind: "shot",
      platform: "web",
      sha256: "old",
      side: "before",
      source: "main at its last release",
    };

    const root = await capturedRoot({ after: [item("today", "after")], before: [registered] });
    const { path } = await writeReadingSheet({ root, sheet: join(root, "read") });
    const sheet = await readFile(path, "utf8");

    assert.ok(!sheet.includes("no before, so everything on it is this change's"));
    assert.ok(sheet.includes("[before/old-today.png](../before/old-today.png)"));
  });
});
