import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import sharp from "sharp";
import { describe, it } from "vitest";
import { type CaptureItem, type ManifestItem, type Read, readManifest, readOf } from "./media.mts";
import { parseFindings, recordReads } from "./read.mts";
import { writeReadingSheet } from "./tiles.mts";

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

    assert.ok(sheet.includes("--gone <id> --gone <id> --still <id> "));
    assert.ok(sheet.includes("one id per flag"));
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
});
