import { type SyllabusView } from "./syllabus-types";

export function namesModules(goalKind: SyllabusView["goal"]["kind"]): boolean {
  return goalKind !== "exam";
}
