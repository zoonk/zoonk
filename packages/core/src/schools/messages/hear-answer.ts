import "server-only";
import { STUDENT_TRANSCRIBER } from "@zoonk/ai/_utils/ai-exit";
import { transcribeSpeech } from "@zoonk/ai/tasks/language/transcribe-speech";
import { matchSpokenAnswer } from "@zoonk/ai/tasks/schools/match-spoken-answer";
import { foundRow } from "@zoonk/db";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { takeTry } from "../access/daily-tries";
import { workInSchool } from "../access/work-in-school";
import { askAboutMessage, mayAiReadMessage } from "../ai/ask-about-message";
import { hasLessons } from "../plans/school-plan";
import { hideNames } from "./hide-names";
import { listNameWords } from "./names-of-school";
import { type SeenMessage } from "./see-message";

/** More than anybody says about one message. */
const MOST_A_DAY = 10;

export type HeardAnswer = {
  /** The tap their words mean, for them to look at before it's sent. Null when it isn't clear. */
  choice: string | null;
  /** Null when nobody could write them down, so the school listens. */
  words: string | null;
};

const NOT_CLEAR: HeardAnswer = { choice: null, words: null };

/**
 * Writes down what someone said, in their own language, and looks for the answer in it. It never decides: they
 * see it before it goes, and what isn't clear is heard by a person. `message` is one the runner just gave them.
 */
export async function hearAnswer({
  audio,
  message: { choices, id: deliveryId, language, schoolId, title, words: question },
}: {
  audio: Uint8Array;
  message: SeenMessage;
}): Promise<HeardAnswer> {
  const known = await workInSchool(schoolId, async ({ db, school }) => {
    const { childIds, message } = foundRow(
      await db.query.messageDeliveries.findFirst({
        where: { id: deliveryId },
        with: { message: { columns: { aboutId: true } } },
      }),
    );

    const { aboutId } = message;

    const isAllowed =
      hasLessons(school.plan) && (await mayAiReadMessage({ aboutId, childIds, db, school }));

    return isAllowed ? { names: await listNameWords(db) } : null;
  });

  const isInTime =
    known && (await takeTry({ key: `school-spoken:${deliveryId}`, limit: MOST_A_DAY }));

  if (!known || !isInTime) {
    return NOT_CLEAR;
  }

  const analytics = { contentScope: "personal" as const, schoolId };

  const { data, error } = await safeAsync(() =>
    askAboutMessage({
      ask: async () => {
        const { data: heard } = await transcribeSpeech({
          analytics,
          audio,
          language,
          model: STUDENT_TRANSCRIBER,
        });

        if (!heard.text || choices.length === 0) {
          return { choice: null, words: heard.text || null };
        }

        const { data: matched } = await matchSpokenAnswer({
          analytics,
          choices,
          question: hideNames([title, question].join("\n"), known.names).text,
          words: hideNames(heard.text, known.names).text,
        });

        return { choice: matched.choice, words: heard.text };
      },
      schoolId,
    }),
  );

  if (error) {
    reportFailure("A family's spoken answer waits for somebody to hear it", {
      error: withoutPayload(error),
    });
  }

  return data ?? NOT_CLEAR;
}
