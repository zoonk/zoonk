import "server-only";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { z } from "zod";
import { askSchool } from "../access/run-school-capability";
import { listItemNames, listItemPlans, pickPlan } from "../library/shared-items";
import { defineSchoolTask } from "../phone/define-school-task";
import { listTeaching } from "./list-teaching";
import { findNewer } from "./newer-plan";
import { getTeachingLanguage } from "./teaching-days";

const planNewsSchema = z.object({
  className: z.string(),
  id: z.string(),
  /** Somebody wrote what was planned, or put a mistake right in it. */
  kind: z.enum(["corrected", "written"]),
  title: z.string(),
});
export type PlanNews = z.output<typeof planNewsSchema>;

const DAYS_BACK = 60;
const MOST_NEWS = 6;

/** What changed under the classes somebody planned: worked out from them, so it's said until it's answered. */
export async function getPlanNews(): Promise<PlanNews[]> {
  "use cache: private";

  const answer = await askSchool(listTeaching, { range: { days: 0, kind: "ahead" } });

  if (answer.status !== "ready") {
    return [];
  }

  const { from: today } = answer.data.range;
  const since = addIsoDays({ day: today, days: -DAYS_BACK });

  const planned = answer.data.tracks.flatMap((track) =>
    track.planned.flatMap((one) => {
      const [itemId] = one.itemIds;
      const isLive = one.state === "planned" ? one.day >= today : one.day >= since;
      return itemId && isLive && one.state !== "skipped" ? [{ ...one, itemId, track }] : [];
    }),
  );

  const news = await Promise.all(
    planned.map(async ({ id, itemId, planId, seenPlanId, state, track }) => {
      const plans = await listItemPlans(itemId);
      const school = answer.data.schools.find((one) => one.id === track.schoolId);

      const latest = pickPlan({
        age: track.age,
        language: getTeachingLanguage(school?.languages ?? []),
        plans,
      });

      const mine = plans.find((plan) => plan.id === planId) ?? null;
      const isWritten = planId === null && latest !== null && state === "planned";
      const newer = findNewer({ latest, mine, plans, seenPlanId });

      if (!isWritten && !newer?.corrects.length) {
        return [];
      }

      const [name] = await listItemNames([itemId]);

      return [
        {
          className: track.className,
          id,
          kind: isWritten ? ("written" as const) : ("corrected" as const),
          title: name?.title ?? "",
        },
      ];
    }),
  );

  return [...new Map(news.flat().map((one) => [one.id, one])).values()].slice(0, MOST_NEWS);
}

export const listPlanNews = defineSchoolTask({
  input: z.strictObject({}),
  name: "listPlanNews",
  output: z.object({ news: z.array(planNewsSchema) }),
  run: async () => ({ data: { news: await getPlanNews() }, status: "ready" }),
});
