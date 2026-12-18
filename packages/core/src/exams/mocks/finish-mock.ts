import "server-only";
import { getStudyTimeZone } from "../../learner/_utils/goal-time-zone";
import { withOnboardingMissions } from "../../onboarding-missions/with-onboarding-missions";
import { handInMock, wakeSettlement } from "./_utils/hand-in-mock";
import { readHandInView } from "./_utils/hand-in-view";
import { findOwnedMock } from "./_utils/owned-mock";
import { type MockTimeZoneInput, type MockView } from "./mock-contract";

/** `mock` is the sitting as the hand-in left it, ready to show; null when there's none to show. */
export type FinishMockResult =
  | { mock: MockView | null; status: "expired" | "finished" | "notRunning" }
  | { status: "notFound" | "unauthorized" };

function refuseFinish(status: string | undefined): "expired" | "finished" | "notRunning" | null {
  if (status === "expired") {
    return "expired";
  }

  if (status === "handedIn" || status === "finished") {
    return "finished";
  }

  return status === "active" ? null : "notRunning";
}

type MockFinish = { blockId: string; input: MockTimeZoneInput };

/** The hand-in can finish an onboarding mission (Exams' mock). */
export function finishMock(request: MockFinish) {
  return withOnboardingMissions({
    done: ["expired", "finished", "notRunning"],
    write: () => finishOwnMock(request),
  });
}

async function finishOwnMock({ blockId, input }: MockFinish): Promise<FinishMockResult> {
  const found = await findOwnedMock(blockId);

  if (found.status !== "ready") {
    return found;
  }

  const { owned } = found;
  const { mock } = owned;
  const refused = refuseFinish(mock?.status);

  if (refused || !mock) {
    wakeSettlement(mock);
    return { mock: await readHandInView({ blockId }), status: refused ?? "notRunning" };
  }

  const { closed, known, status } = await handInMock({
    mock,
    owned,
    timeZone: await getStudyTimeZone({ goal: owned.goal, timeZone: input.timeZone }),
  });

  return { mock: await readHandInView({ blockId, closed, known, owned }), status };
}
