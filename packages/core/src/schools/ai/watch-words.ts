import "server-only";
import { checkStudentDanger } from "@zoonk/ai/tasks/schools/student-danger";
import { type WorkAnswer } from "@zoonk/db";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { workInSchool } from "../access/work-in-school";
import { reportWords } from "../safety/open-asks";
import { startTellingHelpers } from "../safety/tell-helpers";
import { openWords } from "../work/own-words";

/**
 * When a model already reads what a student wrote, another looks for someone who needs a person, and the
 * ones the school named are told. It's a second net: nothing waits for it and no screen promises it.
 * Called only from inside the gate, so with AI off nobody's words are read.
 */
export async function watchWords({
  answer: { id: answerId, personId, words },
  question,
  schoolId,
}: {
  answer: Pick<WorkAnswer, "id" | "personId" | "words">;
  question: string;
  schoolId: string;
}): Promise<void> {
  const text = words ? openWords(words).filter(Boolean).join("\n") : "";

  if (!text) {
    return;
  }

  const { error } = await safeAsync(async () => {
    const { data } = await checkStudentDanger({
      analytics: { contentScope: "personal" },
      question,
      words: text,
    });

    if (data.needsPerson) {
      const now = new Date();
      await workInSchool(schoolId, ({ db }) => reportWords({ answerId, db, now, personId }));
      startTellingHelpers();
    }
  });

  if (error) {
    reportFailure("A student's words weren't looked at for danger", {
      error: withoutPayload(error),
    });
  }
}
