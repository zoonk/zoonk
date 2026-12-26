import path from "node:path";
import { SOURCE_FOLDERS } from "./app-sources.mts";
import {
  FORMATTING_MODULE,
  corePurityViolations,
  formattingViolations,
  scanSwift,
} from "./formatting-rules.mts";

const root = path.join(import.meta.dirname, "..");

const coreSources = path.join(root, "ZoonkCore/Sources");

const violations = [...SOURCE_FOLDERS, "ZoonkCore/Sources"].flatMap((prefix) =>
  scanSwift(path.join(root, prefix), formattingViolations).map((violation) => ({
    ...violation,
    prefix,
  })),
);

const purityViolations = scanSwift(coreSources, corePurityViolations);

for (const violation of violations) {
  process.stderr.write(
    `${violation.prefix}/${violation.file}:${violation.line}: error: CentralizedFormatting: ${violation.call} belongs in ${FORMATTING_MODULE}\n`,
  );
}

for (const violation of purityViolations) {
  process.stderr.write(
    `ZoonkCore/Sources/${violation.file}:${violation.line}: error: ZoonkCorePurity: ${violation.call} — ${violation.reason}\n`,
  );
}

process.stdout.write(`CentralizedFormatting: ${violations.length} Apple violations\n`);

if (violations.length > 0 || purityViolations.length > 0) {
  process.exitCode = 1;
}
