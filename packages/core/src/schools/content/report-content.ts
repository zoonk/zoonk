import "server-only";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { saveFeedbackMessage } from "../../feedback/_utils/save-feedback-message";
import { type FeedbackPlatform } from "../../feedback/contract";
import { MAX_FEEDBACK_MESSAGE_LENGTH } from "../../feedback/feedback-fields";
import { getSession } from "../../users/get-session";
import { takeTry } from "../access/daily-tries";
import { defineSchoolRead } from "../access/define-school-capability";
import { askSchoolNow } from "../access/run-school-capability";
import { getSharedItem } from "../library/shared-items";
import { hideNames } from "../messages/hide-names";
import { listNameWords } from "../messages/names-of-school";
import { appPlatformSchema } from "../phone/app-platform";
import { defineSchoolTask } from "../phone/define-school-task";

const MOST_A_DAY = 30;

const reportSchema = z.strictObject({
  /** The class it was read for, which says that whoever writes teaches here. */
  classSubjectId: uuidSchema(),
  itemId: uuidSchema(),
  message: z.string().trim().min(1).max(MAX_FEEDBACK_MESSAGE_LENGTH),
});

export type ContentReport = z.input<typeof reportSchema>;

/** A teacher's words without anybody's name, since they leave the school for our team to read. */
export const seeWithoutNames = defineSchoolRead({
  area: "teaching",
  input: reportSchema.pick({ classSubjectId: true, message: true }),
  name: "seeWithoutNames",
  notOnPhone: "step",
  output: z.object({ message: z.string() }),
  run: async ({ db }, { message }) => ({
    message: hideNames(message, await listNameWords(db)).text.replaceAll(/⟦\d+⟧/gu, "…"),
  }),
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

/**
 * Something's wrong with a class, a lesson's place or a short title we wrote. It joins what learners report,
 * where a fix is proposed, approved, and reaches every school that has it.
 */
export async function reportContent(
  sent: Unchecked<ContentReport>,
  platform: FeedbackPlatform,
): Promise<boolean> {
  const { data } = reportSchema.safeParse(sent);

  if (!data) {
    return false;
  }

  const { classSubjectId, itemId, message } = data;

  const [answer, item, session] = await Promise.all([
    askSchoolNow(seeWithoutNames, { classSubjectId, message }),
    getSharedItem(itemId),
    getSession(),
  ]);

  // A school's own curriculum is its own to put right.
  if (answer.status !== "ready" || !item || !session) {
    return false;
  }

  if (!(await takeTry({ key: `school-content-report:${session.user.id}`, limit: MOST_A_DAY }))) {
    return false;
  }

  await saveFeedbackMessage({
    context: { platform, screen: "schoolLibrary", url: `/library/${itemId}` },
    email: session.user.email,
    message: `${item.code ?? item.title}: ${answer.data.message}`,
    userId: null,
  });

  return true;
}

export const sayContentIsWrong = defineSchoolTask({
  input: reportSchema.extend({ platform: appPlatformSchema }),
  name: "sayContentIsWrong",
  output: z.object({}),
  run: async ({ platform, ...said }) =>
    (await reportContent(said, platform)) ? { data: {}, status: "ready" } : { status: "notFound" },
});
