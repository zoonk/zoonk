"use client";

import { mergeLessonPlaces } from "@zoonk/core/lesson-player/lesson-place";
import {
  type LessonPlace,
  type LessonPlaceInput,
  lessonPlaceInputSchema,
} from "@zoonk/core/lesson-player/lesson-place-contract";
import { deviceStorage } from "@zoonk/learn/_utils/device-storage";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { parseJsonOrNull } from "@zoonk/utils/json";
import { useCallback, useEffectEvent, useLayoutEffect, useRef } from "react";
import { z } from "zod";
import { getDeviceOwner, getDeviceOwners, isViewersRun } from "./_utils/device-owner";
import { type LessonPlayerAdapters, type LessonViewer } from "./lesson-player-types";
import { type HeldLesson, type StartedRun } from "./use-held-answers";
import { usePageLifecycle } from "./use-page-lifecycle";

/** How long a place that can wait stays only on this device. */
const WAIT_MS = 10_000;

const keptPlace = z.object({
  /** Without a run until the lesson's start gives one. */
  input: lessonPlaceInputSchema.partial({ runId: true }),
  keptAt: z.number(),
});

type Kept = { input: Partial<LessonPlaceInput> & Pick<LessonPlaceInput, "place">; key: string };
type KeptInRun = { input: LessonPlaceInput; key: string; value: string };

function keyPrefix(learnerId: string, lessonId: string) {
  return `lesson-place:${learnerId}:${lessonId}:`;
}

function readKept(key: string): (Kept & { value: string })[] {
  const value = deviceStorage.get(key);
  const parsed = keptPlace.safeParse(value && parseJsonOrNull(value));

  if (!value || !parsed.success || Date.now() - parsed.data.keptAt >= MS_PER_WEEK) {
    deviceStorage.remove(key);
    return [];
  }

  return [{ input: parsed.data.input, key, value }];
}

function isInRun(kept: Kept & { value: string }): kept is KeptInRun {
  return kept.input.runId !== undefined;
}

function keepOnDevice<T extends Kept>({ input, key }: T) {
  const value = JSON.stringify({ input, keptAt: Date.now() });
  deviceStorage.set(key, value);
  return value;
}

export function useLessonPlace({
  lesson,
  place,
  update,
  viewer,
  waits,
}: {
  lesson: HeldLesson;
  place?: LessonPlace;
  update: LessonPlayerAdapters["updateLessonPlace"];
  viewer: LessonViewer;
  /** The place is one of many in a row, so the server gets only the latest every few seconds. */
  waits?: boolean;
}) {
  const sending = useRef(new Map<string, Promise<LessonPlace | undefined>>());
  const last = useRef<LessonPlace | undefined>(undefined);
  const startedRun = useRef<StartedRun | null>(null);
  const visit = useRef<string | null>(null);
  const waiting = useRef<KeptInRun | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const sentAt = useRef(0);

  const send = useCallback(
    async ({ input, key, value }: KeptInRun) => {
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

  /** A place without a run on a screen the lesson no longer has would open its old version. */
  const isOnLesson = (kept: Kept & { value: string }) =>
    isInRun(kept) || lesson.steps.some((step) => step.id === kept.input.place.stepId);

  const readPlaces = () => {
    const run = startedRun.current;
    const owners = run ? [run.learnerId] : getDeviceOwners(viewer);

    return owners
      .flatMap((owner) => deviceStorage.keys(keyPrefix(owner, lesson.id)))
      .flatMap((key) => readKept(key))
      .filter((kept) => isOnLesson(kept));
  };

  const keepInRun = (kept: LessonPlace, run: StartedRun, from: string): KeptInRun => {
    const input = { place: kept, runId: run.runId };
    const key = `${keyPrefix(run.learnerId, lesson.id)}${run.runId}:${from}`;
    return { input, key, value: keepOnDevice({ input, key }) };
  };

  const keep = (next: LessonPlace) => {
    visit.current ??= crypto.randomUUID();
    const run = startedRun.current;

    if (!run) {
      const key = `${keyPrefix(getDeviceOwner(viewer), lesson.id)}${visit.current}`;
      keepOnDevice({ input: { place: next }, key });
      return;
    }

    clearTimeout(timer.current);
    waiting.current = keepInRun(next, run, visit.current);
    const due = waits ? sentAt.current + WAIT_MS - Date.now() : 0;

    if (due > 0) {
      timer.current = setTimeout(sendWaiting, due);
    } else {
      sendWaiting();
    }
  };

  /** Sends again the places a run is owed. Those kept without one come back as they are. */
  const replayPlaces = (): Promise<LessonPlace[]> | undefined => {
    const kept = update ? readPlaces() : [];

    if (kept.length === 0) {
      return;
    }

    takeWaiting();

    return Promise.all(
      kept.map(async (entry) => (isInRun(entry) ? send(entry) : entry.input.place)),
    ).then((places) => places.filter((item) => item !== undefined));
  };

  /** Gives the places kept without a run the one that just started, and says where it opens. */
  const startPlaces = (run: StartedRun & { place?: LessonPlace }): LessonPlace | undefined => {
    if (!update || !isViewersRun(viewer, run)) {
      return run.place;
    }

    const kept = readPlaces().filter((entry) => !isInRun(entry));
    startedRun.current = run;

    for (const { key } of kept) {
      deviceStorage.remove(key);
    }

    const earlier = kept.filter(({ key }) => !visit.current || !key.endsWith(visit.current));

    for (const { input } of earlier) {
      void send(keepInRun(input.place, run, crypto.randomUUID()));
    }

    if (last.current) {
      keep(last.current);
    }

    return earlier.length > 0
      ? mergeLessonPlaces({
          places: [...(run.place ? [run.place] : []), ...earlier.map(({ input }) => input.place)],
          stepIds: lesson.steps.map((step) => step.id),
        })
      : run.place;
  };

  const keepLatest = useEffectEvent(keep);

  useLayoutEffect(() => {
    if (place && update && last.current !== place) {
      last.current = place;
      keepLatest(place);
    }
  }, [place, update]);

  return { replayPlaces, startPlaces };
}
