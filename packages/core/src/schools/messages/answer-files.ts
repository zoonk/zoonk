import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type OwnFile } from "../../files/read-own-file";
import { servePrivateFile } from "../../files/serve-private-file";
import { readStory } from "../absences/absence-story";
import { defineSchoolRead } from "../access/define-school-capability";
import { runSchoolCapability } from "../access/run-school-capability";
import { mayOpenSickNotes } from "./may-answer";
import { readAnswer } from "./message-asks";

const voicesSchema = z.record(z.string(), z.string());

/** Where a family's paper or recording is kept, for whoever their answer went to. Its address never leaves. */
export const seeAnswerFile = defineSchoolRead({
  area: "messages",
  input: z.strictObject({
    deliveryId: uuidSchema(),
    /** The place in the story of an absence of what they said then. Left out for the last answer. */
    step: z.int().min(0).nullable().default(null),
    which: z.enum(["file", "said", "voice"]),
  }),
  name: "seeAnswerFile",
  notOnPhone: "step",
  output: z.object({ pathname: z.string().nullable() }),
  run: async ({ db, may }, { deliveryId, step, which }) => {
    const { answer, message } = await db.messageDelivery.findUniqueOrThrow({
      include: { message: { include: { absence: true } } },
      where: { id: deliveryId },
    });

    if (which === "said") {
      const [said] = Object.values(voicesSchema.parse(message.voice));
      return { pathname: message.fromFamily ? (said ?? null) : null };
    }

    if (which === "file" && message.absenceId !== null && !mayOpenSickNotes(may)) {
      return { pathname: null };
    }

    if (step !== null) {
      const said = readStory(message.absence?.story ?? []).at(step);
      return { pathname: (said?.deliveryId === deliveryId && said[which]) || null };
    }

    return { pathname: readAnswer(answer)?.[which] ?? null };
  },
  target: ({ deliveryId }) => ({ delivery: deliveryId }),
});

/** The file itself, for whoever may read that answer now. */
export async function readAnswerFile({
  deliveryId,
  ifNoneMatch,
  which: asked,
}: {
  deliveryId: string;
  ifNoneMatch: string | null;
  /** `voice-3` is what they said at that place in the story of an absence. */
  which: string;
}): Promise<OwnFile> {
  const [which, step] = asked.split("-");

  const found = await runSchoolCapability({
    capability: seeAnswerFile,
    sent: { deliveryId, step: step ? Number(step) : null, which },
  });

  const pathname =
    found.status === "ready" ? seeAnswerFile.output.parse(found.data).pathname : null;

  return pathname ? servePrivateFile({ ifNoneMatch, pathname }) : { status: "notFound" };
}
