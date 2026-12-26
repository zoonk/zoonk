import "server-only";
import { askSchool } from "../access/run-school-capability";
import { seeLateChanges } from "./late-changes";

export async function getLateChanges({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeLateChanges, { schoolId });
}
