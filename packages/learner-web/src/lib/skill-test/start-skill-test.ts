import { LESSON_PLAYER_ERROR_CODES } from "@zoonk/core/lesson-player/error-codes";
import { type SkillTestStart } from "@zoonk/core/skill-tests/skill-test-contract";
import { type SkillTestRefusal } from "@zoonk/learn/skill-test/skill-test-start-actions";
import { httpStatus } from "@zoonk/utils/http-status";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { postFromBrowser } from "../api/browser-api";
import { readRefusedLimit } from "../api/refused-limit";

type SkillTestOpening =
  | { id: string; status: "started" }
  | { generationId: string; status: "writing" }
  /** The next try's day hasn't come, which another device's try can have set. */
  | { status: "later" }
  | SkillTestRefusal;

function errorOf(body: unknown) {
  return isJsonObject(body) ? body.error : null;
}

function isAboutCalls(body: unknown) {
  const error = errorOf(body);
  const details = isJsonObject(error) ? error.details : null;
  const limit = isJsonObject(details) ? details.limit : null;
  return getString(limit, "resource") === "callSeconds";
}

function readRefusal(body: unknown, status: number): SkillTestRefusal {
  if (getString(errorOf(body), "code") === LESSON_PLAYER_ERROR_CODES.plusRequired) {
    return { status: "plusRequired" };
  }

  const limit = readRefusedLimit({ body, status });

  if (limit?.status === "limitReached" && isAboutCalls(body)) {
    return { limit: { period: "day", ...limit }, status: "callLimit" };
  }

  if (limit) {
    return { limit, status: "limit" };
  }

  return { status: status === httpStatus.serviceUnavailable ? "paused" : "failed" };
}

/** The learner's press: opens the sitting, or starts writing its questions when nobody has. */
export async function startSkillTestFromBrowser(input: SkillTestStart): Promise<SkillTestOpening> {
  const response = await postFromBrowser({ body: input, path: "/v1/skill-tests" });

  if (!response) {
    return { status: "failed" };
  }

  // oxlint-disable-next-line zoonk/no-silent-catch -- The API always answers JSON, so only a connection cut mid-body lands here: a failed request the screen offers to retry.
  const body: unknown = await response.json().catch(() => null);

  if (response.status === httpStatus.conflict) {
    return { status: "later" };
  }

  if (!response.ok) {
    return readRefusal(body, response.status);
  }

  const generationId = getString(body, "generationId");
  const id = getString(body, "id");

  if (generationId) {
    return { generationId, status: "writing" };
  }

  return id ? { id, status: "started" } : { status: "failed" };
}
