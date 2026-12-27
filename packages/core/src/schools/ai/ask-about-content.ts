import "server-only";
import { askForSchool } from "./ask-for-school";

/**
 * Asks a model about a class, a lesson or a teacher's own file: work that holds nothing about any student.
 * Whoever calls it checked that this person may change plans there and that their school lets them ask. Null when
 * the school has nothing left this month.
 */
export function askAboutContent<Result>(asked: {
  ask: () => Promise<Result>;
  forecastUsd?: number;
  schoolId: string;
}): Promise<Result | null> {
  return askForSchool({ allows: "content", ...asked });
}
