import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { appRelease } from "./app-release.mts";
import { storeLanguages } from "./store-notes.mts";

/** A prerelease only keeps the file: production ships releases alone, and no workflow reads its tag. */
const RELEASE = "store-pictures";

/** The sizes Apple files under each device. Duo has two: its open screen and its cover. */
const DEVICES = { duo: ["2007x2853", "1398x2034"], ipad: ["2064x2752"], iphone: ["1206x2622"] };
const ARTWORK = { header: ["3840x1646"], search: ["3840x2560"] };
const PER_DEVICE = 10;
const HASH_LENGTH = 10;
const PNG_WIDTH_OFFSET = 16;
const PNG_HEIGHT_OFFSET = 20;

export type Picture = { from: string; size: string; to: string };

/** A PNG's pixels, from the header every PNG starts with. */
function pngSize(file: string): string {
  const png = readFileSync(file);
  return `${png.readUInt32BE(PNG_WIDTH_OFFSET)}x${png.readUInt32BE(PNG_HEIGHT_OFFSET)}`;
}

function pngs(folder: string): string[] {
  try {
    return readdirSync(folder)
      .filter((name) => name.endsWith(".png"))
      .toSorted();
  } catch {
    return [];
  }
}

/** The name carries the content, so a picture Apple already has is never uploaded twice. */
function hashed(file: string): string {
  const hash = createHash("sha256").update(readFileSync(file)).digest("hex").slice(0, HASH_LENGTH);
  return `${basename(file, ".png")}-${hash}.png`;
}

/** Every App Store picture the capture script wrote in `<folder>/<locale>/default/`, and where fastlane looks for it. */
export function collect(folder: string): Picture[] {
  return storeLanguages("ios").flatMap((locale) => {
    const listing = join(folder, locale, "default");

    const screenshots = Object.keys(DEVICES).flatMap((device) =>
      pngs(join(listing, device)).map((name) => {
        const from = join(listing, device, name);

        return {
          from,
          size: pngSize(from),
          to: join("screenshots", locale, `${device}-${hashed(from)}`),
        };
      }),
    );

    const artwork = pngs(listing).map((name) => {
      const from = join(listing, name);
      return { from, size: pngSize(from), to: join("artwork", locale, hashed(from)) };
    });

    return [...screenshots, ...artwork];
  });
}

/** What keeps a set from being finished. Apple takes 10 screenshots per device, and shows an old one for a missing one. */
export function problems(pictures: Picture[]): string[] {
  const expected = storeLanguages("ios").flatMap((locale) => [
    ...Object.entries(DEVICES).map(([device, sizes]) => ({
      count: PER_DEVICE,
      prefix: join("screenshots", locale, `${device}-`),
      sizes,
    })),
    ...Object.entries(ARTWORK).map(([slot, sizes]) => ({
      count: 1,
      prefix: join("artwork", locale, `${slot}-`),
      sizes,
    })),
  ]);

  return expected.flatMap(({ count, prefix, sizes }) => {
    const found = pictures.filter((picture) => picture.to.startsWith(prefix));
    const wrong = found.filter((picture) => !sizes.includes(picture.size));

    return [
      ...(found.length === count ? [] : [`${prefix}* has ${found.length} of ${count} pictures.`]),
      ...wrong.map((picture) => `${picture.from} is ${picture.size}, not ${sizes.join(" or ")}.`),
    ];
  });
}

function gh(...args: string[]): void {
  execFileSync("gh", args, { stdio: "inherit" });
}

function publish(folder: string, version: string): void {
  appRelease(`v${version}`);

  const pictures = collect(folder);
  const found = problems(pictures);

  if (found.length > 0) {
    throw new Error(
      `These pictures aren't finished, so the next release keeps the current ones:\n${found.join("\n")}`,
    );
  }

  const work = mkdtempSync(join(tmpdir(), "store-pictures-"));

  try {
    const set = join(work, "set");

    for (const { from, to } of pictures) {
      mkdirSync(dirname(join(set, to)), { recursive: true });
      copyFileSync(from, join(set, to));
    }

    writeFileSync(join(set, "from.txt"), `${version}\n`);
    const archive = join(work, "apple.tar");

    execFileSync("tar", ["-cf", archive, "-C", set, "."], {
      env: { ...process.env, COPYFILE_DISABLE: "1" },
    });

    gh("release", "upload", RELEASE, archive, "--clobber");
  } finally {
    rmSync(work, { force: true, recursive: true });
  }
}

if (import.meta.main) {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { from: { type: "string" } },
  });

  const [folder] = positionals;

  if (!folder || !values.from) {
    throw new Error(
      "Use `pnpm store:pictures <folder>/apple --from <first version with these screens, such as 2.17.0>`.",
    );
  }

  publish(folder, values.from);
}
