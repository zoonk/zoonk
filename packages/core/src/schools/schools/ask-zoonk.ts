import "server-only";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { saveFeedbackMessage } from "../../feedback/_utils/save-feedback-message";
import { feedbackTopicSchema } from "../../feedback/contract";
import { MAX_FEEDBACK_MESSAGE_LENGTH } from "../../feedback/feedback-fields";
import { getSession } from "../../users/get-session";
import { takeTry } from "../access/daily-tries";
import { readSchoolReader } from "../access/reader";
import { workInSchool } from "../access/work-in-school";
import { hideNames } from "../messages/hide-names";
import { listNameWords } from "../messages/names-of-school";

const MOST_A_DAY = 30;

const askSchema = z.strictObject({
  message: z.string().trim().min(1).max(MAX_FEEDBACK_MESSAGE_LENGTH),
  /** The school on the screen. Null for somebody who has none yet. */
  schoolId: uuidSchema().nullable(),
  topic: feedbackTopicSchema.optional(),
});

export type AskedZoonk = z.input<typeof askSchema>;

/** What whoever works at a school writes to our team. The names of its people stay at the school. */
export async function askZoonk(sent: Unchecked<AskedZoonk>): Promise<boolean> {
  const { data } = askSchema.safeParse(sent);
  const [reader, session] = await Promise.all([readSchoolReader(), getSession()]);

  if (!data || !session || session.user.isAnonymous) {
    return false;
  }

  if (!(await takeTry({ key: `school-help:${session.user.id}`, limit: MOST_A_DAY }))) {
    return false;
  }

  const school = reader?.schools.find(({ id }) => id === data.schoolId);
  const names = school && (await workInSchool(school.id, ({ db }) => listNameWords(db)));

  await saveFeedbackMessage({
    context: {
      platform: "web",
      screen: "schoolHelp",
      topic: data.topic,
      url: school && `/schools/${school.id}`,
    },
    email: session.user.email,
    message: hideNames(data.message, names ?? []).text.replaceAll(/⟦\d+⟧/gu, "…"),
    userId: null,
  });

  return true;
}
