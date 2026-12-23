"use client";

import {
  type LessonPlace,
  type LessonPlaceInput,
  lessonPlaceInputSchema,
} from "@zoonk/core/lesson-player/lesson-place-contract";
import { deviceStorage } from "@zoonk/learn/_utils/device-storage";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { parseJsonOrNull } from "@zoonk/utils/json";
import { type RefObject, useCallback, useLayoutEffect, useRef } from "react";
import { z } from "zod";
import { type LessonPlayerState } from "./lesson-player-state";
import { type LessonPlayerAdapters } from "./lesson-player-types";
import { type StartedRun } from "./use-held-answers";
import { usePageLifecycle } from "./use-page-lifecycle";

/** How long a place that can wait stays only on this device. */
const WAIT_MS = 10_000;

const keptPlace = z.object({ input: lessonPlaceInputSchema, keptAt: z.number() });

type Kept = { input: LessonPlaceInput; key: string; value: string };

function keyPrefix(learnerId: string, lessonId: string) {
  return `lesson-place:${learnerId}:${lessonId}:`;
}

function readKept(key: string): Kept[] {
  const value = deviceStorage.get(key);
  const parsed = keptPlace.safeParse(value && parseJsonOrNull(value));

  if (!value || !parsed.success || Date.now() - parsed.data.keptAt >= MS_PER_WEEK) {
    deviceStorage.remove(key);
    return [];
  }

  return [{ input: parsed.data.input, key, value }];
}

export function useLessonPlace({
  learnerId,
  lessonId,
  place,
  runRef,
  status,
  update,
  waits,
}: {
  learnerId: string | null;
  lessonId: string;
  place?: LessonPlace;
  runRef: RefObject<Promise<StartedRun | null> | null>;
  status: LessonPlayerState["run"]["status"];
  update: LessonPlayerAdapters["updateLessonPlace"];
  /** The place is one of many in a row, so the server gets only the latest every few seconds. */
  waits?: boolean;
}) {
  const sending = useRef(new Map<string, Promise<LessonPlace | undefined>>());
  const last = useRef<LessonPlace | undefined>(undefined);
  const owner = useRef(learnerId);
  const visit = useRef<string | null>(null);
  const waiting = useRef<Kept | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const sentAt = useRef(0);

  const send = useCallback(
    async ({ input, key, value }: Kept) => {
      const pending = sending.current.get(value);

      if (pending || !update) {
        return pending;
      }

      const posted = update(input)
        .catch(() => null)
        .then((outcome) => {
          sending.current.delete(value);

          if (outcome && outcome.status !== "unauthorized" && deviceStorage.get(key) === value) {
            deviceStorage.remove(key);
          }

          return outcome?.status === "updated" ||
            (!outcome && (input.place.draft || input.place.retry))
            ? input.place
            : undefined;
        });

      sending.current.set(value, posted);
      return posted;
    },
    [update],
  );

  const takeWaiting = useCallback(() => {
    const kept = waiting.current;
    clearTimeout(timer.current);
    waiting.current = null;
    sentAt.current = Date.now();
    return kept;
  }, []);

  const sendWaiting = useCallback(() => {
    if (waiting.current) {
      const kept = takeWaiting();
      void (kept && send(kept));
    }
  }, [send, takeWaiting]);

  usePageLifecycle({ onAway: sendWaiting, onLeave: sendWaiting });

  const replayPlaces = useCallback(() => {
    const id = owner.current;

    if (!id || !update || (learnerId && learnerId !== id)) {
      return;
    }

    const kept = deviceStorage.keys(keyPrefix(id, lessonId)).flatMap((key) => readKept(key));

    if (kept.length > 0) {
      takeWaiting();

      return Promise.all(kept.map((entry) => send(entry))).then((places) =>
        places.filter((item) => item !== undefined),
      );
    }
  }, [learnerId, lessonId, send, takeWaiting, update]);

  useLayoutEffect(() => {
    const started = runRef.current;

    if (!place || !started || !update || status === "refused" || last.current === place) {
      return;
    }

    last.current = place;

    // The learner can leave while Start is in flight. Save against the run it gives this visit.
    void started.then((run) => {
      if ((place.draft || place.retry) && last.current !== place) {
        return;
      }

      if (!run || (learnerId && run.learnerId !== learnerId)) {
        last.current = undefined;
        return;
      }

      owner.current = run.learnerId;
      visit.current ??= crypto.randomUUID();
      const key = `${keyPrefix(run.learnerId, lessonId)}${run.runId}:${visit.current}`;
      const input = { place, runId: run.runId };
      const value = JSON.stringify({ input, keptAt: Date.now() });
      deviceStorage.set(key, value);
      clearTimeout(timer.current);
      waiting.current = { input, key, value };
      const due = waits ? sentAt.current + WAIT_MS - Date.now() : 0;

      if (due > 0) {
        timer.current = setTimeout(sendWaiting, due);
      } else {
        sendWaiting();
      }
    });
  }, [learnerId, lessonId, place, runRef, sendWaiting, status, update, waits]);

  return replayPlaces;
}
