import "server-only";
import { type SchoolAnswer } from "../access/school-answer";
import { getSharedCurricula, listPlaceCurricula } from "../curricula/shared-curricula";
import { findPlace } from "../places/find-place";
import { type Localized } from "../places/place-schema";
import { type TeachingTrack } from "../teaching/list-teaching";
import { type ListedItem } from "./library-contract";
import { type SearchedItem } from "./list-own-items";
import { listUnitsOf } from "./list-units";
import { listTrackItems, readOwnItems, readTracks } from "./teaching-tracks";

type Offered = { curriculum: string; grade: string; subject: string };

export type LibrarySubject = {
  /** Whether they teach it. */
  isMine: boolean;
  key: string;
  name: Localized;
};

export type SubjectShelf = {
  gradeKey: string;
  /** Every grade this subject has something for, from the youngest. */
  grades: { key: string; name: Localized }[];
  subject: Omit<LibrarySubject, "isMine">;
  units: {
    items: (ListedItem & {
      /** Every class of theirs in this grade had it. */
      isTaught: boolean;
    })[];
    name: string | null;
  }[];
};

/** What each grade of each subject can be taught from, in a place or at one school. */
async function listOffered({
  own,
  place,
  tracks,
}: {
  own: readonly SearchedItem[];
  place: string;
  tracks: readonly TeachingTrack[];
}): Promise<Offered[]> {
  const placed = await listPlaceCurricula(place);
  const known = new Set(placed.map(({ publisherId }) => publisherId));
  const followed = [...new Set(tracks.flatMap(({ curriculum }) => curriculum ?? []))];
  // A class can follow another place's.
  const others = await getSharedCurricula(followed.filter((id) => !known.has(id)).toSorted());

  const official = [...others, ...placed].flatMap(({ counts, publisherId }) =>
    counts.map(({ grade, subject }) => ({ curriculum: publisherId, grade, subject })),
  );

  const ofSchool = own
    .filter(({ teachable }) => teachable)
    .flatMap(({ curriculum, grades, subjects }) =>
      grades.flatMap((grade) => subjects.map((subject) => ({ curriculum, grade, subject }))),
    );

  return [...ofSchool, ...official];
}

async function readShelves({ place: code, schoolId }: { place: string; schoolId: string }) {
  const answer = await readTracks(schoolId);

  if (answer.status !== "ready") {
    return answer;
  }

  const { data: tracks } = answer;
  const own = await readOwnItems(schoolId);
  const place = findPlace({ code });

  const names = new Map<string, Localized>([
    ...place.subjects.map(({ key, name }) => [key, name] as const),
    ...tracks.map((track) => [track.subjectKey, track.subjectName] as const),
  ]);

  const gradeNames = new Map<string, Localized>([
    ...place.stages.flatMap(({ grades }) => grades.map(({ key, name }) => [key, name] as const)),
    ...tracks.map((track) => [track.gradeKey, track.gradeName] as const),
  ]);

  return {
    data: { gradeNames, names, offered: await listOffered({ own, place: code, tracks }), tracks },
    status: "ready" as const,
  };
}

/** The subjects the library has something for: theirs first, and then the rest in the place's order. */
export async function listLibrarySubjects(asked: {
  place: string;
  schoolId: string;
}): Promise<SchoolAnswer<LibrarySubject[]>> {
  "use cache: private";

  const answer = await readShelves(asked);

  if (answer.status !== "ready") {
    return answer;
  }

  const { names, offered, tracks } = answer.data;
  const has = new Set(offered.map(({ subject }) => subject));
  const mine = new Set(tracks.map(({ subjectKey }) => subjectKey));

  return {
    data: [...new Set([...mine, ...names.keys()])]
      .filter((key) => has.has(key))
      .map((key) => ({ isMine: mine.has(key), key, name: names.get(key) ?? { en: key } })),
    status: "ready",
  };
}

/** One subject's year for a grade, by unit: what's written, and what their own classes had. */
export async function getSubjectShelf({
  grade,
  subject,
  ...asked
}: {
  /** The one they picked. Without it, the grade they teach. */
  grade?: string;
  place: string;
  schoolId: string;
  subject: string;
}): Promise<SchoolAnswer<SubjectShelf>> {
  "use cache: private";

  const answer = await readShelves(asked);

  if (answer.status !== "ready") {
    return answer;
  }

  const { gradeNames, names, offered, tracks } = answer.data;
  const ofSubject = offered.filter((one) => one.subject === subject);
  const has = new Set(ofSubject.map((one) => one.grade));
  const gradeKeys = [...gradeNames.keys()].filter((key) => has.has(key));

  const taught = tracks.toSorted(
    (a, b) => Number(b.subjectKey === subject) - Number(a.subjectKey === subject),
  );

  const gradeKey =
    [grade, ...taught.map((track) => track.gradeKey)].find(
      (key) => key !== undefined && gradeKeys.includes(key),
    ) ?? gradeKeys[0];

  if (!gradeKey) {
    return { status: "notFound" };
  }

  const mine = tracks.filter(
    (track) => track.subjectKey === subject && track.gradeKey === gradeKey && track.curriculum,
  );

  const official = ofSubject.find((one) => one.grade === gradeKey);

  const items = await listTrackItems({
    curriculum: mine[0]?.curriculum ?? official?.curriculum ?? null,
    gradeKey,
    schoolId: asked.schoolId,
    subjectKey: subject,
  });

  const units = await listUnitsOf({ items, schoolId: asked.schoolId });

  return {
    data: {
      gradeKey,
      grades: gradeKeys.map((key) => ({ key, name: gradeNames.get(key) ?? { en: key } })),
      subject: { key: subject, name: names.get(subject) ?? { en: subject } },
      units: units.map(({ items: inside, name }) => ({
        items: inside.map((item) => ({
          ...item,
          isTaught:
            mine.length > 0 && mine.every(({ taughtItemIds }) => taughtItemIds.includes(item.id)),
        })),
        name,
      })),
    },
    status: "ready",
  };
}
