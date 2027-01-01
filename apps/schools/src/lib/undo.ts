import { createChangeSender } from "@/lib/send-change";
import { type takeBackMessage } from "@zoonk/core/schools/messages/send-message";
import { type savePlans } from "@zoonk/core/schools/teaching/save-plan";
import { type takeBackWork as takeBackGivenWork } from "@zoonk/core/schools/work/give-work";
import { noteAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";

type Changes = {
  savePlans: typeof savePlans;
  takeBackMessage: typeof takeBackMessage;
  takeBackWork: typeof takeBackGivenWork;
};

const send = createChangeSender<Changes>("/api/undo");

/**
 * Undoes a change from any page. A Server Action answers only on the pages that import it, and "Undo" outlives the one
 * that offered it.
 */
export const undo: typeof send = (...change) => noteAppWrite(send(...change));

/** Undoes giving work. False once someone opened it, and null when it didn't get through. */
export async function takeBackWork(assignmentId: string): Promise<boolean | null> {
  const answer = await undo("takeBackWork", { assignmentId });
  return answer && answer.status === "ready";
}
