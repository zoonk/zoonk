import "server-only";
import { getSharedMarks } from "../marks/get-marks";
import { type Words } from "../places/place-words-schema";
import { readName } from "../places/read-name";
import { getSchoolWords } from "../schools/get-school-words";
import { getMyName } from "../schools/my-name";
import { askMyWork, getMyLibrary } from "../student/get-my-day";
import { isOngoing } from "../student/is-ongoing";
import { type DayItem, toItem } from "../student/plan-day";

export type OwnSearch = {
  /** A teacher shared something of their grades. */
  hasMarks: boolean;
  subjects: { id: string; key: string; name: string }[];
  words: Words | null;
  /** What they can do now, and what they did, newest first. */
  work: DayItem[];
};

const NOTHING: OwnSearch = { hasMarks: false, subjects: [], words: null, work: [] };

/** What a student's search box knows: their own subjects and work, and nothing of anybody else. */
export async function openOwnSearch({ language }: { language: string }): Promise<OwnSearch> {
  const [answer, me] = await Promise.all([askMyWork(), getMyName()]);

  if (answer.status !== "ready" || !me?.isStudent) {
    return NOTHING;
  }

  const { data: mine } = answer;

  const [library, marks, words] = await Promise.all([
    getMyLibrary(mine),
    getSharedMarks({ personId: me.personId }),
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
    hasMarks: marks.status === "ready" && marks.data !== null,
    subjects: mine.subjects.map(({ id, key, name }) => ({
      id,
      key,
      name: readName({ language, languages: mine.languages, name }),
    })),
    words,
    work: work.toReversed().flatMap((given) => {
      const subject = subjectOf.get(given.classSubjectId);
      const item = subject && toItem({ given, library, subject });
      return item?.title ? [item] : [];
    }),
  };
}
