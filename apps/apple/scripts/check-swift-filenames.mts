import { globSync } from "node:fs";
import path from "node:path";

const roots = process.argv.slice(2);

if (roots.length === 0) {
  throw new Error("Run `make -C apps/apple formatting-check` to check the Apple Swift sources.");
}

const files = roots.flatMap((root) =>
  globSync(root.endsWith(".swift") ? root : `${root}/**/*.swift`),
);

if (files.length === 0) {
  throw new Error(
    `No Swift files under ${roots.join(", ")}. Run it from apps/apple through \`make formatting-check\`.`,
  );
}

// SwiftPM requires every package manifest to be named Package.swift.
const byName = Map.groupBy(
  new Set(files.filter((file) => path.basename(file) !== "Package.swift")),
  (file) => path.basename(file),
);

for (const [name, matches] of byName) {
  if (matches.length > 1) {
    process.stderr.write(
      `Duplicate Swift filename ${name}. Rename files until each has a unique name:\n  ${matches.toSorted().join("\n  ")}\n`,
    );

    process.exitCode = 1;
  }
}
