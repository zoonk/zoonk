import "server-only";
import { runWithAiOpen } from "@zoonk/ai/ai-lock";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { isAiToolOn } from "./ai-tools";
import { familySaidNo } from "./may-use-ai";

/**
 * Whether a model may put a school's and a family's words in each other's language, or into text and voice.
 * The school can turn it off, and a family's no to AI counts for what's about their child.
 */
export async function mayAiReadMessage({
  aboutId,
  db,
  school,
}: {
  aboutId: string | null;
  db: SchoolsDb;
  school: SchoolFacts;
}): Promise<boolean> {
  return isAiToolOn(school.settings, "messages") && !(aboutId && (await familySaidNo(db, aboutId)));
}

/**
 * The one way a message's words reach a model, once `mayAiReadMessage` said yes: only to providers that keep
 * nothing. Every name is taken out before (`hideNames`), so call it with nobody's.
 */
export function askAboutMessage<Result>(
  schoolId: string,
  ask: () => Promise<Result>,
): Promise<Result> {
  return runWithAiOpen({ allows: "student", schoolId }, ask);
}
