import "server-only";
import { listPiecesToCome } from "../content/get-item-wait";

/** What's still on its way for an item, beside what can be used already. */
export async function readMoreToCome({
  hasLessons,
  saysMore,
  ...asked
}: Parameters<typeof listPiecesToCome>[0] & { hasLessons: boolean; saysMore: boolean }): Promise<
  Pick<LibraryPage, "moreLessons" | "moreWriting">
> {
  const toCome = saysMore ? await listPiecesToCome(asked) : [];

  return {
    moreLessons: hasLessons && toCome.includes("lessons"),
    moreWriting: toCome.includes("writingTask"),
  };
}
