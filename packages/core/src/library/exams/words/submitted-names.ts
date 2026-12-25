import { type TransactionClient, db } from "@zoonk/db";
import { loadExamWords } from "./exam-words-store";

/**
 * A form shown before the exam's first words still submits the names it showed, so a name the
 * exam now words another way is read through the stored words.
 */
export async function loadSubmittedName(
  { examBlueprintId, language }: { examBlueprintId: string; language: string },
  client: TransactionClient = db,
): Promise<(name: string) => string> {
  const words = await loadExamWords({ examBlueprintId, language }, client);
  return (name) => (Object.hasOwn(words, name) ? (words[name] ?? name) : name);
}
