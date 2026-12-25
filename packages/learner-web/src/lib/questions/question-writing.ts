import { LESSON_PLAYER_ERROR_CODES } from "@zoonk/core/lesson-player/error-codes";
import { type HelpLimit } from "@zoonk/learn/_components/help-limit-notice";
import { timedSlowDown } from "@zoonk/learn/_components/slow-down-end";
import { httpStatus } from "@zoonk/utils/http-status";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { postFromBrowser } from "../api/browser-api";
import { readRefusedLimit } from "../api/refused-limit";

export type QuestionWriting =
  | { generationId: string; status: "writing" }
  | { limit: HelpLimit; status: "refused" }
  /** Today's extra writing is used: a written test's questions return on that day. */
  | { returnsOn: string; status: "writingUsedUp" }
  /** The written test's questions depend on an exam choice the learner hasn't made. */
  | { choiceGroups: string[]; status: "needsChoice" }
  | { status: "failed" | "plusRequired" | "preparing" | "ready" };

const EXAM_CHOICE_REQUIRED = "EXAM_CHOICE_REQUIRED";

function readChoiceGroups(body: unknown): string[] | null {
  const error = isJsonObject(body) ? body.error : null;

  if (getString(error, "code") !== EXAM_CHOICE_REQUIRED) {
    return null;
  }

  const details = isJsonObject(error) ? error.details : null;
  const groups = isJsonObject(details) ? details.choiceGroups : null;

  return Array.isArray(groups) ? groups.filter((group) => typeof group === "string") : [];
}

function readReturnsOn({ body, status }: { body: unknown; status: number }): string | null {
  const error = isJsonObject(body) ? body.error : null;

  if (
    status !== httpStatus.tooManyRequests ||
    getString(error, "code") !== LESSON_PLAYER_ERROR_CODES.usageLimitReached
  ) {
    return null;
  }

  return getString(isJsonObject(error) ? error.details : null, "returnsOn");
}

export async function requestQuestionWriting(
  path: `/${string}`,
  body?: Record<string, unknown>,
): Promise<QuestionWriting> {
  const response = await postFromBrowser({ body, path: `/v1${path}` });

  if (!response) {
    return { status: "failed" };
  }

  // oxlint-disable-next-line zoonk/no-silent-catch -- The API always answers JSON, so only a connection cut mid-body lands here: a failed request the screen offers to retry.
  const answer: unknown = await response.json().catch(() => null);

  if (answer === null) {
    return { status: "failed" };
  }

  if (
    getString(isJsonObject(answer) ? answer.error : null, "code") ===
    LESSON_PLAYER_ERROR_CODES.plusRequired
  ) {
    return { status: "plusRequired" };
  }

  const choiceGroups = readChoiceGroups(answer);

  if (choiceGroups) {
    return { choiceGroups, status: "needsChoice" };
  }

  const returnsOn = readReturnsOn({ body: answer, status: response.status });

  if (returnsOn) {
    return { returnsOn, status: "writingUsedUp" };
  }

  const limit = readRefusedLimit({ body: answer, status: response.status });

  if (limit) {
    return { limit: timedSlowDown(limit), status: "refused" };
  }

  if (!response.ok) {
    return { status: "failed" };
  }

  const generationId = getString(answer, "generationId");

  if (generationId) {
    return { generationId, status: "writing" };
  }

  return getString(answer, "status") === "preparing"
    ? { status: "preparing" }
    : { status: "ready" };
}
