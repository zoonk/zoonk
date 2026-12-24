"use server";

import { runTeamsCapability } from "@zoonk/core/teams/access/run-teams-capability";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { changeWhoLearnsAlone } from "@zoonk/core/teams/cover/who-learns-alone";
import { searchLibrary } from "@zoonk/core/teams/library/search-library";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type z } from "zod";
import { type Input, NOT_FOUND, changeFor } from "./change-for";

export type FoundChapter = z.output<typeof searchLibrary.output>[number];

/** Asked by a press or a pause in typing, never through the address: what somebody types stays out of it. */
export async function searchLibraryAction(
  company: Unchecked<string>,
  words: Unchecked<string>,
): Promise<TeamsAnswer<FoundChapter[]>> {
  if (typeof company !== "string") {
    return NOT_FOUND;
  }

  const found = await runTeamsCapability({ capability: searchLibrary, company, sent: { words } });

  return found.status === "ready"
    ? { data: searchLibrary.output.parse(found.data), status: "ready" }
    : found;
}

export async function changeWhoLearnsAloneAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof changeWhoLearnsAlone>>,
) {
  return changeFor(changeWhoLearnsAlone, company, input);
}
