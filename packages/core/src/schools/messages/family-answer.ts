import { z } from "zod";
import { type MessageAnswer } from "./message-asks";
import { listPapers } from "./message-files";

/** What a family said to what the school asked. */
export const answerSchema = z
  .object({
    choice: z.string().nullable(),
    /** False for a paper about a child's health, which a teacher only hears of, and for the family that sent it. */
    mayOpenPapers: z.boolean(),
    /** The photos and papers they sent, in the order they came, each by the name that opens it. */
    papers: z.array(z.string()),
  })
  .meta({ id: "FamilyAnswer" });

export function toAnswer(
  answer: MessageAnswer | null,
  mayOpenPapers = true,
): z.output<typeof answerSchema> | null {
  return answer && { choice: answer.choice, mayOpenPapers, papers: listPapers(answer) };
}

export const deliveryStates = z
  .enum(["sending", "sent", "stopped", "unreached", "waiting"])
  .meta({ id: "DeliveryState" });
