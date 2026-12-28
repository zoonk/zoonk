import "server-only";
import { sql } from "@zoonk/db";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { cacheLife, cacheTag } from "next/cache";
import { SCHOOL_LIBRARY_CACHE_TAG } from "../../cache/tags";
import { toIdKey } from "../../library/_utils/shared-rows";
import { type SchoolAnswer } from "../access/school-answer";
import { readSharedLibrary } from "../access/shared-library";
import { CURRICULA_TAG, listPlaceCurricula } from "../curricula/shared-curricula";
import { findPlace } from "../places/find-place";
import { type Localized } from "../places/place-schema";
import { type TeachingTrack } from "../teaching/list-teaching";
import { keepAskable } from "./count-questions";
import { type ListedItem } from "./library-contract";
import { listGradeItems } from "./shared-items";
import { readTracks } from "./teaching-tracks";

type Taught = { curriculum: string; gradeKey: string; skillIds: string[]; subjectKey: string };

/** The skills behind each grade of each subject of these curricula. */
async function listGradeSkills(publisherIds: string[]): Promise<Taught[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(CURRICULA_TAG, SCHOOL_LIBRARY_CACHE_TAG);

  return readSharedLibrary(async (db) => {
    const { rows } = await db.execute<Taught>(sql`
      SELECT framework.publisher_id AS curriculum, grade AS "gradeKey", subject AS "subjectKey",
        array_agg(DISTINCT link.skill_id::text) AS "skillIds"
      FROM curriculum_items item
        JOIN curriculum_frameworks framework ON framework.id = item.framework_id
        JOIN curriculum_item_skills link ON link.item_id = item.id,
        unnest(item.grade_keys) AS grade, unnest(item.subject_keys) AS subject
      WHERE item.is_teachable AND framework.school_id = ${SHARED_LIBRARY}::uuid
        AND framework.publisher_id = ANY(${sql.param(publisherIds)}::text[])
      GROUP BY 1, 2, 3`);

    return rows;
  });
}

export type QuestionShelf = {
  /** Null when nobody wrote a question for any of its grades yet. */
  gradeKey: string | null;
  gradeKeys: string[];
  items: (ListedItem & { questions: number })[];
  subjectKey: string | null;
  subjects: { key: string; name: Localized }[];
};

/** Their own class's first, then the place's own order. */
function pickKey({
  asked,
  keys,
  own,
}: {
  asked: string | undefined;
  keys: readonly string[];
  own: readonly string[];
}): string | null {
  return [asked, ...own].find((key) => key !== undefined && keys.includes(key)) ?? keys[0] ?? null;
}

function toFollowed(tracks: readonly TeachingTrack[]) {
  return tracks.flatMap(({ curriculum }) => curriculum ?? []);
}

/**
 * The grades somebody teaches, and then the ones before, to ask what a class should remember. Never one ahead of
 * their students, nor a school's grades at a university. Whoever teaches none sees them all.
 */
function listGradesToShow({
  grades,
  own,
}: {
  /** The place's, from the youngest. */
  grades: readonly { age: number; key: string }[];
  own: readonly string[];
}): string[] {
  if (own.length === 0) {
    return grades.map(({ key }) => key);
  }

  const oldest = Math.max(...grades.filter(({ key }) => own.includes(key)).map(({ age }) => age));

  const before = grades
    .filter(({ age, key }) => age < oldest && !own.includes(key))
    .toReversed()
    .map(({ key }) => key);

  return [...own, ...before];
}

/** The official codes of one grade and subject that have questions, starting from what this teacher teaches. */
export async function getQuestionShelf({
  grade,
  place: code,
  schoolId,
  subject,
}: {
  grade: string | undefined;
  place: string;
  schoolId: string;
  subject: string | undefined;
}): Promise<SchoolAnswer<QuestionShelf>> {
  "use cache: private";

  const answer = await readTracks(schoolId);

  if (answer.status !== "ready") {
    return answer;
  }

  const { data: tracks } = answer;
  const placed = await listPlaceCurricula(code);
  const place = findPlace({ code });
  const grades = place.stages.flatMap((stage) => stage.grades);

  const ages = new Map(
    tracks.flatMap(({ age, gradeKey }) => (age === null ? [] : [[gradeKey, age]])),
  );

  const ageOf = (key: string) =>
    grades.find((one) => one.key === key)?.age ?? ages.get(key) ?? null;

  const taught = await keepAskable({
    ageOf: ({ gradeKey }) => ageOf(gradeKey),
    items: await listGradeSkills(
      toIdKey([...toFollowed(tracks), ...placed.map(({ publisherId }) => publisherId)]),
    ),
  });

  const has = new Set(taught.map(({ gradeKey }) => gradeKey));

  const gradeKeys = listGradesToShow({
    grades,
    own: [...new Set(tracks.map((track) => track.gradeKey))],
  }).filter((key) => has.has(key));

  const gradeKey = pickKey({
    asked: grade,
    keys: gradeKeys,
    own: tracks.map((track) => track.gradeKey),
  });

  const ofGrade = taught.filter((one) => one.gradeKey === gradeKey);
  const mine = tracks.filter((track) => track.gradeKey === gradeKey);

  const names = new Map([
    ...place.subjects.map(({ key, name }) => [key, name] as const),
    ...tracks.map((track) => [track.subjectKey, track.subjectName] as const),
  ]);

  const subjectKeys = [...names.keys()].filter((key) =>
    ofGrade.some(({ subjectKey }) => subjectKey === key),
  );

  const subjectKey = pickKey({
    asked: subject,
    keys: subjectKeys,
    own: mine.map((track) => track.subjectKey),
  });

  const followed = toFollowed(mine.filter((track) => track.subjectKey === subjectKey));
  const lists = ofGrade.filter((one) => one.subjectKey === subjectKey);
  const list = lists.find(({ curriculum }) => followed.includes(curriculum)) ?? lists[0];

  return {
    data: {
      gradeKey,
      gradeKeys,
      items: list
        ? await keepAskable({
            ageOf: () => ageOf(list.gradeKey),
            items: await listGradeItems({
              curriculum: list.curriculum,
              gradeKey: list.gradeKey,
              subjectKey: list.subjectKey,
            }),
          })
        : [],
      subjectKey,
      subjects: subjectKeys.map((key) => ({ key, name: names.get(key) ?? { en: key } })),
    },
    status: "ready",
  };
}
