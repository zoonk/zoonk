import "server-only";
import { foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type OwnFile } from "../../files/read-own-file";
import { readPrivateFile } from "../../files/read-private-file";
import { readStory } from "../absences/absence-story";
import { defineSchoolRead } from "../access/define-school-capability";
import { runSchoolCapability } from "../access/run-school-capability";
import { mayOpenSickNotes } from "./may-answer";
import { readAnswer } from "./message-asks";

const voicesSchema = z.record(z.string(), z.string());

/** `said`, the first paper of their answer as `paper-0.pdf`, or `voice-3` for that place in the story of an absence. */
const ASKED = /^(?<which>[a-z]+)(?:-(?<place>\d+))?(?:\.[a-z\d]+)?$/u;

/** Where a family's paper or recording is kept, for whoever their answer went to. Its address never leaves. */
export const seeAnswerFile = defineSchoolRead({
  area: "messages",
  input: z.strictObject({
    deliveryId: uuidSchema(),
    /** Which of the papers in their answer, or where in the story of an absence they sent it. */
    place: z.int().min(0),
    which: z.enum(["file", "paper", "said", "voice"]),
  }),
  name: "seeAnswerFile",
  output: z.object({ pathname: z.string().nullable() }),
  run: async ({ db, may }, { deliveryId, place, which }) => {
    const { answer, message } = foundRow(
      await db.query.messageDeliveries.findFirst({
        where: { id: deliveryId },
        with: { message: { with: { absence: true } } },
      }),
    );

    if (which === "said") {
      const [said] = Object.values(voicesSchema.parse(message.voice));
      return { pathname: message.fromFamily ? (said ?? null) : null };
    }

    if (which !== "voice" && message.absenceId !== null && !mayOpenSickNotes(may)) {
      return { pathname: null };
    }

    if (which === "paper") {
      return { pathname: readAnswer(answer)?.papers[place] ?? null };
    }

    const said = readStory(message.absence?.story ?? [])[place];
    return { pathname: (said?.deliveryId === deliveryId && said[which]) || null };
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
  which: string;
}): Promise<OwnFile> {
  const { place = "0", which } = ASKED.exec(asked)?.groups ?? {};

  const found = await runSchoolCapability({
    capability: seeAnswerFile,
    sent: { deliveryId, place: Number(place), which },
  });

  const pathname =
    found.status === "ready" ? seeAnswerFile.output.parse(found.data).pathname : null;

  return pathname ? readPrivateFile({ file: pathname, ifNoneMatch }) : { status: "notFound" };
}
