import "server-only";
import { askSchool } from "../access/run-school-capability";
import { seeNotes } from "./person-notes";

export async function getNotes({ personId }: { personId: string }) {
  "use cache: private";

  return askSchool(seeNotes, { personId });
}
