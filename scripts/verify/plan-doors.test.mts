import { globSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../..");
const CORE = join(ROOT, "packages/core/src");
const GUIDE = readFileSync(join(ROOT, ".agents/guides/plan-doors.md"), "utf8");

const NOT_A_DOOR = /\.test\.ts$|(?:^|\/)(?:_test-utils|seed)\//u;

/** Whatever says which plan a company has, who it's paid for and what's asked for it. */
const WRITES_A_BILL =
  /\.(?:insert|update|delete)\(\s*tables\.(?:brand(?:Charges|Holds|Periods|UnpaidInvoices)|contractPayments|organizationContracts|teamsStays)\b/u;

/** A person's plan is in there too, so only by whoever writes a company's. */
const WRITES_A_CARD = /\.(?:insert|update|delete)\(\s*tables\.subscriptions\b/u;
const OF_A_COMPANY = /^(?:brands|contracts|teams)\//u;

const WRITES_A_COMPANY = /\.(?:insert|update)\(\s*tables\.teamsCompanies\b/u;
const CLOSES_IT = /\b(?:aiCeilingEndedAt|closedAt|closings|currency):/u;

const EXPORTED = /^export (?:async )?(?:const|function) (?<name>[a-z]\w*)/gmu;

/** It only answers, or holds a lock for whoever writes. */
const ANSWERS = /^(?:count|draw|find|get|is(?!ClosedOnceSettled)|list|lock|read|see|sum|to)[A-Z]/u;

const isDoor = (file: string, source: string) =>
  WRITES_A_BILL.test(source) ||
  (OF_A_COMPANY.test(file) && WRITES_A_CARD.test(source)) ||
  (WRITES_A_COMPANY.test(source) && CLOSES_IT.test(source));

const doors = globSync("**/*.ts", { cwd: CORE })
  .filter((file) => !NOT_A_DOOR.test(file))
  .map((file) => ({ file, source: readFileSync(join(CORE, file), "utf8") }))
  .filter(({ file, source }) => isDoor(file, source))
  .flatMap(({ file, source }) =>
    [...source.matchAll(EXPORTED)].map(({ groups }) => ({ file, name: String(groups?.name) })),
  )
  .filter(({ name }) => !ANSWERS.test(name));

describe("the doors to a plan or a bill", () => {
  it("names in plan-doors.md every function that writes a company's plan or bill", () => {
    const missing = doors
      .filter(({ name }) => !GUIDE.includes(`\`${name}\``))
      .map(
        ({ file, name }) =>
          `${name} in packages/core/src/${file}: say in the guide what answers it`,
      );

    expect(doors.length).toBeGreaterThan(0);
    expect(missing).toStrictEqual([]);
  });
});
