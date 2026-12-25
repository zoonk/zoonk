import path from "node:path";
import {
  FORMATTING_MODULE,
  corePurityViolations,
  formattingViolations,
  scanSwift,
} from "./formatting-rules.mts";

const root = path.join(import.meta.dirname, "..");

const coreSources = path.join(root, "ZoonkCore/Sources");
const appViolations = scanSwift(path.join(root, "Zoonk"), formattingViolations);
const coreFormattingViolations = scanSwift(coreSources, formattingViolations);
const purityViolations = scanSwift(coreSources, corePurityViolations);

const violations = [
  ...appViolations.map((violation) => ({ ...violation, prefix: "Zoonk" })),
  ...coreFormattingViolations.map((violation) => ({ ...violation, prefix: "ZoonkCore/Sources" })),
];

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
