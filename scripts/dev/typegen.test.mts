import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { routeTypeInputs } from "./typegen.mts";

function app() {
  const directory = mkdtempSync(join(tmpdir(), "typegen-"));
  mkdirSync(join(directory, "src/app/today"), { recursive: true });
  mkdirSync(join(directory, "node_modules/next"), { recursive: true });
  writeFileSync(join(directory, "node_modules/next/package.json"), '{"version":"16.0.0"}');
  writeFileSync(join(directory, "next.config.ts"), "export default {};\n");
  writeFileSync(join(directory, "src/app/today/page.tsx"), "export default function Page() {}\n");
  return directory;
}

test("route types stay current while a page's content changes, and not when a route is added", () => {
  const directory = app();
  const before = routeTypeInputs(directory);

  writeFileSync(join(directory, "src/app/today/page.tsx"), "export default function Today() {}\n");

  expect(routeTypeInputs(directory)).toBe(before);

  mkdirSync(join(directory, "src/app/plan"));
  writeFileSync(join(directory, "src/app/plan/page.tsx"), "export default function Plan() {}\n");

  expect(routeTypeInputs(directory)).not.toBe(before);
});
