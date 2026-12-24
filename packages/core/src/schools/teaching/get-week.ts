import "server-only";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { z } from "zod";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { listItemPlans, pickPlan } from "../library/shared-items";
import { listTrackItems } from "../library/teaching-tracks";
import { defineSchoolTask } from "../phone/define-school-task";
import {
  type TeachingTrack,
  listTeaching,
  plannedSchema,
  teachingSchema,
  timeSchema,
  trackSchema,
} from "./list-teaching";
import { type Suggestion, getTeachingLanguage, listSuggestions } from "./teaching-days";

const weekClassSchema = z.object({
  /** What it's planned on, or what's suggested. */
  itemIds: z.array(z.string()),
  planned: plannedSchema.nullable(),
  /** The version a suggestion would be saved with. */
  suggestedPlanId: z.string().nullable(),
  time: timeSchema,
  title: z.string().nullable(),
  /** Its place in `tracks`. */
  track: z.int(),
});
export type WeekClass = z.output<typeof weekClassSchema>;

const weekSchema = z.object({
  classes: z.array(weekClassSchema),
  days: teachingSchema.shape.days,
  /** Its first day. */
  from: z.string(),
  /** How far through the year each track is. */
  progress: z.array(z.object({ of: z.number(), taught: z.number() })),
  schools: teachingSchema.shape.schools,
  tracks: z.array(trackSchema.omit({ planned: true, taughtItemIds: true, times: true })),
});
export type Week = z.output<typeof weekSchema>;

/** Which plan each suggestion would be saved with, so what's kept is what was on the page. */
async function findSuggestedPlans({
  suggestions,
  track,
  language,
}: {
  language: string;
  suggestions: readonly Suggestion[];
  track: TeachingTrack;
}): Promise<Map<string, string>> {
  const written = suggestions.filter(({ item }) => item.isWritten);

  const plans = await Promise.all(
    written.map(async ({ item }) => {
      const plan = pickPlan({ age: track.age, language, plans: await listItemPlans(item.id) });
      return plan ? [[item.id, plan.id] as const] : [];
    }),
  );

  return new Map(plans.flat());
}

/** The classes between two days: what's planned, what was taught, and what comes next where nothing is. */
export async function getWeek({
  day,
  firstWeekday,
}: {
  /** Any day of it. Null for this week. */
  day: string | null;
  firstWeekday: number;
}): Promise<SchoolAnswer<Week>> {
  "use cache: private";

  const shown = await askSchool(listTeaching, { range: { day, firstWeekday, kind: "week" } });

  if (shown.status !== "ready") {
    return shown;
  }

  const {
    days,
    range: { from, until },
    schools,
    tracks,
  } = shown.data;

  const items = await Promise.all(tracks.map((track) => listTrackItems(track)));

  const classes = await Promise.all(
    tracks.map(async (track, index): Promise<WeekClass[]> => {
      const own = items[index] ?? [];
      const all = listSuggestions({ items: own, track });
      const suggestions = all.filter(({ time }) => time.day >= from && time.day <= until);
      const school = schools.find(({ id }) => id === track.schoolId);

      const plans = await findSuggestedPlans({
        language: getTeachingLanguage(school?.languages ?? []),
        suggestions,
        track,
      });

      const shownTimes = track.times.filter((time) => time.day >= from && time.day <= until);

      return shownTimes.map((time) => {
        const isHere = (one: { day: string; slot: number }) =>
          one.day === time.day && one.slot === time.slot;

        const planned = track.planned.find((one) => isHere(one)) ?? null;
        const suggested = planned ? undefined : suggestions.find((one) => isHere(one.time));

        const itemIds = planned
          ? [...new Set([...planned.itemIds, ...planned.taughtItemIds])]
          : [suggested?.item.id ?? ""].filter(Boolean);

        const titles = itemIds.flatMap((id) => own.find((item) => item.id === id)?.title ?? []);

        return {
          itemIds,
          planned,
          suggestedPlanId: plans.get(itemIds[0] ?? "") ?? null,
          time,
          title: titles.join(", ") || null,
          track: index,
        };
      });
    }),
  );

  return {
    data: {
      classes: classes.flat(),
      days,
      from,
      progress: tracks.map(({ taughtItemIds }, index) => {
        const ids = new Set(items[index]?.map(({ id }) => id));
        return { of: ids.size, taught: taughtItemIds.filter((id) => ids.has(id)).length };
      }),
      schools,
      tracks: tracks.map(
        ({ planned: _planned, taughtItemIds: _taught, times: _times, ...track }) => track,
      ),
    },
    status: "ready",
  };
}

export const openWeek = defineSchoolTask({
  input: z.strictObject({
    /** Any day of it. Null for this week. */
    day: z.iso.date().nullable(),
    /** From 1 for Monday to 7. */
    firstWeekday: z.int().min(1).max(DAYS_PER_WEEK),
  }),
  name: "openWeek",
  output: weekSchema,
  run: getWeek,
});
