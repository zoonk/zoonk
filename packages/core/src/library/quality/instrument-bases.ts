import { activityContentSchema, exploreActivitySchema } from "../activities/activity-templates";
import { basisProblem } from "../activities/publication-proof";
import { getScreenReadingTexts } from "../steps/question-bases";
import { type ConvertedScreen } from "../steps/written-screens";
import { type LessonCheckProblem } from "./lesson-code-checks";

/**
 * An instrument's `basis` must quote the lesson. A failed activity drops; a failed explore goes to
 * the fix round first, since its screen's text points at it, and drops only from a fixed draft.
 */
export function checkInstrumentBases({
  allowFallback,
  converted,
}: {
  allowFallback: boolean;
  converted: readonly ConvertedScreen[];
}) {
  const teaching = converted.flatMap((screen) =>
    screen.ok ? (getScreenReadingTexts(screen) ?? []) : [],
  );

  const problems: LessonCheckProblem[] = [];

  const screens = converted.map((screen, index): ConvertedScreen => {
    if (!screen.ok) {
      return screen;
    }

    if (screen.kind === "activity") {
      const content = activityContentSchema.parse(screen.content);
      const problem = basisProblem(content, teaching);

      if (problem) {
        problems.push({ code: "instrumentBasis", problem, screen: index });
        return { ok: false, problems: [problem] };
      }
    }

    if ("explore" in screen.content && screen.content.explore) {
      const { explore, ...content } = screen.content;
      const problem = basisProblem(exploreActivitySchema.parse(explore), teaching);

      if (problem && !allowFallback) {
        problems.push({ code: "instrumentBasis", problem, screen: index });
      }

      if (problem && allowFallback) {
        return { ...screen, content };
      }
    }

    return screen;
  });

  return { problems, screens };
}
