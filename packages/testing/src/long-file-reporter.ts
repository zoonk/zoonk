import { type Reporter } from "vitest/node";

const MS_PER_SECOND = 1000;

/** CI's slower machines take twice as long as the others, and a file that's fine stays under this there too. */
const MOST_SECONDS = 120;

/** Fails CI's run for a file that takes too long, since CI splits a suite by whole files and waits for the longest. */
export function longFileReporter({ most = MOST_SECONDS }: { most?: number } = {}): Reporter {
  return {
    onTestModuleEnd: (testModule) => {
      const seconds = Math.round(testModule.diagnostic().duration / MS_PER_SECOND);

      if (!process.env.CI || seconds <= most) {
        return;
      }

      process.exitCode = 1;

      process.stderr.write(
        `\n${testModule.relativeModuleId} took ${seconds} s, over the ${most} a file may take in CI. Find what its tests spend it on, or split the file, or run it in parts as Core's vitest.config.mts does with a-company-at-random.test.ts.\n`,
      );
    },
  };
}
