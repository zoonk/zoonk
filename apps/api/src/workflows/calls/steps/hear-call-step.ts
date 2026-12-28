import { hearTestCall } from "@zoonk/core/skill-tests/heard-calls";

export async function hearCallStep(input: { connectionId: string }) {
  "use step";

  await hearTestCall(input);
}
