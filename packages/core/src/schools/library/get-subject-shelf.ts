import "server-only";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { listClasses } from "../classes/list-classes";
import { getSharedCurricula, listPlaceCurricula } from "../curricula/shared-curricula";
import { findPlace } from "../places/find-place";
import { type Localized } from "../places/place-schema";
import { type TeachingTrack } from "../teaching/list-teaching";
import { type ListedItem } from "./library-contract";
import { type SearchedItem } from "./list-own-items";
import { listUnitsOf } from "./list-units";
import { listTrackItems, nameSubjects, readOwnItems, readTracks } from "./teaching-tracks";

type Offered = { curriculum: string; grade: string; subject: string };

type Asked = {
  /** A university's teachers have only what it brought: no country lists what grown-ups learn. */
  isForGrownUps: boolean;
  place: string;
  schoolId: string;
};

export type LibrarySubject = {
  /** Whether they teach it, or their school does when they run it. */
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
  isForGrownUps,
  own,
  place,
  tracks,
}: Omit<Asked, "schoolId"> & {
  own: readonly SearchedItem[];
  tracks: readonly TeachingTrack[];
}): Promise<Offered[]> {
  const placed = isForGrownUps ? [] : await listPlaceCurricula(place);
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

/** What they teach, or what their school's classes learn for whoever runs it, so nobody starts at the babies' shelf. */
async function listTaught({
  schoolId,
  tracks,
}: Pick<Asked, "schoolId"> & { tracks: readonly TeachingTrack[] }): Promise<
  readonly Pick<TeachingTrack, "gradeKey" | "subjectKey">[]
> {
  if (tracks.length > 0) {
    return tracks;
  }

  const answer = await askSchool(listClasses, { schoolId });

  return answer.status === "ready"
    ? answer.data.classes.flatMap(({ gradeKeys, subjects }) =>
        subjects.flatMap(({ key }) => gradeKeys.map((gradeKey) => ({ gradeKey, subjectKey: key }))),
      )
    : [];
}

async function readShelves({ isForGrownUps, place: code, schoolId }: Asked) {
  const answer = await readTracks(schoolId);

  if (answer.status !== "ready") {
    return answer;
  }

  const { data: tracks } = answer;
  const place = findPlace({ code });

  const [own, taught] = await Promise.all([
    readOwnItems(schoolId),
    listTaught({ schoolId, tracks }),
  ]);

  const names = nameSubjects({ place, tracks });

  const gradeNames = new Map<string, Localized>([
    ...place.stages.flatMap(({ grades }) => grades.map(({ key, name }) => [key, name] as const)),
    ...tracks.map((track) => [track.gradeKey, track.gradeName] as const),
  ]);

  return {
    data: {
      gradeNames,
      names,
      offered: await listOffered({ isForGrownUps, own, place: code, tracks }),
      taught,
      tracks,
    },
    status: "ready" as const,
  };
}

/** The subjects the library has something for: theirs first, and then the rest in the place's order. */
export async function listLibrarySubjects(asked: Asked): Promise<SchoolAnswer<LibrarySubject[]>> {
  "use cache: private";

  const answer = await readShelves(asked);

  if (answer.status !== "ready") {
    return answer;
  }

  const { names, offered, taught } = answer.data;
  const has = new Set(offered.map(({ subject }) => subject));
  const mine = new Set(taught.map(({ subjectKey }) => subjectKey));

  return {
    data: [...new Set([...mine, ...names.keys()])]
      .filter((key) => has.has(key))
      .map((key) => ({ isMine: mine.has(key), key, name: names.get(key) ?? { en: key } })),
    status: "ready",
  };
}

/** With nothing for the grade they teach, the last one before it, or the first there is. */
function findNearestGrade({
  all,
  gradeKeys,
  wanted: [first = ""],
}: {
  /** Every grade of the place, from the youngest. */
  all: readonly string[];
  gradeKeys: readonly string[];
  wanted: readonly string[];
}): string | undefined {
  const before = new Set(all.slice(0, Math.max(0, all.indexOf(first))));
  return gradeKeys.findLast((key) => before.has(key)) ?? gradeKeys[0];
}

/** One subject's year for a grade, by unit: what's written, and what their own classes had. */
export async function getSubjectShelf({
  grade,
  subject,
  ...asked
}: Asked & {
  /** The one they picked. Without it, the grade they or their school teach. */
  grade?: string;
  subject: string;
}): Promise<SchoolAnswer<SubjectShelf>> {
  "use cache: private";

  const answer = await readShelves(asked);

  if (answer.status !== "ready") {
    return answer;
  }

  const { gradeNames, names, offered, taught, tracks } = answer.data;
  const ofSubject = offered.filter((one) => one.subject === subject);
  const has = new Set(ofSubject.map((one) => one.grade));
  const gradeKeys = [...gradeNames.keys()].filter((key) => has.has(key));

  const byNearest = taught.toSorted(
    (a, b) => Number(b.subjectKey === subject) - Number(a.subjectKey === subject),
  );

  const wanted = [grade, ...byNearest.map((one) => one.gradeKey)].flatMap((key) => key ?? []);

  const gradeKey =
    wanted.find((key) => gradeKeys.includes(key)) ??
    findNearestGrade({ all: [...gradeNames.keys()], gradeKeys, wanted });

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
