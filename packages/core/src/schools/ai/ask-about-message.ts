import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { hasAiLeft } from "./ai-stop";
import { isAiToolChosen } from "./ai-tools";
import { askForSchool } from "./ask-for-school";
import { familySaidNo } from "./may-use-ai";

/**
 * Whether a model may put a school's and a family's words in each other's language, or into text and voice.
 * The school can turn it off, and a family's no to AI counts for what's about their child. What a teacher wrote to
 * a whole class is about none of them, what goes to a picked few is about each (`listAboutIds`), and what one family
 * says back is about theirs.
 */
export async function mayAiReadMessage({
  aboutId,
  childIds = [],
  db,
  school,
  startedAt,
}: {
  aboutId: string | null;
  childIds?: readonly string[];
  db: SchoolsDb;
  school: SchoolFacts;
  /** When a message that's on its way was written. */
  startedAt?: Date;
}): Promise<boolean> {
  const { aiStop, settings } = school;

  if (!isAiToolChosen(settings, "messages") || !hasAiLeft({ aiStop, now: new Date(), startedAt })) {
    return false;
  }

  for (const personId of new Set([...(aboutId ? [aboutId] : []), ...childIds])) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    if (await familySaidNo(db, personId)) {
      return false;
    }
  }

  return true;
}

/**
 * The one way a message's words reach a model, once `mayAiReadMessage` said yes: only to providers that keep
 * nothing. Every name is taken out before (`hideNames`), so call it with nobody's. Null when the school has nothing
 * left this month, and then it goes as it was written.
 */
export function askAboutMessage<Result>(asked: {
  ask: () => Promise<Result>;
  forecastUsd?: number;
  schoolId: string;
  startedAt?: Date;
}): Promise<Result | null> {
  return askForSchool({ allows: "student", ...asked });
}
