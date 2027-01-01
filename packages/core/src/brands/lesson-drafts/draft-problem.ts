import { countCharacters } from "../lessons/page-lesson-limits";

export type DraftProblem = {
  code:
    | "addScreen"
    | "answerNext"
    | "caseCount"
    | "commandFirst"
    | "emptyGroup"
    | "endOnProduct"
    | "fillIn"
    | "notAddress"
    | "notNumber"
    | "oneRight"
    | "oneUnit"
    | "openOnResult"
    | "pickCover"
    | "pickPicture"
    | "tooLong"
    | "tooManyGuesses"
    | "tooManyScreens"
    | "tooManyWords"
    | "twoButtons";
  field: string;
  /** Null for what the lesson itself lacks. */
  screenId: string | null;
};

export type Found = Omit<DraftProblem, "screenId">;

export function wordsProblem(field: string, text: string, most: number): Found[] {
  const count = countCharacters(text);

  if (count === 0) {
    return [{ code: "fillIn", field }];
  }

  return count > most ? [{ code: "tooLong", field }] : [];
}

export const tooLongProblem = (field: string, text: string, most: number): Found[] =>
  countCharacters(text) > most ? [{ code: "tooLong", field }] : [];
