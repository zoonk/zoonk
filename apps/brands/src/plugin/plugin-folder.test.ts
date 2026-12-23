import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, onTestFinished } from "vitest";
import { writePlugin } from "./plugin-folder";

describe(writePlugin, () => {
  it("keeps what's beside its own files, and takes away only what an earlier version wrote", async () => {
    const around = await mkdtemp(join(tmpdir(), "plugin-"));
    const folder = join(around, "copy");

    onTestFinished(() => rm(around, { recursive: true }));
    await writePlugin(folder);

    const own = await readdir(folder, { recursive: true });
    const written = await readFile(join(folder, ".plugin-files"), "utf8");

    await mkdir(join(folder, ".github"));

    await Promise.all([
      writeFile(join(around, "outside.md"), "Mine"),
      writeFile(join(folder, "notes.md"), "Mine"),
      writeFile(join(folder, ".github/release.yml"), "Mine"),
      writeFile(join(folder, "skills/mine.md"), "Mine"),
      writeFile(join(folder, "old.json"), "{}"),
      writeFile(join(folder, "plugin.json"), "{}"),
      writeFile(join(folder, ".plugin-files"), `${written}old.json\n../outside.md\n`),
    ]);

    await writePlugin(folder);

    const mine = [".github", ".github/release.yml", "notes.md", "skills/mine.md"];
    const now = await readdir(folder, { recursive: true });

    expect(now.toSorted()).toStrictEqual([...own, ...mine].toSorted());
    await expect(readdir(around)).resolves.toContain("outside.md");
  });
});
