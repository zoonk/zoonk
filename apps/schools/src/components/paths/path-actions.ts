"use server";

import { type ChangeAnswer, runChange } from "@/lib/run-change";
import { askSchoolNow, changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { askForMissing, askForStops } from "@zoonk/core/schools/paths/ask-for-missing";
import { findPathsNow } from "@zoonk/core/schools/paths/get-paths-to-give";
import { addToPath, givePaths } from "@zoonk/core/schools/paths/give-paths";
import { type PathRow } from "@zoonk/core/schools/paths/path-contract";
import { type PathAsked, pathAskedSchema } from "@zoonk/core/schools/paths/see-path-needs";
import { seeStopQuestions } from "@zoonk/core/schools/paths/see-stop-questions";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { type z } from "zod";

/** Who got a path, or why nobody did. */
export async function givePathsAction(
  key: Unchecked<string>,
  input: Unchecked<z.input<typeof givePaths.input>>,
): Promise<ChangeAnswer<z.output<typeof givePaths.output>>> {
  const sent = givePaths.input.safeParse(input);

  return sent.success && isUuid(key)
    ? changeSchool(givePaths, sent.data, { key })
    : { message: "It isn't a path.", status: "invalid" };
}

export async function addToPathAction(
  input: Unchecked<z.input<typeof addToPath.input>>,
): Promise<ChangeAnswer<unknown>> {
  return runChange(addToPath, input);
}

type Missing = Parameters<typeof askForMissing>[0];

/** Has what some paths are missing written. */
export async function askForMissingAction(input: Unchecked<Missing>) {
  const sent = askForStops.input.safeParse(input);

  return sent.success
    ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The task's own `input` parsed it.
      askForMissing(sent.data as Missing)
    : { status: "notFound" as const };
}

/** What some students would do for another skill. Null when it didn't get through. */
export async function findPathsAction(asked: Unchecked<PathAsked>): Promise<PathRow[] | null> {
  const sent = pathAskedSchema.safeParse(asked);
  const answer = sent.success ? await findPathsNow(sent.data) : null;
  return answer?.status === "ready" ? (answer.data?.rows ?? []) : null;
}

export type StopQuestions = z.output<typeof seeStopQuestions.output>;

/** What a practice would ask. Null when it didn't get through. */
export async function readStopQuestionsAction(
  input: Unchecked<z.input<typeof seeStopQuestions.input>>,
): Promise<StopQuestions | null> {
  const sent = seeStopQuestions.input.safeParse(input);
  const answer = sent.success ? await askSchoolNow(seeStopQuestions, sent.data) : null;
  return answer?.status === "ready" ? answer.data : null;
}
