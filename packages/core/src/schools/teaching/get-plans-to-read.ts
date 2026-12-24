import "server-only";
import { askSchool } from "../access/run-school-capability";
import { nameItems } from "../library/name-items";
import { listPlansToRead } from "./review-plans";

/** The plans waiting for whoever reads them, each by the item it's on. */
export async function getPlansToRead({ schoolId }: { schoolId: string }) {
  "use cache: private";

  const answer = await askSchool(listPlansToRead, { schoolId });

  if (answer.status !== "ready") {
    return answer;
  }

  const { plans } = answer.data;
  const names = await nameItems(plans.map(({ itemIds }) => itemIds[0] ?? null));

  return {
    data: plans.map(({ itemIds, ...plan }) => ({ ...plan, title: names[itemIds[0] ?? ""] ?? "" })),
    status: answer.status,
  };
}
