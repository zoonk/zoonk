import "server-only";
import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { nameItems } from "../library/name-items";
import { listItemPlans, pickPlan } from "../library/shared-items";
import { listTrackItems } from "../library/teaching-tracks";
import {
  type ClassTime,
  type PlannedClass,
  type Teaching,
  type TeachingTrack,
  listTeaching,
} from "./list-teaching";
import { getTeachingAhead } from "./teaching-ahead";
import { type Suggestion, getTeachingLanguage, listSuggestions } from "./teaching-days";

export type WeekClass = {
  /** What it's planned on, or what's suggested. */
  itemIds: string[];
  /** What it's on. Null while nobody wrote a lesson for it. */
  picture: LessonIcon | null;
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

/** A day the class doesn't meet on, or not anymore, with what the diary says of it or what's planned all the same. */
function toOwnTime({ day, slot, state }: PlannedClass, today: string): ClassTime {
  return { day, ends: null, isOver: state !== "planned" || day < today, slot, starts: null };
}

/** The first day from today on with a class. Null when none is coming. */
async function findNextDay(): Promise<string | null> {
  const ahead = await getTeachingAhead();

  const days =
    ahead.status === "ready"
      ? ahead.data.tracks.flatMap(({ times }) => times.find(({ isOver }) => !isOver)?.day ?? [])
      : [];

  return days.toSorted()[0] ?? null;
}

/** The classes between two days: what's planned, what was taught, and what comes next where nothing is. */
export async function getWeek({
  day,
  firstWeekday,
}: {
  /** Any day of it. Null for the week of the next class, or this one when none is coming. */
  day: string | null;
  firstWeekday: number;
}): Promise<SchoolAnswer<Week>> {
  "use cache: private";

  const shown = await askSchool(listTeaching, {
    range: { day: day ?? (await findNextDay()), firstWeekday, kind: "week" },
  });

  if (shown.status !== "ready") {
    return shown;
  }

  const {
    days,
    range: { from, until },
    schools,
    tracks,
  } = shown.data;

  const [items, names] = await Promise.all([
    Promise.all(tracks.map((track) => listTrackItems(track))),
    nameItems(
      tracks.flatMap(({ planned }) =>
        planned.flatMap(({ itemIds, taughtItemIds }) => [...itemIds, ...taughtItemIds]),
      ),
    ),
  ]);

  const isInside = (one: { day: string }) => one.day >= from && one.day <= until;

  const classes = await Promise.all(
    tracks.map(async (track, index): Promise<WeekClass[]> => {
      const own = items[index] ?? [];
      const all = listSuggestions({ items: own, track });
      const suggestions = all.filter(({ time }) => isInside(time));
      const school = schools.find(({ id }) => id === track.schoolId);

      const plans = school?.hasLessons
        ? await findSuggestedPlans({
            language: getTeachingLanguage(school.languages),
            suggestions,
            track,
          })
        : new Map<string, string>();

      const meets = track.times.filter((time) => isInside(time));

      const today = school?.today ?? from;

      // The timetable changed since, or somebody wrote it on a day without classes. It happened all the same, and
      // what's planned on a day that lost its classes waits there for another one.
      const others = track.planned
        .filter(
          (one) =>
            isInside(one) &&
            (one.state !== "planned" || one.day >= today) &&
            !meets.some(({ day: on, slot }) => on === one.day && slot === one.slot),
        )
        .map((one) => toOwnTime(one, today));

      const shownTimes = [...meets, ...others];

      return shownTimes.map((time) => {
        const isHere = (one: { day: string; slot: number }) =>
          one.day === time.day && one.slot === time.slot;

        const planned = track.planned.find((one) => isHere(one)) ?? null;
        const suggested = planned ? undefined : suggestions.find((one) => isHere(one.time));

        const itemIds = planned
          ? [...new Set([...planned.itemIds, ...planned.taughtItemIds])]
          : [suggested?.item.id ?? ""].filter(Boolean);

        const topics = itemIds.flatMap(
          (id) => [...own, ...names].find((item) => item.id === id) ?? [],
        );

        return {
          itemIds,
          picture: topics.find(({ picture }) => picture)?.picture ?? null,
          planned,
          suggestedPlanId: plans.get(itemIds[0] ?? "") ?? null,
          time,
          title: topics.map(({ title }) => title).join(", ") || null,
          track: index,
        };
      });
    }),
  );

  const all = classes.flat();
  const dates = new Set(days.map(({ date }) => date));

  // A class somebody wrote down after the year's last day still has its column.
  const others = [...new Set(all.map(({ time }) => time.day))].filter((date) => !dates.has(date));

  return {
    data: {
      classes: all,
      days: [...days, ...others.map((date) => ({ date, events: [], holiday: null }))].toSorted(
        (a, b) => a.date.localeCompare(b.date),
      ),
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
