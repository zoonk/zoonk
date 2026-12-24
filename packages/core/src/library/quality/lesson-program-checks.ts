import "server-only";
import { activityContentSchema } from "../activities/activity-templates";
import { verifyActivityPrograms } from "../activities/programs/verify-activity-programs";
import { type ConvertedScreen } from "../steps/written-screens";
import { type LessonCheckProblem } from "./lesson-code-checks";

/** Runs every program in a lesson. The screens come back with what the programs showed. */
export async function checkLessonPrograms(
  screens: readonly ConvertedScreen[],
): Promise<{ problems: LessonCheckProblem[]; screens: ConvertedScreen[] }> {
  const activities = screens.flatMap((screen, index) => {
    const parsed =
      screen.ok && screen.kind === "activity"
        ? activityContentSchema.safeParse(screen.content)
        : null;

    return parsed?.success ? [{ content: parsed.data, index }] : [];
  });

  const verified = await verifyActivityPrograms(activities.map(({ content }) => content));
  const run = new Map(activities.map(({ index }, position) => [index, verified[position]]));

  return {
    problems: [...run].flatMap(([index, activity]) =>
      (activity?.issues ?? []).map((issue): LessonCheckProblem => ({
        code: "activityProgram",
        problem: `${issue.path}: ${issue.message}`,
        screen: index,
      })),
    ),
    screens: screens.map((screen, index) => {
      const content = run.get(index)?.content;
      return screen.ok && content ? { ...screen, content } : screen;
    }),
  };
}
