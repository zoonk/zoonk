import "server-only";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { saveFeedbackMessage } from "../../feedback/_utils/save-feedback-message";
import { type FeedbackPlatform, feedbackTopicSchema } from "../../feedback/contract";
import { MAX_FEEDBACK_MESSAGE_LENGTH } from "../../feedback/feedback-fields";
import { getSession } from "../../users/get-session";
import { takeTry } from "../access/daily-tries";
import { readSchoolReader } from "../access/reader";
import { workInSchool } from "../access/work-in-school";
import { hideNames } from "../messages/hide-names";
import { listNameWords } from "../messages/names-of-school";
import { appPlatformSchema } from "../phone/app-platform";
import { defineSchoolTask } from "../phone/define-school-task";

const MOST_A_DAY = 30;

const askSchema = z.strictObject({
  message: z.string().trim().min(1).max(MAX_FEEDBACK_MESSAGE_LENGTH),
  /** The school on the screen. Null for somebody who has none yet. */
  schoolId: uuidSchema().nullable(),
  topic: feedbackTopicSchema.optional(),
});

export type AskedZoonk = z.input<typeof askSchema>;

/** Null when it isn't a school of theirs, so nothing is sent with names nobody hid. */
async function findNamesToHide(schoolId: string): Promise<string[] | null> {
  const reader = await readSchoolReader();

  const isTheirs =
    reader?.caller.kind === "adult" && reader.schools.some(({ id }) => id === schoolId);

  return isTheirs ? workInSchool(schoolId, ({ db }) => listNameWords(db)) : null;
}

/** What whoever works at a school writes to our team. The names of its people stay at the school. */
export async function askZoonk(
  sent: Unchecked<AskedZoonk>,
  platform: FeedbackPlatform,
): Promise<boolean> {
  const { data } = askSchema.safeParse(sent);
  const session = await getSession();

  if (!data || !session || session.user.isAnonymous) {
    return false;
  }

  if (!(await takeTry({ key: `school-help:${session.user.id}`, limit: MOST_A_DAY }))) {
    return false;
  }

  const { message, schoolId, topic } = data;
  const names = schoolId ? await findNamesToHide(schoolId) : [];

  if (!names) {
    return false;
  }

  await saveFeedbackMessage({
    context: { platform, schoolId: schoolId ?? undefined, screen: "schoolHelp", topic },
    email: session.user.email,
    message: hideNames(message, names).text.replaceAll(/⟦\d+⟧/gu, "…"),
    userId: null,
  });

  return true;
}

export const writeToZoonk = defineSchoolTask({
  input: askSchema.extend({ platform: appPlatformSchema }),
  name: "writeToZoonk",
  output: z.object({}),
  run: async ({ platform, ...asked }) =>
    (await askZoonk(asked, platform)) ? { data: {}, status: "ready" } : { status: "notFound" },
});
