import "server-only";
import { type SchoolAnswer } from "../access/school-answer";
import { type ClassBoard } from "../day/board-photos";
import { nameItems } from "../library/name-items";
import { listTrackItems } from "../library/teaching-tracks";
import {
  type ClassTime,
  type PlannedClass,
  type Teaching,
  type TeachingTrack,
} from "./list-teaching";
import { getTeachingAhead } from "./teaching-ahead";
import { type Suggestion, findFreeTime, listSuggestions } from "./teaching-days";

/** Of each subject, in a class with a few. With more, only its next one, so all of them fit a screen. */
const MOST_NEXT = 3;
const FEW_SUBJECTS = 3;

type PlanTrack = Pick<
  TeachingTrack,
  | "classId"
  | "className"
  | "classSubjectId"
  | "gradeKey"
  | "isOneOfSeveral"
  | "subjectKey"
  | "subjectName"
>;

type ListedPlan = { plan: PlannedClass; title: string; track: PlanTrack };

/** One line of the class diary. */
export type DiaryLine = {
  plan: Pick<PlannedClass, "day" | "id" | "itemIds" | "state" | "taughtItemIds">;
  title: string;
  track: Pick<PlanTrack, "className" | "subjectKey">;
};

export type PlanList = {
  /** What's planned from today on, the soonest first. */
  coming: ListedPlan[];
  /** The next time each has with nothing planned. Only for one class. */
  free: { time: ClassTime; track: PlanTrack }[];
  /** The class diary: what was taught, or wasn't, the latest first. */
  past: ListedPlan[];
  schools: Teaching["schools"];
  /** What would come next where nothing is planned. Only for one class. */
  suggested: (Suggestion & { track: PlanTrack })[];
  today: string;
};

function byDay(a: ListedPlan, b: ListedPlan): number {
  return a.plan.day.localeCompare(b.plan.day);
}

/**
 * The diary with every class that has a photo of its board, also while nobody said how it went: a photo nobody finds is
 * one nobody can take out.
 */
export function addBoards({
  boards,
  className,
  plans: { coming, past },
}: {
  boards: readonly ClassBoard[];
  className: string;
  plans: Pick<PlanList, "coming" | "past">;
}): DiaryLine[] {
  const inDiary = new Set(past.map(({ plan }) => plan.id));

  const others = boards
    .filter(({ sessionId }) => !inDiary.has(sessionId))
    .map(
      ({ day, sessionId, subjectKey }): DiaryLine =>
        coming.find(({ plan }) => plan.id === sessionId) ?? {
          plan: { day, id: sessionId, itemIds: [], state: "planned", taughtItemIds: [] },
          title: "",
          track: { className, subjectKey },
        },
    );

  return [...past, ...others].toSorted((a, b) => b.plan.day.localeCompare(a.plan.day));
}

/** A class's plans and its diary, or those of every class somebody teaches. */
export async function getPlanList({
  classId,
}: {
  classId?: string;
}): Promise<SchoolAnswer<PlanList>> {
  "use cache: private";

  const answer = await getTeachingAhead({ classId });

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

  const mostNext = tracks.length > FEW_SUBJECTS ? 1 : MOST_NEXT;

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
                .slice(0, mostNext)
                .map((one) => ({ ...one, track }))
            : [];
        })
        .toSorted((a, b) => a.time.day.localeCompare(b.time.day)),
      today: range.from,
    },
    status: "ready",
  };
}

/** The next time one subject of a class meets, with what it's on. */
export type ComingLesson = Pick<
  TeachingTrack,
  | "classId"
  | "className"
  | "classSubjectId"
  | "gradeKey"
  | "isOneOfSeveral"
  | "schoolId"
  | "subjectKey"
  | "subjectName"
> & {
  languages: string[];
  /** What's planned, or what would come next. Null for a subject with no list to follow. */
  lesson: { itemId: string; planId: string | null; title: string } | null;
  /** Null once its year has no class left. */
  time: ClassTime | null;
};

/** Each class's next day, first to last: what's planned on it, or what would come next. */
export async function listComingLessons(): Promise<ComingLesson[]> {
  "use cache: private";

  const answer = await getTeachingAhead();

  if (answer.status !== "ready") {
    return [];
  }

  const { schools, tracks } = answer.data;

  const lessons = await Promise.all(
    tracks.map(async (track): Promise<ComingLesson[]> => {
      const ahead = track.times.filter(({ isOver }) => !isOver);
      const next = ahead.filter(({ day }) => day === ahead[0]?.day);
      const items = await listTrackItems(track);
      const suggested = listSuggestions({ items, track });

      const findLesson = ({ day, slot }: ClassTime): ComingLesson["lesson"] => {
        const isHere = (one: { day: string; slot: number }) => one.day === day && one.slot === slot;
        const plan = track.planned.find((one) => isHere(one) && one.itemIds.length > 0);
        const item = suggested.find(({ time }) => isHere(time))?.item;

        if (plan) {
          const titles = items.filter(({ id }) => plan.itemIds.includes(id));

          return {
            itemId: plan.itemIds[0] ?? "",
            planId: plan.id,
            title: titles.map(({ title }) => title).join(", "),
          };
        }

        return item ? { itemId: item.id, planId: null, title: item.title } : null;
      };

      const own = {
        classId: track.classId,
        className: track.className,
        classSubjectId: track.classSubjectId,
        gradeKey: track.gradeKey,
        isOneOfSeveral: track.isOneOfSeveral,
        languages: schools.find(({ id }) => id === track.schoolId)?.languages ?? [],
        schoolId: track.schoolId,
        subjectKey: track.subjectKey,
        subjectName: track.subjectName,
      };

      return next.length > 0
        ? next.map((time) => ({ ...own, lesson: findLesson(time), time }))
        : [{ ...own, lesson: null, time: null }];
    }),
  );

  const whenOf = ({ time }: ComingLesson) => (time ? `${time.day} ${time.starts ?? "99"}` : "9999");

  // Of two at no hour, the one with something to get ready comes first.
  const hasNothing = ({ lesson }: ComingLesson) => Number(lesson === null);

  return lessons
    .flat()
    .toSorted((a, b) => whenOf(a).localeCompare(whenOf(b)) || hasNothing(a) - hasNothing(b));
}
