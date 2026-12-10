/* oxlint-disable no-console -- This CLI prints where the capture went and how to attach it. */
import { join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { VIEWPORT_NAMES } from "../verify/viewports.mts";
import { captureFrom } from "./capture-side.mts";
import { SIDES, buildOf } from "./media.mts";
import { writeSection } from "./section.mts";

const repository = resolve(import.meta.dirname, "../..");

const USAGE = `Usage: pnpm pr:capture <before|after> <path...> [options]
       pnpm pr:capture <before|after> --steps <file> [options]

Captures an app the same way on each side of a change and writes tmp/pr-media/media.md, the PR's
before-and-after section, once pnpm pr:media check passes on every file it links: an after
picture needs this checkout's current build from pnpm start and a read (pnpm pr:media tiles,
then pnpm pr:media read). Each shot's layout is measured on the page as shot, by the alignment
checks, into the side's alignment.json; the check fails an after side on what they leave
unresolved. zoonk-commit's "Show the change" says when and how.

  --email <address>   sign in as this learner, with the newest code in the dev mailbox
  --steps <file>      run the file's default export, async ({ page, shot }) => {...}, instead of
                      visiting paths; shot(name, { settle: false }) shoots without waiting
  --wait              replay a running generation for the single path from dev:persona
                      --state plan-building (requires --email)
  --video             also record each screen while it runs, as an MP4 with FFmpeg,
                      or as WebM without it
  --viewports <list>  phone,laptop by default (${VIEWPORT_NAMES.join(", ")})
  --schemes <list>    light by default (light, dark)
  --app <name>        the app to capture: main by default, or another such as api or admin
  --url <url>         the app's URL, this checkout's by default
  --out <dir>         tmp/pr-media by default`;

function readArguments() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        app: { default: "main", type: "string" },
        email: { type: "string" },
        help: { default: false, short: "h", type: "boolean" },
        out: { default: join(repository, "tmp/pr-media"), type: "string" },
        schemes: { default: "light", type: "string" },
        steps: { type: "string" },
        url: { type: "string" },
        video: { default: false, type: "boolean" },
        viewports: { default: "phone,laptop", type: "string" },
        wait: { default: false, type: "boolean" },
      },
    });
  } catch (error) {
    throw new Error(`${String(error)}\n\n${USAGE}`, { cause: error });
  }
}

async function capture({ positionals, values }: ReturnType<typeof readArguments>) {
  const [sideName, ...paths] = positionals;
  const side = SIDES.find((name) => name === sideName);

  if (!side || paths.length > 0 === Boolean(values.steps)) {
    throw new Error(`Name a side, then paths or --steps, not both.\n\n${USAGE}`);
  }

  const out = resolve(values.out);

  const { baseUrl, items } = await captureFrom({
    checkout: repository,
    options: { ...values, paths },
    out,
    side,
  });

  const unbound = items.filter((item) => buildOf(item).id === "unknown").length;
  const { report, written } = await writeSection({ out, repository });

  console.log(
    [
      `${side}: ${items.length} files from ${baseUrl} in ${relative(repository, join(out, side))}`,
      unbound > 0 &&
        `${unbound} of them came from a server that isn't this checkout's current ${values.app} build, so their build is unknown.`,
      report,
    ]
      .filter(Boolean)
      .join("\n"),
  );

  if (!written) {
    process.exitCode = 1;
  }
}

const parsed = readArguments();

if (parsed.values.help) {
  console.log(USAGE);
} else {
  await capture(parsed);
}
