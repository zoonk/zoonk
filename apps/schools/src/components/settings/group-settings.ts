import {
  canChangeRules,
  canKeepClasses,
  canSeeContract,
  canSetStudentLogins,
  canTakeRecords,
} from "@/lib/can-open";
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

type Section = [Exclude<Setting, "notes" | "talk" | "tools">, ...Setting[]];
/** Each section opens its first page. The rest can also be reached from search. */
export function groupSettings(areas: SchoolAreas): Section[] {
  const settings = canChangeRules(areas);
  const groups: Section[] = [];

  if (settings) {
    groups.push(["school", "tools"]);
  }

  if (canKeepClasses(areas)) {
    groups.push(["year"]);
  }

  if (settings) {
    groups.push(["grading"]);
  }

  if (areas.roles !== undefined) {
    groups.push(["roles"]);
  }

  if (settings) {
    groups.push(canSetStudentLogins(areas) ? ["students", "talk", "notes"] : ["students", "notes"]);

    if (areas.messages !== undefined) {
      groups.push(["messages"]);
    }

    groups.push(["ai"]);
  }

  if (canTakeRecords(areas)) {
    groups.push(areas.history === undefined ? ["data"] : ["data", "history"]);
  } else if (areas.history !== undefined) {
    groups.push(["history"]);
  }

  if (canSeeContract(areas)) {
    groups.push(["contract"]);
  }

  return groups;
}
