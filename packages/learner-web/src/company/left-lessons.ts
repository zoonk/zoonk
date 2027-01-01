"use client";

import {
  type LessonPlace,
  lessonPlaceSchema,
} from "@zoonk/core/lesson-player/lesson-place-contract";
import { deviceStorage } from "@zoonk/learn/_utils/device-storage";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { z } from "zod";

/** Where someone left each lesson of a company's page. Only this device knows, account or not. */
const PREFIX = "zoonk-page-lesson-left:";
/** Long enough to come back to a course, and not to what someone forgot they started. */
const KEPT_DAYS = 30;

const leftSchema = z.object({ at: z.number(), place: lessonPlaceSchema });

const toKey = (lessonId: string) => `${PREFIX}${lessonId}`;

function readLeft(key: string): LessonPlace | null {
  const { data } = leftSchema.safeParse(deviceStorage.getJson(key));
  return data && Date.now() - data.at < KEPT_DAYS * MS_PER_DAY ? data.place : null;
}

export const readLeftLesson = (lessonId: string): LessonPlace | null => readLeft(toKey(lessonId));

export function keepLeftLesson(lessonId: string, place: LessonPlace): void {
  for (const key of deviceStorage.keys(PREFIX)) {
    if (!readLeft(key)) {
      deviceStorage.remove(key);
    }
  }

  deviceStorage.set(toKey(lessonId), JSON.stringify({ at: Date.now(), place }));
}

export function forgetLeftLesson(lessonId: string): void {
  deviceStorage.remove(toKey(lessonId));
}
