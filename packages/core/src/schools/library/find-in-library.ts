import "server-only";
import { toIdKey } from "../../library/_utils/shared-rows";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { buildItemIndex, findItems } from "../curricula/find-items";
import { listPlaceCurricula } from "../curricula/shared-curricula";
import { listTeaching } from "../teaching/list-teaching";
import { getSharedIndexes } from "./search-library";
import { listWrittenItems } from "./shared-items";
import { readOwnItems } from "./teaching-tracks";

const MOST_FOUND = 12;

export type FoundItem = {
  code: string | null;
  /** Shown only when what was found is from more than one. */
  gradeKey: string | null;
  id: string;
  isWritten: boolean;
  title: string;
};

/**
 * What a teacher typed, as a code written any way or as words. Their own classes' curriculum answers
 * first, with their grades ahead, and the rest of the place's after it.
 */
export async function findInLibrary({
  place,
  schoolId,
  typed,
}: {
  place: string;
  schoolId: string;
  typed: string;
}): Promise<SchoolAnswer<FoundItem[]>> {
  "use cache: private";

  const answer = await askSchool(listTeaching, { range: { days: 0, kind: "ahead" }, schoolId });

  if (answer.status !== "ready") {
    return answer;
  }

  const { tracks } = answer.data;
  const followed = [...new Set(tracks.flatMap(({ curriculum }) => curriculum ?? []))];

  const [placed, own] = await Promise.all([listPlaceCurricula(place), readOwnItems(schoolId)]);

  const others = placed
    .map(({ publisherId }) => publisherId)
    .filter((id) => !followed.includes(id));

  const shared = await getSharedIndexes([...followed, ...others]);

  const indexes = [
    buildItemIndex(own.map((item) => ({ ...item, hidesText: false }))),
    ...shared,
  ].filter(({ items }) => items.length > 0);

  // Each class's own grade and subject first, one match from each in turn.
  const lists = indexes.flatMap((index) => {
    const here = tracks.filter(({ curriculum }) => index.items[0]?.curriculum === curriculum);

    return (here.length > 0 ? here : [null]).map((track) =>
      findItems({
        grade: track?.gradeKey,
        index,
        limit: MOST_FOUND,
        subject: track?.subjectKey,
        typed,
      }),
    );
  });

  const turns = Array.from({ length: MOST_FOUND }, (_, turn) =>
    lists.flatMap((list) => list[turn] ?? []),
  ).flat();

  const found = [...new Map(turns.map((item) => [item.id, item])).values()].slice(0, MOST_FOUND);
  const written = new Set(await listWrittenItems(toIdKey(found.map(({ id }) => id))));
  const isMixed = new Set(found.map(({ grades }) => grades.join(" "))).size > 1;

  return {
    data: found.map(({ code, grades, hidesText, id, shortTitle, text }) => ({
      code,
      gradeKey: isMixed ? (grades[0] ?? null) : null,
      id,
      isWritten: written.has(id),
      title: shortTitle ?? (hidesText ? (code ?? "") : text),
    })),
    status: "ready",
  };
}
