import "server-only";
import { askSchool } from "../access/run-school-capability";
import { listPlansToRead } from "./review-plans";

/** The plans waiting for whoever reads them. */
export async function getPlansToRead({ schoolId }: { schoolId: string }) {
  "use cache: private";

  const answer = await askSchool(listPlansToRead, { schoolId });
  return answer.status === "ready" ? { ...answer, data: answer.data.plans } : answer;
}
