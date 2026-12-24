import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type SchoolAnswer } from "../access/school-answer";
import { type FoundItem, findInLibrary, foundItemSchema } from "../library/find-in-library";
import { defineSchoolTask } from "../phone/define-school-task";
import { getMySchools } from "../schools/my-schools";
import { MAX_TYPED } from "./find-people";
import { matchWord, toWords } from "./words";

const MOST_ITEMS = 4;
const LONGEST_PART = 3;
const SHORTEST_CODE = 3;

const topicsSchema = z.object({ items: z.array(foundItemSchema) });

export type FoundTopics = z.output<typeof topicsSchema>;

export const findTopicsInput = z.strictObject({
  schoolId: uuidSchema(),
  typed: z.string().trim().min(1).max(MAX_TYPED),
});

/** "EF06MA07", "EF 6 MA 7" and "6.RP.3", and never "6A" or a sentence with a number in it. */
function looksLikeCode(words: readonly string[]): boolean {
  const said = words.join("");

  return (
    said.length >= SHORTEST_CODE &&
    /\d/u.test(said) &&
    /\p{L}/u.test(said) &&
    words.every((word) => /\d/u.test(word) || word.length <= LONGEST_PART)
  );
}

/**
 * The library answers with its nearest, since a teacher there wants something to teach. Here somebody may be
 * after a person or a page, so only a topic that says every word shows.
 */
function saysAll({ title }: FoundItem, words: readonly string[]): boolean {
  const own = toWords(title);
  return words.every((typed) => own.some((word) => matchWord({ typed, word }) > 0));
}

/** Official topics that say these words, or whose code they are, for whoever plans classes. */
export async function findTopics({
  schoolId,
  typed,
}: z.output<typeof findTopicsInput>): Promise<SchoolAnswer<FoundTopics>> {
  const mine = await getMySchools();
  const school = [mine?.current, ...(mine?.schools ?? [])].find((one) => one?.id === schoolId);

  if (!school) {
    return { status: mine ? "notFound" : "signedOut" };
  }

  const words = toWords(typed);
  const answer = await findInLibrary({ place: school.place, schoolId, typed });

  if (answer.status !== "ready") {
    return answer;
  }

  const isCode = looksLikeCode(words);

  return {
    data: {
      items: answer.data
        .filter((item) => isCode || (words.length > 0 && saysAll(item, words)))
        .slice(0, MOST_ITEMS),
    },
    status: answer.status,
  };
}

export const findSchoolTopics = defineSchoolTask({
  input: findTopicsInput,
  name: "findTopics",
  output: topicsSchema,
  run: findTopics,
});
