import { libraryLessonRunSchema } from "@zoonk/core/lesson-player/contract";
import { type LessonStartOutcome } from "@zoonk/player/lesson/lesson-player-types";
import { safeAsync } from "@zoonk/utils/error";
import { getNumber, getString, isJsonObject } from "@zoonk/utils/json";
import { logWarning } from "@zoonk/utils/logger";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { ensureGuestSession } from "../lib/guest/ensure-guest-session";
import { waitForUserActivation } from "../lib/lessons/wait-for-user-activation";
import { type LessonOpening } from "../lib/session/lesson-opening";
import { stayingHere } from "../lib/session/tap-answer";

type LimitRefusal = Extract<LessonStartOutcome, { reason: "limitReached" }>;

export type LessonStartDestination = "setup" | "today";

function readDestination(body: unknown): LessonStartDestination | null {
  const status = getString(body, "status");

  if (status === "setupRequired") {
    return "setup";
  }

  return status === "opened" && isJsonObject(body) && getString(body.opening, "kind") === "today"
    ? "today"
    : null;
}

function readLimit(body: unknown): LimitRefusal {
  const limit = isJsonObject(body) ? body.limit : null;
  const period = getString(limit, "period");
  const tier = getString(limit, "tier");

  if (period === "rolling30Days") {
    return {
      availableAt: getString(limit, "availableAt") ?? "",
      period,
      reason: "limitReached",
      tier: tier === "plus" ? tier : "free",
      total: getNumber(limit, "limit") ?? null,
    };
  }

  return { reason: "limitReached", tier: tier === "free" || tier === "plus" ? tier : "guest" };
}

function toStartOutcome({
  body,
  isGuest,
  learnerId,
}: {
  body: unknown;
  isGuest: boolean;
  learnerId: string;
}): LessonStartOutcome {
  const status = getString(body, "status");

  if (status === "started" && isJsonObject(body)) {
    const run = libraryLessonRunSchema.safeParse(body.run);

    return run.success
      ? {
          answers: run.data.answers,
          clockId: run.data.clockId ?? null,
          hyperdrive: run.data.hyperdrive,
          isGuest,
          learnerId,
          optionalStepIds: run.data.optionalStepIds,
          place: run.data.place,
          reason: "started",
          replay: run.data.replay,
          runId: run.data.runId,
          saved: run.data.saved,
          startedAt: run.data.startedAt,
        }
      : { reason: "failed" };
  }

  if (status === "slowDown" && isJsonObject(body)) {
    const seconds = body.retryAfterSeconds;
    return { reason: "slowDown", retryAfterSeconds: typeof seconds === "number" ? seconds : 0 };
  }

  if (status === "limitReached") {
    return readLimit(body);
  }

  return status === "unauthorized" || status === "notFound"
    ? { reason: status }
    : { reason: "failed" };
}

async function waitForStudyStart() {
  await waitForUserActivation();

  if (!navigator.onLine) {
    await new Promise<void>((resolve) => {
      globalThis.addEventListener("online", () => resolve(), { once: true });
    });
  }
}

export async function startLibraryLesson({
  goalId,
  lessonId,
  runId,
  studySessionId,
  opening = null,
  onGuest,
  onOpened,
  onSession,
  renderedLearnerId,
}: {
  /** The goal whose wait the lesson was opened from, which the run counts for. */
  goalId?: string | null;
  lessonId: string;
  opening?: LessonOpening;
  onGuest?: (guestId: string) => void;
  onOpened?: (destination: LessonStartDestination) => void;
  onSession?: (sessionId: string | null) => void;
  renderedLearnerId?: string;
  runId?: string;
  studySessionId: string | null;
}): Promise<LessonStartOutcome> {
  if (opening === "invalid" && !runId) {
    return { reason: "notFound" };
  }

  if (opening && !runId) {
    const stillInVisit = stayingHere(renderedLearnerId);
    await waitForStudyStart();

    if (!(await stillInVisit())) {
      return { reason: "failed" };
    }
  }

  const guest = await ensureGuestSession();

  // A session check or guest sign-in that failed is worth retrying; it never means "signed out".
  if (guest.status !== "ready") {
    return { reason: "failed" };
  }

  if (guest.isGuest) {
    onGuest?.(guest.learnerId);
  }

  const here = stayingHere(guest.learnerId);

  const { data: response, error } = await safeAsync(() =>
    fetch(`/api/library/lessons/${encodeURIComponent(lessonId)}/starts`, {
      body: JSON.stringify({
        ...(goalId && { goalId }),
        ...(runId && { runId }),
        ...(!runId && opening && { stop: opening }),
        timeZone: getLocalTimeZone(),
        ...(studySessionId && { studySessionId }),
      }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    }),
  );

  if (error || !response.ok) {
    logWarning("[startLibraryLesson] Failed to start a lesson:", error ?? response.status);
    return { reason: "failed" };
  }

  // oxlint-disable-next-line zoonk/no-silent-catch -- The route always answers JSON, so only a connection cut mid-body lands here: a failed start the learner retries.
  const body: unknown = await response.json().catch(() => null);

  const destination = readDestination(body);

  if (destination && (await here())) {
    onOpened?.(destination);
    return { reason: "opened" };
  }

  if (getString(body, "status") === "started" && isJsonObject(body)) {
    const run = libraryLessonRunSchema.safeParse(body.run);

    if (run.success) {
      onSession?.(run.data.sessionId);
    }
  }

  return toStartOutcome({ body, isGuest: guest.isGuest, learnerId: guest.learnerId });
}
