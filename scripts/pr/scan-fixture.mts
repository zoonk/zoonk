import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { checkFixture } from "./check-fixture.mts";
import { type CaptureItem, type ManifestItem, type Scan } from "./media.mts";

export const FINE: Scan = {
  first: "a ring, a row of marks, the black button",
  freeLines: [],
  new: false,
};

const SIZES = { laptop: { height: 900, width: 1440 }, phone: { height: 844, width: 390 } };

/** Each shot is a real picture of its own, a phone's unless its name says laptop: the scan goes by a picture's size. */
export async function capturedScreens(items: (Partial<CaptureItem> & { file: string })[]) {
  const fixture = checkFixture();

  const drawn = await Promise.all(
    items.map(async ({ file }, index) =>
      sharp({
        create: {
          background: `hsl(${index}00, 60%, 80%)`,
          channels: 3,
          ...SIZES[file.startsWith("laptop") ? "laptop" : "phone"],
        },
      })
        .png()
        .toBuffer(),
    ),
  );

  const shots = items.map((item, index) =>
    fixture.shot({
      read: undefined,
      scale: 1,
      sha256: createHash("sha256")
        .update(drawn[index] ?? "")
        .digest("hex"),
      ...item,
    }),
  );

  const capture = fixture.capture(shots);

  for (const [index, { file }] of shots.entries()) {
    writeFileSync(join(capture.folder, file), drawn[index] ?? "");
  }

  return { ...capture, built: fixture.current, repository: fixture.repository };
}

export function sketched(repository: string, screens: string[]): string {
  const folder = join(repository, "sketch");
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "sketch.png"), "the sketch");

  const item: ManifestItem = {
    file: "sketch.png",
    kind: "shot",
    screens,
    sha256: createHash("sha256").update("the sketch").digest("hex"),
    side: "sketch",
  };

  writeFileSync(join(folder, "capture.json"), JSON.stringify([item]));
  return folder;
}
