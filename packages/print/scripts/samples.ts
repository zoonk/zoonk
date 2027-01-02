import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { SAMPLES } from "../src/samples/samples";
import { printSet } from "../src/server/print-set";

/** `pnpm --filter @zoonk/print samples <folder>` prints one of each document, to look at and to check. */
const folder = resolve(process.env.INIT_CWD ?? ".", process.argv[2] ?? "tmp/print-samples");
await mkdir(folder, { recursive: true });

await Promise.all(
  SAMPLES.map(async ({ items, lang, name, sides, title }) => {
    const { missing, pdf } = await printSet({ items, lang, sides, title });

    if (!pdf || missing.length > 0) {
      throw new Error(`${name} didn't print.`, { cause: missing[0]?.error });
    }

    await writeFile(join(folder, `${name}.pdf`), pdf);
    process.stdout.write(`${name}.pdf\n`);
  }),
);
