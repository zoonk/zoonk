import { type Goal, type TestOut } from "@zoonk/db";
import { type AnalyticsEvent } from "../../../analytics/events";
import { testEventContext } from "../../../analytics/test-events";
import { testOutEventName } from "../test-out-rules";

export function testOutStartedEvent(
  goal: Goal,
  sitting: Pick<TestOut, "chapterId" | "id" | "level">,
  questions: number,
): AnalyticsEvent {
  return {
    name: "Test Started",
    properties: {
      ...testEventContext(goal, {
        attemptId: sitting.id,
        questions,
        test: testOutEventName(sitting.chapterId),
      }),
      ...(sitting.level && { level: sitting.level }),
      resumed: false,
      row: "test_out",
    },
  };
}
