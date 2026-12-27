import "server-only";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { z } from "zod";
import { askSchoolNow } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { type Words } from "../places/place-words-schema";
import { readName } from "../places/read-name";
import { getSchoolWords } from "../schools/get-school-words";
import { getMyName } from "../schools/my-name";
import { getMySchools } from "../schools/my-schools";
import { type DayItem } from "../student/day-contract";
import { getWorkLessons } from "../student/get-my-day";
import { listMyWork } from "../student/list-my-work";
import { toItem } from "../student/plan-day";

export type OwnSearch = {
  subjects: { id: string; key: string; name: string }[];
  words: Words | null;
  /** What they can do now, and what they did, newest first. */
  work: DayItem[];
};

export const openOwnSearchInput = z.strictObject({ language: z.enum(SUPPORTED_LOCALES) });

/** What a student's search box knows: their own subjects and work, and nothing of anybody else. */
export async function readOwnSearch({
  language,
}: z.output<typeof openOwnSearchInput>): Promise<SchoolAnswer<OwnSearch>> {
  const [answer, me, schools] = await Promise.all([
    askSchoolNow(listMyWork, {}),
    getMyName(),
    getMySchools(),
  ]);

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

  // A subject's page is its lessons.
  const hasLessons = schools?.schools.some((school) => school.hasLessons) ?? false;
  const subjectOf = new Map(mine.subjects.map((subject) => [subject.id, subject]));

  const work = mine.work.filter(
    (given) =>
      given.kind !== "quickCheck" &&
      ((given.isDone && given.kind !== "test") || (mine.isYearOpen && given.isOpen)),
  );

  return {
    data: {
      subjects: (hasLessons ? mine.subjects : []).map(({ id, key, name }) => ({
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
