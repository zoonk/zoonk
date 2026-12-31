import "server-only";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import { listItemNames, listItemPlans, pickPlan } from "../library/shared-items";
import { findNewer } from "./newer-plan";
import { getTeachingAhead } from "./teaching-ahead";
import { getTeachingLanguage } from "./teaching-days";

export type PlanNews = {
  className: string;
  id: string;
  /** Whoever reads it asked for a change, somebody wrote what was planned, or a mistake was put right in it. */
  kind: "corrected" | "sentBack" | "written";
  picture: LessonIcon | null;
  title: string;
};

const DAYS_BACK = 60;
const MOST_NEWS = 6;

/** What changed under the classes somebody planned: worked out from them, so it's said until it's answered. */
export async function getPlanNews(): Promise<PlanNews[]> {
  "use cache: private";

  const answer = await getTeachingAhead();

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
    planned.map(async ({ id, itemId, planId, review, seenPlanId, state, track }) => {
      const school = answer.data.schools.find((one) => one.id === track.schoolId);

      if (!school?.hasLessons) {
        return [];
      }

      const plans = await listItemPlans(itemId);

      const latest = pickPlan({
        age: track.age,
        language: getTeachingLanguage(school.languages),
        plans,
      });

      const mine = plans.find((plan) => plan.id === planId) ?? null;
      const isWritten = planId === null && latest !== null && state === "planned";
      const newer = findNewer({ latest, mine, plans, seenPlanId });

      const isSentBack = review === "asked" && state === "planned";

      if (!isSentBack && !isWritten && !newer?.corrects.length) {
        return [];
      }

      const [name] = await listItemNames([itemId]);
      const change = isWritten ? ("written" as const) : ("corrected" as const);

      return [
        {
          className: track.className,
          id,
          kind: isSentBack ? ("sentBack" as const) : change,
          picture: name?.picture ?? null,
          title: name?.title ?? "",
        },
      ];
    }),
  );

  return [...new Map(news.flat().map((one) => [one.id, one])).values()].slice(0, MOST_NEWS);
}
