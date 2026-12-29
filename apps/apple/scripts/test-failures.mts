import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

type Summary = {
  testFailures?: { failureText: string; targetName: string; testIdentifierString: string }[];
};

/** `xcodebuild -quiet` names a test that failed and leaves why in the result bundle. */
export function printTestFailures(resultBundle: string) {
  if (!existsSync(resultBundle)) {
    return;
  }

  const { status, stderr, stdout } = spawnSync(
    "xcrun",
    ["xcresulttool", "get", "test-results", "summary", "--path", resultBundle],
    { encoding: "utf8" },
  );

  if (status !== 0) {
    process.stderr.write(`Could not read ${resultBundle}: ${stderr}\n`);
    return;
  }

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Xcode writes this summary.
  const { testFailures = [] } = JSON.parse(stdout) as Summary;

  for (const { failureText, targetName, testIdentifierString } of testFailures) {
    process.stderr.write(`\n${targetName}/${testIdentifierString}\n${failureText}\n`);
  }

  if (testFailures.length > 0) {
    process.stderr.write(`\nFull results: ${path.resolve(resultBundle)}\n`);
  }
}

if (import.meta.main && process.argv[2]) {
  printTestFailures(process.argv[2]);
}
