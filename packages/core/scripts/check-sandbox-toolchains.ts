import { safeAsync } from "@zoonk/utils/error";
import { PINNED_SANDBOX_TOOLCHAINS } from "../src/library/activities/programs/sandbox-toolchain-versions";
import { isToolchainOutdated, readReleaseVersion } from "./sandbox-toolchain-updates";

const REQUEST_TIMEOUT_MS = 15_000;
const COLUMN_WIDTH = 14;

type ToolchainSource = (typeof PINNED_SANDBOX_TOOLCHAINS)[keyof typeof PINNED_SANDBOX_TOOLCHAINS];

async function checkToolchain({
  language,
  source: { format, url, version: pinned },
}: {
  language: string;
  source: ToolchainSource;
}) {
  const { data: latest, error } = await safeAsync(async () => {
    const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    return readReleaseVersion({ format, release: await response.json() });
  });

  if (error) {
    process.stderr.write(`Could not check ${language} at ${url}: ${error.message}\n`);
    return { language, latest: "Unavailable", pinned, status: "Check failed" };
  }

  const outdated = isToolchainOutdated({ latest, pinned });
  return { language, latest, pinned, status: outdated ? "Outdated" : "Current" };
}

const toolchains = await Promise.all(
  Object.entries(PINNED_SANDBOX_TOOLCHAINS).map(([language, source]) =>
    checkToolchain({ language, source }),
  ),
);

const rows = [
  { language: "Language", latest: "Latest stable", pinned: "Pinned", status: "Status" },
  ...toolchains,
];

for (const { language, pinned, latest, status } of rows) {
  process.stdout.write(
    `${language.padEnd(COLUMN_WIDTH)}${pinned.padEnd(COLUMN_WIDTH)}${latest.padEnd(COLUMN_WIDTH)}${status}\n`,
  );
}

process.exitCode = toolchains.some(({ status }) => status !== "Current") ? 1 : 0;
