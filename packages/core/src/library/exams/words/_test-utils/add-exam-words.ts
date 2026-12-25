import { db } from "@zoonk/db";
import { saveExamWords } from "../exam-words-store";

export function addExamWords(input: Parameters<typeof saveExamWords>[1]) {
  return db.transaction((tx) => saveExamWords(tx, input));
}
