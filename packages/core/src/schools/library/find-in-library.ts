import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { toIdKey } from "../../library/_utils/shared-rows";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { buildItemIndex, findItems } from "../curricula/find-items";
import { listPlaceCurricula } from "../curricula/shared-curricula";
import { defineSchoolTask } from "../phone/define-school-task";
import { listTeaching } from "../teaching/list-teaching";
import { creditSchema } from "./library-contract";
import { getSharedIndexes } from "./search-library";
import { listWrittenItems } from "./shared-items";
import { readOwnItems } from "./teaching-tracks";

const MOST_FOUND = 12;

export const foundItemSchema = z
  .object({
    /** Theirs that follow it, so it can be planned for them. */
    classes: z.array(
      z.object({
        classId: z.string(),
        className: z.string(),
        /** Null for the whole class. */
        gradeKey: z.string().nullable(),
        subjectId: z.string(),
      }),
    ),
    code: z.string().nullable(),
    /** Null when the title is ours, or its license asks for nothing. */
    credit: creditSchema.nullable(),
    /** Null when everything found is of one grade. */
    gradeKey: z.string().nullable(),
    id: z.string(),
    /** An exam's code is never written itself: it opens the topics it asks about. */
    isWritten: z.boolean(),
    title: z.string(),
  })
  .meta({ id: "FoundTopic" });
export type FoundItem = z.output<typeof foundItemSchema>;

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
    buildItemIndex(own.map((item) => ({ ...item, credit: null, hidesText: false, isExam: false }))),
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
    data: found.map(
      ({
        code,
        credit,
        curriculum,
        grades,
        hidesText,
        id,
        isExam,
        shortTitle,
        subjects,
        text,
      }) => ({
        classes: tracks
          .filter(
            (track) =>
              track.curriculum === curriculum &&
              grades.includes(track.gradeKey) &&
              subjects.includes(track.subjectKey),
          )
          .map(({ classId, className, classSubjectId, gradeKey, isOneOfSeveral }) => ({
            classId,
            className,
            gradeKey: isOneOfSeveral ? gradeKey : null,
            subjectId: classSubjectId,
          })),
        code,
        credit,
        gradeKey: isMixed ? (grades[0] ?? null) : null,
        id,
        isWritten: isExam || written.has(id),
        title: shortTitle ?? (hidesText ? (code ?? "") : text),
      }),
    ),
    status: "ready",
  };
}

const MOST_TYPED = 200;

export const searchLibrary = defineSchoolTask({
  input: z.strictObject({
    /** The school's place. */
    place: z.string().min(1),
    schoolId: uuidSchema(),
    typed: z.string().max(MOST_TYPED),
  }),
  name: "searchLibrary",
  output: z.object({ items: z.array(foundItemSchema) }),
  run: async (asked) => {
    const answer = await findInLibrary(asked);

    return answer.status === "ready"
      ? { data: { items: answer.data }, status: answer.status }
      : answer;
  },
});
