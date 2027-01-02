import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolTask, toTaskAnswer } from "../phone/define-school-task";
import { MAX_WORK_FILE_BYTES } from "../work/work-file-names";
import { hearAnswer } from "./hear-answer";
import { storedFileSchema } from "./message-files";
import { readTheirMessage } from "./read-their-message";
import { storeSentFile } from "./store-answer-file";

const toDelivery = z.strictObject({ deliveryId: uuidSchema() });

/** A paper, a photo or a voice for one answer. `answerMessage` takes what this gives. */
export const sendAnswerFile = defineSchoolTask({
  files: "one",
  input: toDelivery,
  name: "sendAnswerFile",
  output: storedFileSchema,
  run: async ({ deliveryId }, { files: [upload], link }) => {
    const message = await readTheirMessage({ deliveryId, link });

    if (!message?.mayAnswer || !upload) {
      return { status: "notFound" };
    }

    const stored = await storeSentFile({
      deliveryId: message.id,
      schoolId: message.schoolId,
      upload,
    });

    return stored.status === "ready"
      ? { data: stored.file, status: "ready" }
      : toTaskAnswer(stored);
  },
});

/** What somebody said, in writing and as one of the answers, to look at before it's sent. */
export const hearMyAnswer = defineSchoolTask({
  files: "one",
  input: toDelivery,
  name: "hearMyAnswer",
  output: z.object({
    /** Null when it isn't clear which answer they mean. */
    choice: z.string().nullable(),
    /** Null when nobody could write them down, so the school listens. */
    words: z.string().nullable(),
  }),
  run: async ({ deliveryId }, { files: [audio], link }) => {
    const message = await readTheirMessage({ deliveryId, link });

    if (!message?.mayAnswer || !audio) {
      return { status: "notFound" };
    }

    return audio.bytes.byteLength > MAX_WORK_FILE_BYTES
      ? { reason: "tooBig", status: "refused" }
      : { data: await hearAnswer({ audio: audio.bytes, message }), status: "ready" };
  },
});
