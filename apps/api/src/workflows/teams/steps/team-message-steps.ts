import { sendTeamsEmail } from "@/lib/teams/message-email";
import { listCompaniesToOpen, oweFirstInvitations } from "@zoonk/core/teams/joining/let-in";
import {
  listDueMessages,
  returnMessage,
  takeMessage,
} from "@zoonk/core/teams/messages/send-messages";
import { letWaitingIn } from "@zoonk/core/teams/people/let-waiting-in";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";

async function sendOne(id: string): Promise<"refused" | "sent" | "waits"> {
  const message = await takeMessage({ id, now: new Date() });
  return message ? sendTeamsEmail(message) : "waits";
}

/** One that fails never keeps the others from leaving: it's tried again on a later run. */
async function sendOrReturn(id: string): Promise<number> {
  const { data: outcome, error } = await safeAsync(() => sendOne(id));

  if (error) {
    reportFailure("A company's message could not be written", { error, tags: { messageId: id } });
  }

  if (error || outcome === "refused") {
    await returnMessage({ id, now: new Date() });
  }

  return outcome === "sent" ? 1 : 0;
}

/** Answers only how many left: nobody's address or words stay in a run's record. */
export async function sendTeamMessagesStep(ids: string[]): Promise<number> {
  "use step";

  const sent = await Promise.all(ids.map((id) => sendOrReturn(id)));
  return sent.reduce((total, one) => total + one, 0);
}

/** Whoever's first day came gets in, and whoever still has no way in is owed one. */
export async function letPeopleInStep(): Promise<number> {
  "use step";

  const now = new Date();
  const companies = await listCompaniesToOpen(now);
  const opened = await Promise.all(companies.map((company) => letWaitingIn(company)));
  await oweFirstInvitations(now);
  return opened.reduce((total, one) => total + one, 0);
}

export async function listDueMessagesStep(): Promise<string[]> {
  "use step";
  return listDueMessages(new Date());
}
