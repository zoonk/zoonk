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
import { type NextItem, findFreeTime, listNextItems, listSuggestions } from "./teaching-days";

/** Of its one subject, about two weeks. */
const MOST_NEXT = 6;
/** Of each subject, in a class with a few. With more, only its next one, so all of them fit a screen. */
const SOME_NEXT = 3;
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
  /** What each subject taught so far of what its curriculum asks for the year, once it taught something. */
  progress: { of: number; taught: number; track: PlanTrack }[];
  /** The next time each has with nothing planned. Only for one class. */
  free: { time: ClassTime; track: PlanTrack }[];
  /** The class diary: what was taught, or wasn't, the latest first. */
  past: ListedPlan[];
  schools: Teaching["schools"];
  /** What would come next where nothing is planned: some of one class, or only the next of each. */
  suggested: (NextItem & { track: PlanTrack })[];
  today: string;
  /** Subjects that follow no curriculum, so nothing of ours comes next: what they get starts from their teacher. */
  uncharted: PlanTrack[];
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

function getMostNext({ classId, tracks }: { classId: string | undefined; tracks: number }): number {
  if (!classId || tracks > FEW_SUBJECTS) {
    return 1;
  }

  return tracks === 1 ? MOST_NEXT : SOME_NEXT;
}

/** By day, and those with none after, in the order they came. */
export function byTime(a: Pick<NextItem, "time">, b: Pick<NextItem, "time">): number {
  return (a.time?.day ?? "9999").localeCompare(b.time?.day ?? "9999");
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
    Promise.all(tracks.map((track) => listTrackItems(track))),
    nameItems(
      tracks.flatMap(({ planned }) =>
        planned.flatMap(({ itemIds, taughtItemIds }) => [...itemIds, ...taughtItemIds]),
      ),
    ),
  ]);

  const mostNext = getMostNext({ classId, tracks: tracks.length });
  const withItems = tracks.map((track, index) => ({ items: items[index] ?? [], track }));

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

  const uncharted = withItems.flatMap(({ items: own, track }) =>
    own.length === 0 && !track.isOver ? [track] : [],
  );

  return {
    data: {
      coming: all.filter((one) => isComing(one)).toSorted((a, b) => byDay(a, b)),
      free: (classId ? tracks : [])
        .flatMap((track) => {
          const time = track.isTimed ? findFreeTime(track) : null;
          return time ? [{ time, track }] : [];
        })
        .toSorted((a, b) => a.time.day.localeCompare(b.time.day)),
      past: all.filter((one) => !isComing(one)).toSorted((a, b) => byDay(b, a)),
      progress: withItems.flatMap(({ items: own, track }) => {
        const ids = new Set(own.map(({ id }) => id));
        const taught = track.taughtItemIds.filter((id) => ids.has(id)).length;
        return taught > 0 ? [{ of: ids.size, taught, track }] : [];
      }),
      schools,
      suggested: withItems
        .flatMap(({ items: own, track }) =>
          listNextItems({ items: own, track })
            .slice(0, mostNext)
            .map((one) => ({ ...one, track })),
        )
        .toSorted(byTime),
      today: range.from,
      uncharted,
    },
    status: "ready",
  };
}

export type NextPlan = {
  classSubjectId: string;
  day: string;
  /** Null for the whole class. */
  gradeKey: string | null;
  itemId: string;
  slot: number;
  title: string;
};

/** What each class would do the next time it's free, for the card that says a class is coming. */
export async function listNextPlans(): Promise<NextPlan[]> {
  "use cache: private";

  const answer = await getTeachingAhead();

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
