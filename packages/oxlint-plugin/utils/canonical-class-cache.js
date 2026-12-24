import { createHash } from "node:crypto";
import { globSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const DIRECTORY = join(ROOT, "node_modules/.cache/zoonk-lint");

/** A class's canonical spelling follows our stylesheets and the installed Tailwind packages, and nothing else. */
function hashInputs(stylesDirectory) {
  const hash = createHash("sha256").update(readFileSync(join(ROOT, "pnpm-lock.yaml")));

  for (const file of globSync("**/*.css", { cwd: stylesDirectory }).toSorted()) {
    hash.update(`\0${file}\0`).update(readFileSync(join(stylesDirectory, file)));
  }

  return hash.digest("hex");
}

function readEntries({ inputs, path }) {
  try {
    const cache = JSON.parse(readFileSync(path, "utf8"));
    return cache.inputs === inputs ? cache.entries : [];
  } catch {
    return [];
  }
}

/**
 * Canonical spellings from earlier runs. Tailwind spends seconds working out a repository's classes
 * and forgets them when the process ends.
 */
export function openCanonicalClassCache(stylesDirectory) {
  const path = join(DIRECTORY, "canonical-classes.json");
  const inputs = hashInputs(stylesDirectory);
  const classNames = new Map(readEntries({ inputs, path }));
  const known = classNames.size;

  process.once("exit", () => {
    if (classNames.size === known) {
      return;
    }

    // Another lint can run in this checkout, so the file appears whole or not at all.
    const draft = `${path}.${process.pid}`;
    mkdirSync(DIRECTORY, { recursive: true });
    writeFileSync(draft, JSON.stringify({ entries: [...classNames], inputs }));
    renameSync(draft, path);
  });

  return classNames;
}
