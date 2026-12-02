import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { SOUNDS, type SoundName } from "../../packages/ui/src/lib/sound-score.ts";
import { KOTLIN_FILE, SOUND_FOLDERS, SWIFT_FILE, writeSounds } from "./render.mts";
import { loudness, peak, referenceChime, renderSound } from "./synth.mts";

const repoRoot = fileURLToPath(new URL("../../", import.meta.url));
const rendered = mkdtempSync(join(tmpdir(), "zoonk-sounds-"));
const names = Object.keys(SOUNDS).filter((name): name is SoundName => name in SOUNDS);

writeSounds(rendered);

afterAll(() => {
  rmSync(rendered, { force: true, recursive: true });
});

function soundFiles(root: string, folder: string, prefix: string): string[] {
  return readdirSync(join(root, folder))
    .filter((file) => file.startsWith(prefix) && file.endsWith(".wav"))
    .toSorted();
}

describe("the apps' sounds", () => {
  it.each(SOUND_FOLDERS)("$folder holds every sound of the score and no other", (place) => {
    expect(soundFiles(repoRoot, place.folder, place.prefix)).toStrictEqual(
      names.map((name) => `${place.prefix}${name}.wav`).toSorted(),
    );
  });

  it.each(
    SOUND_FOLDERS.flatMap((place) =>
      names.map((name) => ({ file: join(place.folder, `${place.prefix}${name}.wav`), name })),
    ),
  )("$file is the score's $name, rendered now (run pnpm sounds)", ({ file }) => {
    expect(readFileSync(join(repoRoot, file)).equals(readFileSync(join(rendered, file)))).toBe(
      true,
    );
  });

  it.each([SWIFT_FILE, KOTLIN_FILE])("%s lists the score's sounds (run pnpm sounds)", (file) => {
    expect(readFileSync(join(repoRoot, file), "utf8")).toBe(
      readFileSync(join(rendered, file), "utf8"),
    );
  });

  it.each(names)("%s stays as quiet as today's chimes and never clips", (name) => {
    const samples = renderSound(name);
    const reference = loudness(referenceChime());

    expect(peak(samples)).toBeLessThan(0.5);
    expect(loudness(samples) / reference).toBeLessThan(10 ** (2 / 20));
  });
});
