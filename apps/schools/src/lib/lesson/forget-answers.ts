import { deviceStorage } from "@zoonk/learn/_utils/device-storage";

/** What the lesson player keeps while a connection is down, whoever wrote it. */
const KEPT_ANSWERS = "lesson-unsent:";

/** Before the next child takes the tablet: nothing the last one wrote may stay in this browser. */
export function forgetAnswers(): void {
  deviceStorage.keys(KEPT_ANSWERS).forEach((key) => deviceStorage.remove(key));
}
