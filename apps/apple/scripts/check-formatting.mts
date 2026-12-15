import path from "node:path";
import {
  FORMATTING_MODULE,
  FORMATTING_SEVERITY,
  scanCorePurity,
  scanFormatting,
} from "./formatting-rules.mts";

const root = path.join(import.meta.dirname, "..");

const [appViolations, coreFormattingViolations, purityViolations] = await Promise.all([
  scanFormatting(path.join(root, "Zoonk")),
  scanFormatting(path.join(root, "ZoonkCore/Sources")),
  scanCorePurity(path.join(root, "ZoonkCore/Sources")),
]);

const violations = [
  ...appViolations.map((violation) => ({ ...violation, prefix: "Zoonk" })),
  ...coreFormattingViolations.map((violation) => ({ ...violation, prefix: "ZoonkCore/Sources" })),
];

for (const violation of violations) {
  process.stderr.write(
    `${violation.prefix}/${violation.file}:${violation.line}: ${FORMATTING_SEVERITY}: CentralizedFormatting: ${violation.call} belongs in ${FORMATTING_MODULE}\n`,
  );
}

for (const violation of purityViolations) {
  process.stderr.write(
    `ZoonkCore/Sources/${violation.file}:${violation.line}: error: ZoonkCorePurity: ${violation.call} — ${violation.reason}\n`,
  );
}

process.stdout.write(
  `CentralizedFormatting: ${violations.length} Apple violations (${FORMATTING_SEVERITY})\n`,
);

if ((FORMATTING_SEVERITY === "error" && violations.length > 0) || purityViolations.length > 0) {
  process.exitCode = 1;
}
