import { matching, tables } from "@zoonk/db";
import { endMessage } from "../messages/end-message";
import { type TeamsEmail, takeMessage } from "../messages/send-messages";
import { type TeamsWorld } from "./teams-world";

/** As the API's run does, with a mail service that takes everything. */
export async function sendMessage(asked: { id: string; now: Date }): Promise<TeamsEmail | null> {
  const message = await takeMessage(asked);
  await (message && endMessage({ ...asked, workIds: message.workIds }));
  return message;
}

/** As if each thing anybody has there had been told to them by now. */
export async function letThemKnow({ db }: Pick<TeamsWorld, "db">): Promise<void> {
  await db
    .update(tables.teamsWorks)
    .set({ toldAt: new Date() })
    .where(matching.teamsWorks({ toldAt: { isNull: true } }));
}
