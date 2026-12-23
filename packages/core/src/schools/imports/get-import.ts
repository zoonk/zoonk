import "server-only";
import { askSchool } from "../access/run-school-capability";
import { seeImport } from "./see-import";

export async function getImport({ importId, schoolId }: { importId: string; schoolId: string }) {
  "use cache: private";

  return askSchool(seeImport, { importId, schoolId });
}
