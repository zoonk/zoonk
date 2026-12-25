import { onTestFinished, vi } from "vitest";
import { type LessonPlayerAdapters } from "../lesson/lesson-player-types";

export const PICTURE_POLL_MS = 4000;

export function pollPictures() {
  vi.useFakeTimers({ shouldAdvanceTime: true });

  onTestFinished(() => {
    vi.useRealTimers();
  });

  return vi.fn<NonNullable<LessonPlayerAdapters["getLessonPictures"]>>().mockResolvedValue([]);
}
