import "server-only";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { listItemPlans, pickPlan } from "../library/shared-items";
import { listTrackItems } from "../library/teaching-tracks";
import {
  type ClassTime,
  type PlannedClass,
  type Teaching,
  type TeachingTrack,
  listTeaching,
} from "./list-teaching";
import { type Suggestion, getTeachingLanguage, listSuggestions } from "./teaching-days";

export type WeekClass = {
  /** What it's planned on, or what's suggested. */
  itemIds: string[];
  planned: PlannedClass | null;
  /** The version a suggestion would be saved with. */
  suggestedPlanId: string | null;
  time: ClassTime;
  title: string | null;
  /** Its place in `tracks`. */
  track: number;
};

export type Week = {
  classes: WeekClass[];
  days: Teaching["days"];
  /** Its first day. */
  from: string;
  /** How far through the year each track is. */
  progress: { of: number; taught: number }[];
  schools: Teaching["schools"];
  tracks: Omit<TeachingTrack, "planned" | "taughtItemIds" | "times">[];
};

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

      const plans = school?.hasLessons
        ? await findSuggestedPlans({
            language: getTeachingLanguage(school.languages),
            suggestions,
            track,
          })
        : new Map<string, string>();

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
