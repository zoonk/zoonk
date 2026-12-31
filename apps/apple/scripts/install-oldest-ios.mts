import { OLDEST_IOS, isOldestIosInstalled, runCommand } from "./simulators.mts";

if (!isOldestIosInstalled()) {
  runCommand({
    arguments: [
      "-downloadPlatform",
      "iOS",
      "-buildVersion",
      OLDEST_IOS,
      "-architectureVariant",
      "arm64",
    ],
    command: "xcodebuild",
  });
}
