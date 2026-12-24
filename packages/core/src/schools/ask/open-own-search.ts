import "server-only";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { z } from "zod";
import { askSchoolNow } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { defineSchoolTask } from "../phone/define-school-task";
import { wordsSchema } from "../places/place-words-schema";
import { readName } from "../places/read-name";
import { getSchoolWords } from "../schools/get-school-words";
import { getMyName } from "../schools/my-name";
import { dayItemSchema } from "../student/day-contract";
import { getWorkLessons } from "../student/get-my-day";
import { isOngoing } from "../student/is-ongoing";
import { listMyWork } from "../student/list-my-work";
import { toItem } from "../student/plan-day";

const ownSearchSchema = z.object({
  subjects: z.array(z.object({ id: z.string(), key: z.string(), name: z.string() })),
  words: wordsSchema.nullable(),
  /** What they can do now, and what they did, newest first. */
  work: z.array(dayItemSchema),
});

export type OwnSearch = z.output<typeof ownSearchSchema>;

export const openOwnSearchInput = z.strictObject({ language: z.enum(SUPPORTED_LOCALES) });

/** What a student's search box knows: their own subjects and work, and nothing of anybody else. */
export async function readOwnSearch({
  language,
}: z.output<typeof openOwnSearchInput>): Promise<SchoolAnswer<OwnSearch>> {
  const [answer, me] = await Promise.all([askSchoolNow(listMyWork, {}), getMyName()]);

  if (answer.status !== "ready") {
    return answer;
  }

  if (!me?.isStudent) {
    return { status: "notFound" };
  }

  const { data: mine } = answer;

  const [lessons, words] = await Promise.all([
    getWorkLessons(mine),
    getSchoolWords({ language, schoolId: me.schoolId }),
  ]);

  const subjectOf = new Map(mine.subjects.map((subject) => [subject.id, subject]));

  const work = mine.work.filter(
    (given) =>
      given.kind !== "quickCheck" &&
      ((given.isDone && given.kind !== "test") ||
        (mine.isYearOpen && isOngoing({ given, now: mine.now }))),
  );

  return {
    data: {
      subjects: mine.subjects.map(({ id, key, name }) => ({
        id,
        key,
        name: readName({ language, languages: mine.languages, name }),
      })),
      words,
      work: work.toReversed().flatMap((given) => {
        const subject = subjectOf.get(given.classSubjectId);
        const item = subject && toItem({ given, library: { lessons }, subject });
        return item?.title ? [item] : [];
      }),
    },
    status: answer.status,
  };
}

export const openOwnSearch = defineSchoolTask({
  input: openOwnSearchInput,
  name: "openOwnSearch",
  output: ownSearchSchema,
  run: readOwnSearch,
});
