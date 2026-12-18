import "server-only";
import { exploreAsActivity } from "../activities/activity-expected";
import { activityContentSchema, exploreActivitySchema } from "../activities/activity-templates";
import { verifyActivityPrograms } from "../activities/programs/verify-activity-programs";
import { type ConvertedScreen } from "../steps/written-screens";
import { type LessonCheckProblem } from "./lesson-code-checks";

function exploredProgram(content: object) {
  if (!("explore" in content)) {
    return null;
  }

  const parsed = exploreActivitySchema.safeParse(content.explore);
  return parsed.success ? exploreAsActivity(parsed.data) : null;
}

export async function checkLessonPrograms(
  screens: readonly ConvertedScreen[],
): Promise<LessonCheckProblem[]> {
  const activities = screens.flatMap((screen, index) => {
    if (!screen.ok) {
      return [];
    }

    const { content } = screen;

    const activity =
      screen.kind === "activity" ? activityContentSchema.parse(content) : exploredProgram(content);

    return activity ? [{ content: activity, index }] : [];
  });

  const issues = await verifyActivityPrograms(activities.map(({ content }) => content));

  return activities.flatMap(({ index }, position) =>
    (issues[position] ?? []).map((issue): LessonCheckProblem => ({
      code: "activityProgram",
      problem: `${issue.path}: ${issue.message}`,
      screen: index,
    })),
  );
}
