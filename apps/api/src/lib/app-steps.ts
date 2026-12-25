import { getScreenPicture } from "@zoonk/core/lesson-player/picture-policy";
import { type PlayableLibraryStep } from "@zoonk/core/lesson-player/playable-lesson";
import { getBaseMapView } from "@zoonk/core/library/activities/base-maps/base-map-view";
import { withCasesInWords } from "@zoonk/core/library/activities/guide/case-in-words";
import { describeCodeLanguage } from "@zoonk/core/library/activities/programs/program-languages";

function mapFields(step: PlayableLibraryStep) {
  if (step.kind === "activity" && step.content.template === "mapExplorer") {
    return step.content.fields;
  }

  if (step.kind === "explanation" && step.content.explore?.template === "mapExplorer") {
    return step.content.explore.fields;
  }

  return null;
}

function withCodeLanguage(
  step: Extract<PlayableLibraryStep, { kind: "activity" | "explanation" }>,
) {
  const activity = step.kind === "activity" ? step.content : step.content.explore;

  return activity?.template === "codeRunner" || activity?.template === "codeTracer"
    ? { codeLanguage: describeCodeLanguage(activity.fields.language) }
    : {};
}

async function withActivityDetails(step: PlayableLibraryStep) {
  if (step.kind !== "activity" && step.kind !== "explanation") {
    return step;
  }

  const fields = mapFields(step);

  return {
    ...step,
    baseMap: fields ? await getBaseMapView(fields) : null,
    ...withCodeLanguage(step),
  };
}

/**
 * Apps read from each step what the web player works out from core's rules and its own map
 * drawings, so they keep no copy of either.
 */
export async function toAppSteps({
  language,
  steps,
}: {
  language: string;
  steps: readonly PlayableLibraryStep[];
}) {
  return Promise.all(
    steps.map(async (step) => {
      const withMap = await withActivityDetails(
        step.kind === "activity" && step.content.template === "categorize"
          ? { ...step, content: withCasesInWords(step.content, language) }
          : step,
      );

      return "content" in withMap ? { ...withMap, picture: getScreenPicture(withMap) } : withMap;
    }),
  );
}
