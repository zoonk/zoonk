/* oxlint-disable no-console -- Report what the CLI wrote. */
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";
import { saveClip } from "./social/clip.mts";
import { captureSteps } from "./social/lesson-steps.mts";
import { type Lang, capturePieces } from "./social/pieces.mts";
import { covers, saveStills, stills } from "./social/stills.mts";
import { captureArt, captureMotion } from "./store/capture-art.mts";
import { captureScenes } from "./store/capture-scenes.mts";

const { values } = parseArgs({
  options: {
    base: { type: "string" },
    covers: { type: "boolean" },
    lang: { multiple: true, type: "string" },
    out: { type: "string" },
    post: { multiple: true, type: "string" },
  },
});

const { out } = values;

if (!values.base || !out || !isAbsolute(out)) {
  throw new Error("Pass --base <studio URL> and --out <absolute folder>");
}

const base = values.base.replace(/\/$/u, "");
const langs = (["en", "pt"] as const).filter((lang) => values.lang?.includes(lang) ?? true);
const clips = !values.covers && (values.post?.includes("clip") ?? true);
const drawsStills = values.covers || (values.post?.some((id) => id !== "clip") ?? true);
const source = await mkdtemp(join(tmpdir(), "zoonk-social-"));
const browser = await chromium.launch();

async function capture(lang: Lang) {
  const where = { base, browser, lang, out: join(source, lang) };

  if (drawsStills) {
    await captureScenes({ ...where, locale: lang, markets: [], only: ["goal.plan"] });
    await capturePieces(where);
  }

  if (clips) {
    await captureSteps({ ...where, out: join(where.out, "clip") });
  }
}

try {
  const art = { base, browser, out: join(source, "art") };
  await mkdir(art.out, { recursive: true });
  await Promise.all([captureArt(art), captureMotion(art), ...langs.map((lang) => capture(lang))]);

  for (const lang of langs) {
    const folder = join(out, lang);

    if (drawsStills) {
      const pictures = values.covers
        ? covers({ lang, source })
        : stills({ lang, only: values.post, source });

      // oxlint-disable-next-line no-await-in-loop -- One language at a time on a shared machine.
      await saveStills({ browser, out: folder, pictures });
      console.log(`${pictures.length} pictures in ${folder}`);
    }

    if (clips) {
      // oxlint-disable-next-line no-await-in-loop -- As above.
      await saveClip({ browser, lang, out: folder, source });
      console.log(`3 clips in ${folder}`);
    }
  }
} finally {
  await browser.close();
  await rm(source, { force: true, recursive: true });
}
