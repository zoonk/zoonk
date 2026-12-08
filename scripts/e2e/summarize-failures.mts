import { appendFile, readFile, readdir } from "node:fs/promises";
import { join, relative } from "node:path";

const ERROR_CONTEXT_FILE = "error-context.md";
const DEFAULT_MAX_BYTES = 120_000;
const PER_FILE_LIMIT = 20_000;

export async function findErrorContexts(directory: string): Promise<string[]> {
  try {
    const entries = await readdir(directory, { recursive: true, withFileTypes: true });

    return entries
      .filter((entry) => entry.isFile() && entry.name === ERROR_CONTEXT_FILE)
      .map((entry) => join(entry.parentPath, entry.name))
      .toSorted((left, right) => left.localeCompare(right));
  } catch {
    return [];
  }
}

export async function buildFailureSummary({
  directory,
  heading,
  maxBytes = DEFAULT_MAX_BYTES,
}: {
  directory: string;
  heading: string;
  maxBytes?: number;
}): Promise<string> {
  const files = await findErrorContexts(directory);

  if (files.length === 0) {
    return "";
  }

  const contents = await Promise.all(
    files.map(async (path) => ({
      content: await readFile(path, "utf8"),
      label: relative(directory, path),
    })),
  );

  const sections: string[] = [
    `## ${heading} (${files.length} failure context${files.length === 1 ? "" : "s"})\n`,
  ];

  const budget = { remaining: maxBytes };

  for (const { content, label } of contents) {
    if (budget.remaining <= 0) {
      sections.push(`\n_Truncated remaining failure contexts to stay within summary limits._\n`);
      break;
    }

    const clipped =
      content.length > PER_FILE_LIMIT
        ? `${content.slice(0, PER_FILE_LIMIT)}\n\n_(truncated)_`
        : content;

    const block = `\n<details>\n<summary><code>${label}</code></summary>\n\n${clipped.trim()}\n\n</details>\n`;

    sections.push(block);
    budget.remaining -= block.length;
  }

  return sections.join("");
}

if (import.meta.main) {
  const [directory, heading = "Playwright failure context"] = process.argv.slice(2);

  if (!directory) {
    throw new Error("Usage: node scripts/e2e/summarize-failures.mts <test-results-dir> [heading]");
  }

  const summary = await buildFailureSummary({ directory, heading });
  const target = process.env.GITHUB_STEP_SUMMARY;

  if (summary && target) {
    await appendFile(target, summary, "utf8");
  }
}
