import path from "node:path";
import { SOURCE_FOLDERS } from "./app-sources.mts";
import {
  FORMATTING_MODULE,
  FORMATTING_SEVERITY,
  scanCorePurity,
  scanFormatting,
} from "./formatting-rules.mts";

const root = path.join(import.meta.dirname, "..");

const [formattingViolations, purityViolations] = await Promise.all([
  Promise.all(
    [...SOURCE_FOLDERS, "ZoonkCore/Sources"].map(async (prefix) => {
      const found = await scanFormatting(path.join(root, prefix));
      return found.map((violation) => ({ ...violation, prefix }));
    }),
  ),
  scanCorePurity(path.join(root, "ZoonkCore/Sources")),
]);

const violations = formattingViolations.flat();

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
