import { globSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

const APP_DIR = join(import.meta.dirname, "../app");
const ROUTE_GROUP = /^\(.*\)$/u;

const NAMED_ROUTE =
  /(?:withApiErrorBoundary\(|tutorQuestionRoutes\(\{[^}]*?route:)\s*"(?<route>[^"]*)"/gu;

function patternOf(file: string): string {
  const segments = dirname(file)
    .split("/")
    .filter((segment) => !ROUTE_GROUP.test(segment));

  return `/${segments.join("/")}`;
}

describe("API route patterns", () => {
  it("names each route's failures by the pattern of the file it's exported from", () => {
    const named = globSync("**/route.ts", { cwd: APP_DIR }).flatMap((file) =>
      [...readFileSync(join(APP_DIR, file), "utf8").matchAll(NAMED_ROUTE)].map((match) => ({
        expected: patternOf(file),
        route: match.groups?.route,
      })),
    );

    expect(named.length).toBeGreaterThan(0);
    expect(named.filter(({ expected, route }) => route !== expected)).toStrictEqual([]);
  });
});
