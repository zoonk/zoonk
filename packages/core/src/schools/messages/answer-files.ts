import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type OwnFile } from "../../files/read-own-file";
import { servePrivateFile } from "../../files/serve-private-file";
import { defineSchoolRead } from "../access/define-school-capability";
import { runSchoolCapability } from "../access/run-school-capability";
import { readAnswer } from "./message-asks";

const voicesSchema = z.record(z.string(), z.string());

/** Where a family's paper or recording is kept, for whoever their answer went to. Its address never leaves. */
export const seeAnswerFile = defineSchoolRead({
  area: "messages",
  input: z.strictObject({ deliveryId: uuidSchema(), which: z.enum(["file", "said", "voice"]) }),
  name: "seeAnswerFile",
  notOnPhone: "step",
  output: z.object({ pathname: z.string().nullable() }),
  run: async ({ db }, { deliveryId, which }) => {
    const { answer, message } = await db.messageDelivery.findUniqueOrThrow({
      include: { message: true },
      where: { id: deliveryId },
    });

    if (which === "said") {
      const [said] = Object.values(voicesSchema.parse(message.voice));
      return { pathname: message.fromFamily ? (said ?? null) : null };
    }

    return { pathname: readAnswer(answer)?.[which] ?? null };
  },
  target: ({ deliveryId }) => ({ delivery: deliveryId }),
});

/** The file itself, for whoever may read that answer now. */
export async function readAnswerFile({
  deliveryId,
  ifNoneMatch,
  which,
}: {
  deliveryId: string;
  ifNoneMatch: string | null;
  which: string;
}): Promise<OwnFile> {
  const found = await runSchoolCapability({
    capability: seeAnswerFile,
    sent: { deliveryId, which },
  });

  const pathname =
    found.status === "ready" ? seeAnswerFile.output.parse(found.data).pathname : null;

  return pathname ? servePrivateFile({ ifNoneMatch, pathname }) : { status: "notFound" };
}
