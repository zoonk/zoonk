import { activityContentSchema, exploreActivitySchema } from "../activities/activity-templates";
import { basisProblem } from "../activities/publication-proof";
import { getScreenReadingTexts } from "../steps/question-bases";
import { type ConvertedScreen } from "../steps/written-screens";
import { type LessonCheckProblem } from "./lesson-code-checks";

export function checkInstrumentBases(converted: readonly ConvertedScreen[]) {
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

      if (basisProblem(exploreActivitySchema.parse(explore), teaching)) {
        return { ...screen, content };
      }
    }

    return screen;
  });

  return { problems, screens };
}
