import { chunk } from "@zoonk/utils/chunk";
import { sendTeamMessagesStep } from "./steps/team-message-steps";

const AT_ONCE = 10;

export async function teamMessagesWorkflow({ ids }: { ids: string[] }): Promise<{ sent: number }> {
  "use workflow";

  const sent = await chunk(ids, AT_ONCE).reduce<Promise<number>>(
    async (earlier, batch) => (await earlier) + (await sendTeamMessagesStep(batch)),
    Promise.resolve(0),
  );

  return { sent };
}
