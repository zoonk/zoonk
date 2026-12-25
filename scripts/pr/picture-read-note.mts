import { execFile } from "node:child_process";
import { stat } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { promisify } from "node:util";

export type PictureRead = { changedSince: string[]; read: boolean };

const execFileAsync = promisify(execFile);

const ROOT = resolve(import.meta.dirname, "../..");
const SHEET = join(ROOT, "tmp/pr-media/read/READ.md");

const SHOWN_FILES = 5;

const SCREEN_FILE = /\.(?:css|kt|swift|tsx)$/u;

const NEVER_ON_SCREEN =
  /(?:^|\/)(?:e2e|scripts|_browser-tests|Testing|src\/test\w*|\w+Tests)\/|\.test\./u;

const PICTURE = /!\[|<img\b|user-attachments\/assets\//u;

async function git(args: string[]): Promise<string> {
  const { stdout } = await execFileAsync("git", args, { cwd: ROOT, encoding: "utf8" });

  return stdout.trim();
}

/** When a file was last written, or null when it isn't there. */
async function writtenAt(path: string): Promise<number | null> {
  try {
    const { mtimeMs } = await stat(path);
    return mtimeMs;
  } catch {
    return null;
  }
}

/**
 * The PR's screen files edited after its pictures' last reading sheet was written, by the files' own
 * times, since pictures are kept wherever an agent saved them. Null when there is nothing to say: a
 * body with no pictures, or a checkout that isn't on the PR's head.
 */
export async function readPictureRead({
  baseRef,
  body,
  headSha,
}: {
  baseRef: string;
  body: string;
  headSha: string;
}): Promise<PictureRead | null> {
  if (!PICTURE.test(body) || (await git(["rev-parse", "HEAD"])) !== headSha) {
    return null;
  }

  const diff = await git(["diff", "--name-only", "--diff-filter=d", `origin/${baseRef}...HEAD`]);

  const screens = diff
    .split("\n")
    .filter((file) => SCREEN_FILE.test(file) && !NEVER_ON_SCREEN.test(file));

  const sheetAt = await writtenAt(SHEET);

  if (sheetAt === null) {
    return screens.length === 0 ? null : { changedSince: [], read: false };
  }

  const edited = await Promise.all(
    screens.map(async (file) => {
      const fileAt = await writtenAt(join(ROOT, file));
      return fileAt !== null && fileAt > sheetAt ? [file] : [];
    }),
  );

  return { changedSince: edited.flat(), read: true };
}

/** It informs and never holds the PR, since a screen's file can change with nothing a learner sees. */
export function pictureReadNote(pictures: PictureRead | null): string | null {
  if (pictures === null || (pictures.read && pictures.changedSince.length === 0)) {
    return null;
  }

  if (!pictures.read) {
    return "The body shows pictures, and `pnpm pr:read-sheet` hasn't run in this checkout. Unless an agent that built none of these screens already read them, have them read before you hand back (zoonk-commit, references/picture-read.md).";
  }

  const { changedSince } = pictures;

  const shown = changedSince
    .slice(0, SHOWN_FILES)
    .map((file) => basename(file))
    .join(", ");

  const more = changedSince.length - SHOWN_FILES;

  return `Screens changed after their pictures were last read: ${shown}${more > 0 ? ` and ${more} more` : ""}. If a learner sees any difference, whoever asked for it, retake those pictures and have the retakes read before you hand back (zoonk-commit, references/picture-read.md, step 4).`;
}
