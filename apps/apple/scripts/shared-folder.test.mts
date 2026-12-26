import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const appleDirectory = path.resolve(import.meta.dirname, "..");
const SHARED = path.join(appleDirectory, "ZoonkShared");

/** What the packages both apps link hold of one app's learner. The compiler refuses the rest: the other app hasn't got it. */
const LEARNERS_ONLY = [
  "AccountAPIClient",
  "AppCache",
  "AuthenticatedSession",
  "CurrentAccount",
  "LearnerSaves",
  "SessionStore",
];

/** The learner's own app, whose names say more here than a missing type in the other app's build. */
const LEARNERS_APP = [
  "APIClientFactory",
  "AppDependencies",
  "AppRoute",
  "AppRouter",
  "LearnerSummaryStore",
  "SettingsStore",
  "UsageAnalytics",
  "VoiceServices",
];

const NAMES = new RegExp(`\\b(?:${[...LEARNERS_ONLY, ...LEARNERS_APP].join("|")})\\b`, "gu");

function namesIn(source: string) {
  const code = source.replaceAll(/\/\/.*$/gmu, "");

  return [...code.matchAll(NAMES)].map(
    (match) => `${code.slice(0, match.index).split("\n").length}: ${match[0]}`,
  );
}

describe("the code two apps compile", () => {
  it("names nothing of the learner's app", () => {
    const found = globSync("**/*.swift", { cwd: SHARED }).flatMap((file) =>
      namesIn(readFileSync(path.join(SHARED, file), "utf8")).map((name) => `${file}:${name}`),
    );

    expect(
      found,
      "ZoonkShared is in the schools' app too: take what it needs from its app, through LessonServices, LessonAppViews or an environment value that app sets",
    ).toStrictEqual([]);
  });

  it("reads a name in code, not in a comment", () => {
    expect(namesIn("// AppCache reads it\n@Environment(AppRouter.self) var router")).toStrictEqual([
      "2: AppRouter",
    ]);
  });

  it("holds every lesson screen and activity, so no app grows its own", () => {
    const own = ["Zoonk", "ZoonkSchool"].flatMap((app) =>
      globSync("Features/Activities/**/*{Activity,Canvas}.swift", {
        cwd: path.join(appleDirectory, app),
      }).map((file) => `${app}/${file}`),
    );

    expect(own, "Put an activity in ZoonkShared/Features/Activities").toStrictEqual([]);
  });
});
