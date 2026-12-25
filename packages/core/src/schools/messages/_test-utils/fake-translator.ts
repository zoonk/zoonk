import { type translateSchoolMessage as translate } from "@zoonk/ai/tasks/schools/translate-school-message";
import { vi } from "vitest";

type Translated = Pick<Awaited<ReturnType<typeof translate>>, "data">;

/** Stands in for the task that translates a message: `vi.mock(…, () => import("…/fake-translator"))`. */
export const translateSchoolMessage =
  vi.fn<(asked: Parameters<typeof translate>[0]) => Promise<Translated>>();
