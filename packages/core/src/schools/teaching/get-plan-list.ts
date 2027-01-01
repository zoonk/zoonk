import "server-only";
import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import { type SchoolAnswer } from "../access/school-answer";
import { type ClassBoard } from "../day/board-photos";
import { toInstant } from "../day/school-time";
import { type ListedItem } from "../library/library-contract";
import { listUnitsOf } from "../library/list-units";
import { listPlanAudiences, pickPlan } from "../library/shared-items";
import { type Localized } from "../places/place-schema";
import {
  type ClassTime,
  type PlannedClass,
  type Teaching,
  type TeachingTrack,
} from "./list-teaching";
import { readTopics } from "./read-topics";
import { getTeachingAhead } from "./teaching-ahead";
import {
  type NextItem,
  findFreeTime,
  getTeachingLanguage,
  listNextItems,
  listSuggestions,
} from "./teaching-days";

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
  | "schoolId"
  | "subjectKey"
  | "subjectName"
>;

type ListedPlan = {
  /** What it's on: its first topic with a picture. */
  picture: LessonIcon | null;
  plan: PlannedClass;
  title: string;
  track: PlanTrack;
};

/** One line of the class diary. */
export type DiaryLine = Pick<ListedPlan, "picture"> & {
  plan: Pick<PlannedClass, "day" | "id" | "itemIds" | "state" | "taughtItemIds">;
  title: string;
  track: Partial<Pick<PlanTrack, "schoolId">> & Pick<PlanTrack, "className" | "subjectKey">;
};

/** A few topics under what they're about, or under nothing where a curriculum names none. */
type YearUnit = {
  items: (ListedItem & {
    isTaught: boolean;
    /** Its plan in this class. Null when it has none. */
    sessionId: string | null;
  })[];
  name: string | null;
};

