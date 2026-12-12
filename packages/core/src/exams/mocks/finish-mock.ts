import "server-only";
import { getStudyTimeZone } from "../../learner/_utils/goal-time-zone";
import { endMock } from "./_utils/end-mock";
import { findOwnedMock } from "./_utils/owned-mock";
import { type MockTimeZoneInput } from "./mock-contract";

export type FinishMockResult = {
  status: "expired" | "finished" | "notFound" | "notRunning" | "unauthorized";
};

export async function finishMock({
  blockId,
  input,
}: {
  blockId: string;
  input: MockTimeZoneInput;
}): Promise<FinishMockResult> {
  const found = await findOwnedMock(blockId);

  if (found.status !== "ready") {
    return found;
  }

  const { owned } = found;
  const { mock } = owned;

  if (mock?.status === "expired") {
    return { status: "expired" };
  }

  if (mock?.status !== "active") {
    return { status: mock?.status === "finished" ? "finished" : "notRunning" };
  }

  const status = await endMock({
    mock,
    owned,
    timeZone: await getStudyTimeZone({ goal: owned.goal, timeZone: input.timeZone }),
  });

  return { status };
}
