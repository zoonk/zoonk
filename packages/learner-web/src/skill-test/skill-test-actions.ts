"use server";

import { setPageVisibility } from "@zoonk/core/people/profile/visibility";
import { answerSkillTest, getSkillTest, resumeSkillTest } from "@zoonk/core/skill-tests/sitting";
import {
  skillTestAnswerSchema,
  skillTestTextSchema,
} from "@zoonk/core/skill-tests/skill-test-contract";
import { submitSkillTestTalk, submitSkillTestText } from "@zoonk/core/skill-tests/submissions";
import { type SkillTestSaved, type SkillTestView } from "@zoonk/learn/skill-test/skill-test-types";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidatePath } from "next/cache";
import { type z } from "zod";
import { postAsLearner } from "../lib/api/learner-api";
import { logRefusedInput } from "../lib/refused-input";

async function readSitting(id: string): Promise<SkillTestView | null> {
  const read = await getSkillTest(id);
  return read.status === "ready" ? read.sitting : null;
}

/** What it wouldn't take is out of step with the sitting: reading it again shows where it stands. */
function readSaved(id: string, { status }: { status: string }): Promise<SkillTestView | null> {
  return status === "ready" || status === "invalidItem" ? readSitting(id) : Promise.resolve(null);
}

/** Saves one part of a sitting and answers with what's next, or null when it didn't go through. */
async function save<Input>({
  action,
  id,
  input,
  schema,
  write,
}: {
  action: string;
  id: Unchecked<string>;
  input: unknown;
  schema: z.ZodType<Input>;
  write: (id: string, input: Input) => Promise<{ status: string }>;
}): Promise<SkillTestSaved | null> {
  const parsed = schema.safeParse(input);

  if (!isUuid(id) || !parsed.success) {
    await logRefusedInput(action, parsed.error);
    return null;
  }

  const saved = await write(id, parsed.data);
  const view = await readSaved(id, saved);
  return view && { isSaved: saved.status === "ready", view };
}

export async function readSkillTestAction(id: Unchecked<string>): Promise<SkillTestView | null> {
  return isUuid(id) ? readSitting(id) : null;
}

export async function answerSkillTestAction(
  id: Unchecked<string>,
  input: unknown,
): Promise<SkillTestSaved | null> {
  return save({
    action: "answerSkillTestAction",
    id,
    input,
    schema: skillTestAnswerSchema,
    write: answerSkillTest,
  });
}

export async function saveSkillTestTextAction(
  id: Unchecked<string>,
  input: unknown,
): Promise<SkillTestSaved | null> {
  return save({
    action: "saveSkillTestTextAction",
    id,
    input,
    schema: skillTestTextSchema,
    write: submitSkillTestText,
  });
}

export async function sendSkillTestTalkAction(
  id: Unchecked<string>,
): Promise<SkillTestView | null> {
  return isUuid(id) ? readSaved(id, await submitSkillTestTalk(id)) : null;
}

export async function resumeSkillTestAction(id: Unchecked<string>): Promise<SkillTestView | null> {
  return isUuid(id) ? readSaved(id, await resumeSkillTest(id)) : null;
}

/** Through the API, which grades the text and the talk. */
export async function finishSkillTestAction(id: Unchecked<string>): Promise<SkillTestView | null> {
  if (!isUuid(id)) {
    return null;
  }

  const response = await postAsLearner({ path: `/v1/skill-tests/${id}/completions` });

  if (!response.ok) {
    return null;
  }

  // The API's write can't reach the pages the browser keeps, which show the skill's new check.
  revalidatePath("/[lang]/(player)/skill-test/[skillTestId]", "page");
  return readSitting(id);
}

/**
 * Puts a passed test on the learner's own page, in place of the words they had typed for it. Null
 * when the page didn't take it, else the page's username, null before they have one.
 */
export async function showPassedSkillAction(
  id: Unchecked<string>,
): Promise<{ username: string | null } | null> {
  const sitting = isUuid(id) ? await readSitting(id) : null;
  const skillId = sitting?.result?.skillId;

  if (!skillId) {
    return null;
  }

  const shown = await setPageVisibility({
    id: skillId,
    isShown: true,
    replacesId: sitting.profileSkillId ?? undefined,
    section: "skills",
  });

  return shown.status === "saved" ? { username: shown.change.page.username } : null;
}
