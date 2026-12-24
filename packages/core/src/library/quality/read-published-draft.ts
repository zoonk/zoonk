import "server-only";
import { type PublishedDraftState } from "./_utils/published-versions";
import { readLessonPractice } from "./practice-read";

/** Internal workflow bridge; one cheap call on a new draft, whose findings go to its fix. */
export async function readPublishedDraft(state: PublishedDraftState): Promise<PublishedDraftState> {
  const { gate, version } = state;
  return { ...state, practiceRead: await readLessonPractice({ ...gate, lesson: version.lesson }) };
}
