import { chunk } from "@zoonk/utils/chunk";
import {
  letPeopleInStep,
  listDueMessagesStep,
  sendTeamMessagesStep,
} from "./steps/team-message-steps";

const AT_ONCE = 10;
const LINES = 5;

async function sendLine(batches: readonly string[][]): Promise<number> {
  return batches.reduce<Promise<number>>(
    async (earlier, batch) => (await earlier) + (await sendTeamMessagesStep(batch)),
    Promise.resolve(0),
  );
}

/** What a company's people are owed every quarter of an hour: a way in, then their messages. */
export async function teamMessagesWorkflow(): Promise<{ opened: number; sent: number }> {
  "use workflow";

  const opened = await letPeopleInStep();
  const batches = chunk(await listDueMessagesStep(), AT_ONCE);

  const lines = Array.from({ length: LINES }, (_, line) =>
    batches.filter((_batch, index) => index % LINES === line),
  );

  const sent = await Promise.all(lines.map((line) => sendLine(line)));
  return { opened, sent: sent.reduce((total, one) => total + one, 0) };
}
