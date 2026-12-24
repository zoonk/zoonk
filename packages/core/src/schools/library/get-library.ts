import "server-only";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { type WrittenLesson } from "../../library/lessons/list-written-lessons";
import { type SchoolAnswer } from "../access/school-answer";
import { type TeachingTrack } from "../teaching/list-teaching";
import {
  type Suggestion,
  findFreeTime,
  getTeachingLanguage,
  listSuggestions,
} from "../teaching/teaching-days";
import { listItemLessons } from "./item-lessons";
import { type LibraryItem, type SharedPlan, listItemPlans, pickPlan } from "./shared-items";
import { askTeaching, listTrackItems, readLibraryItem } from "./teaching-tracks";

const DAYS_AHEAD = 21;

const toUntil = (today: string) => addIsoDays({ day: today, days: DAYS_AHEAD });

export type NextForClass = Suggestion & { track: TeachingTrack };

/** What's next for each class of one school, in its curriculum's order. */
export async function getLibraryHome({ schoolId, today }: { schoolId: string; today: string }) {
  "use cache: private";

  const answer = await askTeaching({ schoolId, until: toUntil(today) });

  if (answer.status !== "ready") {
    return answer;
  }

  const { schools, tracks } = answer.data;

  const next = await Promise.all(
    tracks.map(async (track): Promise<NextForClass[]> => {
      const [first] = listSuggestions({ items: await listTrackItems(track), track });
      return first ? [{ ...first, track }] : [];
    }),
  );

  return {
    data: { languages: schools[0]?.languages ?? [], next: next.flat(), teaches: tracks.length > 0 },
    status: answer.status,
  };
}

function followsItem(item: LibraryItem, track: TeachingTrack): boolean {
  return (
    track.curriculum === item.curriculum &&
    item.gradeKeys.includes(track.gradeKey) &&
    item.subjectKeys.includes(track.subjectKey)
  );
}

/** The class a teacher came from, or theirs that meets first. */
function pickTrack({
  classSubjectId,
  item,
  tracks,
}: {
  classSubjectId: string | undefined;
  item: LibraryItem;
  tracks: readonly TeachingTrack[];
}): { others: TeachingTrack[]; track: TeachingTrack | null } {
  const fits = tracks.filter((track) => followsItem(item, track));

  const soonest = fits.toSorted((a, b) =>
    (findFreeTime(a)?.day ?? "9999").localeCompare(findFreeTime(b)?.day ?? "9999"),
  );

  const track = fits.find((one) => one.classSubjectId === classSubjectId) ?? soonest[0] ?? null;
  return { others: fits.filter((one) => one !== track), track };
}

export type ItemState = "notWritten" | "ready" | "writing";

export type LibraryPage = {
  item: LibraryItem;
  lessons: WrittenLesson[];
  /** Another class of theirs that follows it too. */
  others: TeachingTrack[];
  plan: SharedPlan | null;
  /** The plan it already has in this class. */
  planned: TeachingTrack["planned"][number] | null;
  state: ItemState;
  /** When the class would have it. */
  time: ReturnType<typeof findFreeTime>;
  track: TeachingTrack | null;
};

/** One official item: what it says, what's ready to teach it, and the class it would go to. */
export async function getLibraryPage({
  classSubjectId,
  itemId,
  language,
  schoolId,
  today,
}: {
  classSubjectId?: string;
  itemId: string;
  /** For someone who teaches nothing, such as a principal looking around. */
  language: string;
  schoolId: string;
  today: string;
}): Promise<SchoolAnswer<LibraryPage>> {
  "use cache: private";

  const [found, teaching, plans, lessons] = await Promise.all([
    readLibraryItem({ itemId, schoolId }),
    askTeaching({ schoolId, until: toUntil(today) }),
    listItemPlans(itemId),
    listItemLessons(itemId),
  ]);

  if (found.status !== "ready") {
    return found;
  }

  if (teaching.status !== "ready") {
    return teaching;
  }

  const item = found.data;
  const { schools, tracks } = teaching.data;
  const { others, track } = pickTrack({ classSubjectId, item, tracks });
  const school = schools.find(({ id }) => id === track?.schoolId);

  const plan = pickPlan({
    age: track?.age ?? null,
    language: getTeachingLanguage(school?.languages ?? [language]),
    plans,
  });

  const asked = tracks
    .flatMap((one) => one.planned)
    .some(({ itemIds, planId }) => planId === null && itemIds.includes(itemId));

  const waiting = asked ? "writing" : "notWritten";

  return {
    data: {
      item,
      lessons,
      others,
      plan,
      planned:
        track?.planned.find(
          ({ itemIds, state }) => state === "planned" && itemIds.includes(itemId),
        ) ?? null,
      state: plan ? "ready" : waiting,
      time: track && findFreeTime(track),
      track,
    },
    status: "ready",
  };
}
