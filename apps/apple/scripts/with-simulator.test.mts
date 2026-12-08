import path from "node:path";
import { describe, expect, it } from "vitest";
import { splitXcodebuildTestArgs } from "./xcodebuild-args.mts";

describe(splitXcodebuildTestArgs, () => {
  it("splits compile flags from execution-only flags like -resultBundlePath", () => {
    const cwd = "/work/apps/apple";

    const split = splitXcodebuildTestArgs({
      args: [
        "-quiet",
        "-skipPackagePluginValidation",
        "-derivedDataPath",
        "DerivedData/Make",
        "-resultBundlePath",
        "/tmp/out.xcresult",
        "-retry-tests-on-failure",
        "-test-iterations",
        "3",
        "-project",
        "Zoonk.xcodeproj",
        "-scheme",
        "ZoonkUnitTests",
        "CODE_SIGNING_ALLOWED=NO",
        "-parallel-testing-enabled",
        "NO",
        "-only-testing:ZoonkTests/WeekdayTogglesTests",
        "test",
      ],
      cwd,
    });

    expect(split.derivedDataPath).toBe(path.join(cwd, "DerivedData", "Make"));
    expect(split.configuration).toBe("Debug");
    expect(split.hasResultBundlePath).toBe(true);

    expect(split.buildArgs).toStrictEqual([
      "-quiet",
      "-skipPackagePluginValidation",
      "-derivedDataPath",
      "DerivedData/Make",
      "-project",
      "Zoonk.xcodeproj",
      "-scheme",
      "ZoonkUnitTests",
      "CODE_SIGNING_ALLOWED=NO",
      "-only-testing:ZoonkTests/WeekdayTogglesTests",
    ]);

    expect(split.testArgs).toStrictEqual([
      "-quiet",
      "-resultBundlePath",
      "/tmp/out.xcresult",
      "-retry-tests-on-failure",
      "-test-iterations",
      "3",
      "-parallel-testing-enabled",
      "NO",
      "-only-testing:ZoonkTests/WeekdayTogglesTests",
    ]);
  });
});
