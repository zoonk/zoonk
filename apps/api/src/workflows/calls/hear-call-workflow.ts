import { hearCallStep } from "./steps/hear-call-step";

/** Our own line to a skill's test call, for as long as the call lasts: what it hears is graded. */
export async function hearCallWorkflow(input: { connectionId: string }) {
  "use workflow";

  await hearCallStep(input);
}
