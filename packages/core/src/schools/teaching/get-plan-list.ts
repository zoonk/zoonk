import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { nameItems } from "../library/name-items";
import { listTrackItems } from "../library/teaching-tracks";
import { defineSchoolTask } from "../phone/define-school-task";
import {
  listTeaching,
  plannedSchema,
  teachingSchema,
  timeSchema,
  trackSchema,
} from "./list-teaching";
import { findFreeTime, listSuggestions, suggestionSchema } from "./teaching-days";

const DAYS_AHEAD = 28;
const MOST_NEXT = 3;

const planTrackSchema = trackSchema
  .pick({
    classId: true,
    className: true,
    classSubjectId: true,
    gradeKey: true,
    isOneOfSeveral: true,
    subjectKey: true,
    subjectName: true,
  })
  .meta({ id: "PlanTrack" });

const listedPlanSchema = z
  .object({ plan: plannedSchema, title: z.string(), track: planTrackSchema })
  .meta({ id: "ListedPlan" });
export type ListedPlan = z.output<typeof listedPlanSchema>;

export const planListSchema = z.object({
  /** What's planned from today on, the soonest first. */
  coming: z.array(listedPlanSchema),
  /** The next time each has with nothing planned. Only for one class. */
  free: z.array(z.object({ time: timeSchema, track: planTrackSchema }).meta({ id: "FreeTime" })),
  /** The class diary: what was taught, or wasn't, the latest first. */
  past: z.array(listedPlanSchema),
  schools: teachingSchema.shape.schools,
  /** What would come next where nothing is planned. Only for one class. */
  suggested: z.array(
    suggestionSchema.extend({ track: planTrackSchema }).meta({ id: "SuggestedPlan" }),
  ),
  today: z.string(),
});
export type PlanList = z.output<typeof planListSchema>;

function byDay(a: ListedPlan, b: ListedPlan): number {
  return a.plan.day.localeCompare(b.plan.day);
}

/** A class's plans and its diary, or those of every class somebody teaches. */
export async function getPlanList({
  classId,
}: {
  classId?: string;
}): Promise<SchoolAnswer<PlanList>> {
  "use cache: private";

  const answer = await askSchool(listTeaching, {
    classId,
    range: { days: DAYS_AHEAD, kind: "ahead" },
  });

  if (answer.status !== "ready") {
    return answer;
  }

  const { range, schools, tracks } = answer.data;

  const [items, names] = await Promise.all([
    classId ? Promise.all(tracks.map((track) => listTrackItems(track))) : [],
    nameItems(
      tracks.flatMap(({ planned }) =>
        planned.flatMap(({ itemIds, taughtItemIds }) => [...itemIds, ...taughtItemIds]),
      ),
    ),
  ]);

  const all = tracks.flatMap((track) =>
    track.planned.map((plan) => ({
      plan,
      title: [...new Set([...plan.itemIds, ...plan.taughtItemIds])]
        .flatMap((id) => names[id] ?? [])
        .join(", "),
      track,
    })),
  );

  const isComing = ({ plan }: ListedPlan) => plan.state === "planned" && plan.day >= range.from;

  return {
    data: {
      coming: all.filter((one) => isComing(one)).toSorted((a, b) => byDay(a, b)),
      free: (classId ? tracks : [])
        .flatMap((track) => {
          const time = findFreeTime(track);
          return time ? [{ time, track }] : [];
        })
        .toSorted((a, b) => a.time.day.localeCompare(b.time.day)),
      past: all.filter((one) => !isComing(one)).toSorted((a, b) => byDay(b, a)),
      schools,
      suggested: items
        .flatMap((own, index) => {
          const track = tracks[index];

          return track
            ? listSuggestions({ items: own, track })
                .slice(0, MOST_NEXT)
                .map((one) => ({ ...one, track }))
            : [];
        })
        .toSorted((a, b) => a.time.day.localeCompare(b.time.day)),
      today: range.from,
    },
    status: "ready",
  };
}

const nextPlanSchema = z.object({
  classSubjectId: z.string(),
  day: z.string(),
  /** Null for the whole class. */
  gradeKey: z.string().nullable(),
  itemId: z.string(),
  slot: z.number(),
  title: z.string(),
});
export type NextPlan = z.output<typeof nextPlanSchema>;

/** What each class would do the next time it's free, for the card that says a class is coming. */
export async function listNextPlans(): Promise<NextPlan[]> {
  "use cache: private";

  const answer = await askSchool(listTeaching, { range: { days: DAYS_AHEAD, kind: "ahead" } });

  if (answer.status !== "ready") {
    return [];
  }

  const next = await Promise.all(
    answer.data.tracks.map(async (track) => {
      const [first] = listSuggestions({ items: await listTrackItems(track), track });

      return first
        ? [
            {
              classSubjectId: track.classSubjectId,
              day: first.time.day,
              gradeKey: track.isOneOfSeveral ? track.gradeKey : null,
              itemId: first.item.id,
              slot: first.time.slot,
              title: first.item.title,
            },
          ]
        : [];
    }),
  );

  return next.flat();
}

export const listPlans = defineSchoolTask({
  input: z.strictObject({ classId: uuidSchema().optional() }),
  name: "listPlans",
  output: planListSchema,
  run: getPlanList,
});

export const listWhatsNext = defineSchoolTask({
  input: z.strictObject({}),
  name: "listWhatsNext",
  output: z.object({ next: z.array(nextPlanSchema) }),
  run: async () => ({ data: { next: await listNextPlans() }, status: "ready" }),
});
