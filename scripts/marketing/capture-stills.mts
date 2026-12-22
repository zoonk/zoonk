/* oxlint-disable no-console -- A CLI that reports what it captured. */
/**
 * Captures the public site's pictures from the studio: every product piece (`pieces.ts`) once per
 * language and theme, the lesson tools and the cast. Run it against `pnpm --filter studio studio`;
 * the demo routes call no model.
 *
 * pnpm --filter studio marketing:stills --base <studio URL> [--piece <name>] [--locale <code>]
 */
import { execFileSync } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";
import { z } from "zod";
import { SUPPORTED_LOCALES } from "../../packages/utils/src/locale.ts";
import { type Shots, captureScenePieces, captureTools, screenJobs } from "./capture-pieces.mts";
import { STILLS_ROOT } from "./still-capture.mts";

const MARKETING = join(STILLS_ROOT, "public/marketing");
const MANIFEST = join(STILLS_ROOT, "src/lib/public/pieces.json");
const AT_ONCE = 6;

/** What `--piece` takes for the pieces captured together: the tools and the cast, and the scenes. */
const TOOLS = "tools";
const SCENES = "scenes";

const fileSchema = z.object({ height: z.number(), src: z.string(), width: z.number() });
const shotsSchema = z.object({ dark: fileSchema, light: fileSchema });

const manifestSchema = z.object({
  screens: z.record(z.string(), z.record(z.string(), shotsSchema)),
  tools: z.record(z.string(), shotsSchema),
});

type Manifest = z.infer<typeof manifestSchema>;

const { values } = parseArgs({
  options: {
    base: { type: "string" },
    locale: { multiple: true, type: "string" },
    piece: { multiple: true, type: "string" },
  },
});

function sorted<Value>(record: Record<string, Value>): Record<string, Value> {
  return Object.fromEntries(Object.entries(record).toSorted(([a], [b]) => a.localeCompare(b)));
}

async function readManifest(): Promise<Manifest> {
  return manifestSchema.parse(JSON.parse(await readFile(MANIFEST, "utf8")));
}

async function writeCast(cast: Record<string, string>) {
  const folder = join(MARKETING, "cast");
  await rm(folder, { force: true, recursive: true });
  await mkdir(folder, { recursive: true });

  await Promise.all(
    Object.entries(cast).map(([name, svg]) => writeFile(join(folder, `${name}.svg`), svg)),
  );
}

async function main() {
  const { base } = values;

  if (!base) {
    throw new Error("Pass --base with the running studio URL.");
  }

  const wanted = (name: string) => !values.piece || values.piece.includes(name);
  const locales = values.locale ?? [...SUPPORTED_LOCALES];
  const everything = !values.piece && !values.locale;

  if (everything) {
    await rm(join(MARKETING, "stills"), { force: true, recursive: true });
  }

  const manifest: Manifest = everything ? { screens: {}, tools: {} } : await readManifest();

  const put = ({ locale, name, shots }: { locale: string; name: string; shots: Shots }) => {
    manifest.screens[name] = { ...manifest.screens[name], [locale]: shots };
    console.log(`${name} ${locale}`);
  };

  const browser = await chromium.launch();

  const jobs = [
    ...(wanted(TOOLS)
      ? [
          async () => {
            const { cast, tools } = await captureTools({ base, browser });
            manifest.tools = tools;
            await writeCast(cast);
          },
        ]
      : []),
    ...(wanted(SCENES)
      ? locales.map((locale) => async () => {
          const scenes = await captureScenePieces({ base, browser, locale });
          Object.entries(scenes).forEach(([name, shots]) => put({ locale, name, shots }));
        })
      : []),
    ...screenJobs({ base, browser, locales })
      .filter(({ name }) => wanted(name))
      .map(({ locale, name, run }) => async () => {
        const shots = await run().catch((error: unknown) => {
          throw new Error(`Couldn't capture ${name} in ${locale}`, { cause: error });
        });

        put({ locale, name, shots });
      }),
  ];

  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) {
        // oxlint-disable-next-line no-await-in-loop -- A fixed number of browser pages at once.
        await job();
      }
    }),
  );

  await browser.close();

  const screens = Object.fromEntries(
    Object.entries(sorted(manifest.screens)).map(([name, shots]) => [name, sorted(shots)]),
  );

  await mkdir(dirname(MANIFEST), { recursive: true });

  await writeFile(
    MANIFEST,
    `${JSON.stringify({ screens, tools: sorted(manifest.tools) }, null, 2)}\n`,
  );

  execFileSync("pnpm", ["exec", "oxfmt", MANIFEST], { stdio: "inherit" });
}

await main();
