import { canChangeRules, canKeepClasses, canSeeContract, canTakeRecords } from "@/lib/can-open";
import { type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";

export type Setting =
  | "ai"
  | "contract"
  | "data"
  | "grading"
  | "history"
  | "messages"
  | "notes"
  | "roles"
  | "school"
  | "students"
  | "talk"
  | "tools"
  | "year";

/**
 * Each page of the settings this person may open, the ones that belong together side by side: the school,
 * who gets in and sees what, families and notes, AI, records, and the plan. The first is the one a wide screen
 * opens by itself.
 */
export function groupSettings(areas: SchoolAreas): Setting[][] {
  const isTheirs = canChangeRules(areas);
  // Whom the students of a teacher alone can ask for is settled with our team, and all of them type their card's code.
  const hasLogins = isTheirs && areas.keys !== undefined && areas.roles !== undefined;

  const groups: (Setting | false)[][] = [
    [
      isTheirs && "school",
      canKeepClasses(areas) && "year",
      isTheirs && "grading",
      isTheirs && "tools",
    ],
    [areas.roles !== undefined && "roles", hasLogins && "students", hasLogins && "talk"],
    [isTheirs && areas.messages !== undefined && "messages", isTheirs && "notes"],
    [isTheirs && "ai"],
    [canTakeRecords(areas) && "data", areas.history !== undefined && "history"],
    [canSeeContract(areas) && "contract"],
  ];

  return groups
    .map((group) => group.filter((setting) => setting !== false))
    .filter((group) => group.length > 0);
}
