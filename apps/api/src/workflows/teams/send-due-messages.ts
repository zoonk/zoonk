import { chunk } from "@zoonk/utils/chunk";
import { listDueMessagesStep, sendTeamMessagesStep } from "./steps/team-message-steps";

const AT_ONCE = 10;
const LINES = 5;

async function sendLine(batches: readonly string[][]): Promise<number> {
  return batches.reduce<Promise<number>>(
    async (earlier, batch) => (await earlier) + (await sendTeamMessagesStep(batch)),
    Promise.resolve(0),
  );
}

/** Every company's, or one's. It answers how many left. */
export async function sendDueMessages(organizationId?: string): Promise<number> {
  const batches = chunk(await listDueMessagesStep(organizationId), AT_ONCE);

  const lines = Array.from({ length: LINES }, (_, line) =>
    batches.filter((_batch, index) => index % LINES === line),
  );

  const sent = await Promise.all(lines.map((line) => sendLine(line)));
  return sent.reduce((total, one) => total + one, 0);
}
