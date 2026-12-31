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

/** Where somebody's place at a company is written. */
const WRITES_A_PLACE = /\.(?:insert|update|delete)\(\s*tables\.teams(?:People|Stays)\b/u;

/** What the apps call of those and a random life leaves alone, with why. */
const NOT_LIVED: Readonly<Record<string, string>> = {
  attachContractInvoice: "It says which invoice a payment was, and asks for nothing",
  changeBuddy: "Whom somebody asks first. `only-lives-move.test.ts` tries it",
  changeContractFacts: "The names and the file of a contract",
  changeEmail: "The address of somebody who never logged in. `company-email.test.ts` tries it",
  declineContract: "A request that never was a plan",
  markNoticeRead: "That somebody read the company's notice",
  openCompany: "A life begins with a company that's open",
  openTeamsCompany: "The same, by our team",
  pickFace: "The face somebody picks for themselves",
  pickLanguage: "The language somebody reads",
  renamePerson: "How the company calls somebody",
  sayAway: "Days somebody isn't asked for anything. They count as before",
  sendNewInvitation: "An email to somebody it invited already",
};

function readAll(pattern: string): string {
  return globSync(pattern, { cwd: ROOT })
    .filter((file) => !file.includes(".test."))
    .map((file) => readFileSync(join(ROOT, file), "utf8"))
    .join("\n");
}

const isNamed = (text: string, name: string) => new RegExp(`\\b${name}\\b`, "u").test(text);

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

  it("has a random life press every one the apps do, or says why not", () => {
    const apps = readAll("apps/{api,teams,admin}/src/**/*.{ts,tsx}");

    const lives = readAll(
      "packages/core/src/teams/_test-utils/{life/*,act-as-owner,plan-world}.ts",
    );

    const pressed = globSync("**/*.ts", { cwd: CORE })
      .filter(
        (file) =>
          !/\/_utils\/|\.test\.ts$|_test-utils\/|\/seed\//u.test(file) && OF_A_COMPANY.test(file),
      )
      .map((file) => readFileSync(join(CORE, file), "utf8"))
      .filter((source) => WRITES_A_PLACE.test(source) || isDoor("teams/any", source))
      .flatMap((source) => [...source.matchAll(EXPORTED)].map(({ groups }) => String(groups?.name)))
      .filter((name) => !ANSWERS.test(name) && isNamed(apps, name));

    expect(
      pressed.filter((name) => !isNamed(lives, name) && !Object.hasOwn(NOT_LIVED, name)),
    ).toStrictEqual([]);

    expect(Object.keys(NOT_LIVED).filter((name) => !pressed.includes(name))).toStrictEqual([]);
  });
});