export type PlanList = {
  /** What's planned from today on, the soonest first. */
  coming: ListedPlan[];
  /** What each subject taught so far of what its curriculum asks for the year, once it taught something. */
  progress: { of: number; taught: number; track: PlanTrack }[];
  /** Everything each subject's curriculum asks for the year, by unit. Only for one class. */
  year: { track: PlanTrack; units: YearUnit[] }[];
  /** The next time each has with nothing planned. Only for one class. */
  free: { time: ClassTime; track: PlanTrack }[];
  /** What the school calls each grade of these classes. */
  gradeNames: { key: string; name: Localized }[];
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
          picture: null,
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

/** A subject's whole year in one class, each topic with its plan and whether it was taught. */
function readYear(
  subjects: readonly { items: readonly ListedItem[]; track: TeachingTrack }[],
): Promise<PlanList["year"]> {
  return Promise.all(
    subjects.flatMap(({ items, track }) =>
      items.length === 0
        ? []
        : [
            listUnitsOf({ items, schoolId: track.schoolId }).then((units) => ({
              track,
              units: units.map(({ items: own, name }) => ({
                items: own.map((item) => ({
                  ...item,
                  isTaught: track.taughtItemIds.includes(item.id),
                  // One taught twice opens the last time it was.
                  sessionId:
                    track.planned.findLast(({ itemIds }) => itemIds.includes(item.id))?.id ?? null,
                })),
                name,
              })),
            })),
          ],
    ),
  );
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

  const { items, names } = await readTopics(tracks);

  const topicOf = new Map(names.map((topic) => [topic.id, topic]));
  const mostNext = getMostNext({ classId, tracks: tracks.length });
  const withItems = tracks.map((track, index) => ({ items: items[index] ?? [], track }));

  const all = tracks.flatMap((track) =>
    track.planned.map((plan) => {
      const topics = [...new Set([...plan.itemIds, ...plan.taughtItemIds])].flatMap(
        (id) => topicOf.get(id) ?? [],
      );

      return {
        picture: topics.find(({ picture }) => picture)?.picture ?? null,
        plan,
        title: topics.map(({ title }) => title).join(", "),
        track,
      };
    }),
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
      gradeNames: tracks.map(({ gradeKey, gradeName }) => ({ key: gradeKey, name: gradeName })),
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
      year: classId ? await readYear(withItems) : [],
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
  lesson: {
    /** Planning it leaves nothing to write: it's written, or the school has no lessons of ours. */
    isWritten: boolean;
    itemId: string;
    picture: LessonIcon | null;
    planId: string | null;
    title: string;
  } | null;
  /** Null once its year has no class left. */
  time: ClassTime | null;
};

/** Each class's next day, first to last: what's planned on it, or what would come next. */
export async function listComingLessons({ classId }: { classId?: string } = {}): Promise<
  ComingLesson[]
> {
  "use cache: private";

  const answer = await getTeachingAhead({ classId });

  if (answer.status !== "ready") {
    return [];
  }

  const { schools, tracks } = answer.data;

  const upcoming = tracks.map(({ times, planned }) =>
    times.filter(
      ({ day, isOver, slot }) =>
        !isOver &&
        !planned.some((plan) => plan.day === day && plan.slot === slot && plan.state !== "planned"),
    ),
  );
  const unpinned = tracks.flatMap(({ planned }, index) =>
    planned.flatMap(({ day, itemIds, planId }) =>
      day === upcoming[index]?.[0]?.day && !planId ? itemIds : [],
    ),
  );
  const [{ items: itemsOf, names }, available] = await Promise.all([
    readTopics(tracks),
    listPlanAudiences([...new Set(unpinned)].toSorted()),
  ]);

  const lessons = tracks.flatMap((track, index): ComingLesson[] => {
    const ahead = upcoming[index] ?? [];
    const next = ahead.filter(({ day }) => day === ahead[0]?.day);
    const school = schools.find(({ id }) => id === track.schoolId);
    const suggested = listSuggestions({ items: itemsOf[index] ?? [], track });

    const findLesson = ({ day, slot }: ClassTime): ComingLesson["lesson"] => {
      const isHere = (one: { day: string; slot: number }) => one.day === day && one.slot === slot;
      const plan = track.planned.find((one) => isHere(one) && one.itemIds.length > 0);
      const item = suggested.find(({ time }) => isHere(time))?.item;

      if (plan) {
        const titles = names.filter(({ id }) => plan.itemIds.includes(id));

        const itemId = plan.itemIds[0] ?? "";
        const written =
          plan.planId ??
          pickPlan({
            age: track.age,
            language: getTeachingLanguage(school?.languages ?? []),
            plans: available.filter(({ itemIds }) => itemIds.includes(itemId)),
          });

        return {
          isWritten: written !== null,
          itemId,
          picture: titles.find(({ picture }) => picture)?.picture ?? null,
          planId: plan.id,
          title: titles.map(({ title }) => title).join(", "),
        };
      }

      return item
        ? {
            isWritten: item.isWritten || !school?.hasLessons,
            itemId: item.id,
            picture: item.picture,
            planId: null,
            title: item.title,
          }
        : null;
    };

    const own = {
      classId: track.classId,
      className: track.className,
      classSubjectId: track.classSubjectId,
      gradeKey: track.gradeKey,
      isOneOfSeveral: track.isOneOfSeveral,
      languages: school?.languages ?? [],
      schoolId: track.schoolId,
      subjectKey: track.subjectKey,
      subjectName: track.subjectName,
    };

    return next.length > 0
      ? next.map((time) => ({ ...own, lesson: findLesson(time), time }))
      : [{ ...own, lesson: null, time: null }];
  });

  const zones = new Map(schools.map(({ id, timeZone }) => [id, timeZone]));
  const whenOf = ({ schoolId, time }: ComingLesson) => {
    if (!time) {
      return "9999";
    }

    const { day, starts } = time;
    const timeZone = zones.get(schoolId);
    return starts && timeZone
      ? toInstant({ day, time: starts, timeZone }).toISOString()
      : `${day}T99`;
  };

  // Of two at no hour, the one with something to get ready comes first.
  const hasNothing = ({ lesson }: ComingLesson) => Number(lesson === null);

  return lessons
    .map((one) => ({ one, when: whenOf(one) }))
    .toSorted((a, b) => a.when.localeCompare(b.when) || hasNothing(a.one) - hasNothing(b.one))
    .map(({ one }) => one);
}
