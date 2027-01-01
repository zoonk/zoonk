import "server-only";
import { askSchool } from "../access/run-school-capability";
import { seeImport, seeLastImport } from "./see-import";
import { seeWhoBrings } from "./who-brings";

export async function getImport({ importId, schoolId }: { importId: string; schoolId: string }) {
  "use cache: private";

  return askSchool(seeImport, { importId, schoolId });
}

export async function getLastImport({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeLastImport, { schoolId });
}

export async function getWhoBrings({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeWhoBrings, { schoolId });
}
