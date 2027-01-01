import { type ContentAnalytics } from "../_shared/content-analytics";
import { holdNamedLessonsStep } from "./steps/writing-steps";
import { writeLessons } from "./write-lessons";

type Named = Omit<Parameters<typeof holdNamedLessonsStep>[0], "isFirst"> & {
  analytics?: ContentAnalytics;
  isResumed?: boolean;
};

/**
 * Writes what the company's bill has room for. `waiting`: the rest has none, and the hourly bills run goes on with it
 * once there is (`listLanguagesToWrite`), since a run that waits for a bill would outlive its release. `over`: nothing
 * was left when it went on, because somebody else wrote it or put the course away.
 */
export async function writeNamedLessons({
  analytics,
  isResumed = false,
  ...named
}: Named): Promise<"over" | "waiting" | "written"> {
  const { held, waiting } = await holdNamedLessonsStep({ ...named, isFirst: !isResumed });
  await writeLessons(held, { analytics });

  if (waiting.length > 0) {
    return "waiting";
  }

  return isResumed && held.length === 0 ? "over" : "written";
}
