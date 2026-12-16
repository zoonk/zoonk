import { type StudySessionBlock } from "@zoonk/db";
import { startStudyBlock } from "../../../sessions/start-study-block";
import { type WritingNeedsChoice } from "../../essays/writing-contract";
import { findOwnedMock } from "../_utils/owned-mock";
import { type MockTimeZoneInput } from "../mock-contract";

type StartMockResult =
  | WritingNeedsChoice
  | {
      status:
        | "blockFinished"
        | "expired"
        | "finished"
        | "notFound"
        | "plusRequired"
        | "preparing"
        | "ready"
        | "signUpRequired"
        | "unauthorized";
    };

async function startMockBlock({
  block,
  input,
}: {
  block: Pick<StudySessionBlock, "id" | "sessionId">;
  input: MockTimeZoneInput;
}): Promise<StartMockResult> {
  const started = await startStudyBlock({ blockId: block.id, input, sessionId: block.sessionId });

  if (started.status === "lessonRefused") {
    return { status: "notFound" };
  }

  if (started.status === "questionsNeeded") {
    throw new Error(`Mock block ${block.id} was refused by the session start: ${started.status}.`);
  }

  return started.status === "needsChoice" ? started : { status: started.status };
}

/** Starts a mock's study block the way the app's block start does. */
export async function startMock({
  blockId,
  input,
}: {
  blockId: string;
  input: MockTimeZoneInput;
}): Promise<StartMockResult> {
  const found = await findOwnedMock(blockId);

  if (found.status !== "ready") {
    return found;
  }

  const { owned } = found;

  const closed = owned.mock?.status === "finished" || owned.mock?.status === "handedIn";

  if (owned.mock && closed) {
    return { status: "finished" };
  }

  if (owned.mock && !owned.block) {
    return { status: owned.mock.status === "expired" ? "expired" : "ready" };
  }

  if (!owned.block) {
    return { status: "notFound" };
  }

  return startMockBlock({ block: owned.block, input });
}
