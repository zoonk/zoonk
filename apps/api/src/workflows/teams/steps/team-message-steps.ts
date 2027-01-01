import { sendTeamsEmail } from "@/lib/teams/message-email";
import { listCompaniesToOpen, oweFirstInvitations } from "@zoonk/core/teams/joining/let-in";
import { endMessage, returnMessage } from "@zoonk/core/teams/messages/end-message";
import { listDueMessages, takeMessage } from "@zoonk/core/teams/messages/send-messages";
import { letWaitingIn } from "@zoonk/core/teams/people/let-waiting-in";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";

/**
 * One that fails never keeps the others from leaving: it's tried again on a later run, soon when nobody got it and once
 * its claim is old when nobody knows.
 */
async function sendOne(id: string): Promise<number> {
  const now = new Date();
  const message = await takeMessage({ id, now });

  if (!message) {
    return 0;
  }

  const { data: outcome, error } = await safeAsync(() => sendTeamsEmail(message));

  if (error) {
    reportFailure("A company's message could not be written", { error, tags: { messageId: id } });
  }

  if (error || outcome === "refused") {
    await returnMessage({ id, now });
  }

  if (outcome !== "sent") {
    return 0;
  }

  await endMessage({ id, now, workIds: message.workIds });
  return 1;
}

async function trySending(id: string): Promise<number> {
  const { data: sent, error } = await safeAsync(() => sendOne(id));

  if (error) {
    reportFailure("A company's message could not be sent", { error, tags: { messageId: id } });
  }

  return sent ?? 0;
}

/** Answers only how many left: nobody's address or words stay in a run's record. */
export async function sendTeamMessagesStep(ids: string[]): Promise<number> {
  "use step";

  const sent = await Promise.all(ids.map((id) => trySending(id)));
  return sent.reduce((total, one) => total + one, 0);
}

/** One that can't open never keeps the others, or anybody's messages, waiting: a later run tries it again. */
async function openOne(organizationId: string): Promise<number> {
  const { data: opened, error } = await safeAsync(() => letWaitingIn(organizationId));

  if (error) {
    reportFailure("A company's new people could not be let in", {
      error,
      tags: { organizationId },
    });
  }

  return opened ?? 0;
}

export async function letPeopleInStep(): Promise<number> {
  "use step";

  const now = new Date();
  const companies = await listCompaniesToOpen(now);
  const opened = await Promise.all(companies.map((company) => openOne(company)));
  await oweFirstInvitations(now);
  return opened.reduce((total, one) => total + one, 0);
}

export async function listDueMessagesStep(organizationId?: string): Promise<string[]> {
  "use step";
  return listDueMessages(new Date(), organizationId);
}
