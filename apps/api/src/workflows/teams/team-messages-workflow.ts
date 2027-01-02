import { sendDueMessages } from "./send-due-messages";
import { letPeopleInStep } from "./steps/team-message-steps";

export async function teamMessagesWorkflow(): Promise<{ opened: number; sent: number }> {
  "use workflow";

  const opened = await letPeopleInStep();
  return { opened, sent: await sendDueMessages() };
}
