import "server-only";
import { generateText } from "ai";
import { z } from "zod";
import { schemaInPrompt } from "../../_utils/schema-in-prompt";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { getNoviceVariants } from "../_utils/novice-rules";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { fillCharacterTargets } from "../_utils/screen-length";
import { fillStageRules } from "../_utils/stage";
import { asRetrievalCheck, isPlannedActivity } from "../lesson-spec/lesson-spec-rules";
import { SHORT_WRITING_TEMPLATE } from "../lesson-spec/practice-gap";
import activityRules from "./activity.prompt.md";
import {
  type LessonProblem,
  type LessonWritingContext,
  formatLesson,
  formatLessonPlan,
  formatLessonProblems,
} from "./format-lesson-plan";
import fixPrompt from "./lesson-fix.prompt.md";
import { normalizeLessonMap } from "./lesson-map";
import { FIND_ERROR_TEMPLATE, WRITER_MODELS, getWrittenLessonScope } from "./lesson-writer";
import { fitWrittenBounds } from "./written-lesson-bounds";
import {
  type WrittenLesson,
  type WrittenLessonScope,
  type WrittenScreen,
  lessonMapSchema,
  numberedScreenSchemaOf,
} from "./written-lesson-schema";

/**
 * Each fixed screen comes back as `LESSON` shows it, its number among its fields: with the screen
 * nested under `content` instead, Sonnet 5.5 answered flat in 3 of 7 tries (3 Nov 2026).
 */
function fixSchemaOf(scope: WrittenLessonScope) {
  return z.object({
    screens: z.array(numberedScreenSchemaOf(scope)),
    summary: lessonMapSchema.nullable(),
  });
}

export type FixLessonDraftParams = LessonWritingContext & {
  lesson: WrittenLesson;
  problems: LessonProblem[];
  checkInstead?: readonly number[];
  model: string;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

function practiceIndexes({ lesson, problems, spec }: FixLessonDraftParams) {
  const indexes = new Set<number>();

  for (const { screen } of problems) {
    const plan = screen === null ? undefined : spec.screens[screen];

    if (
      screen === null ||
      !plan ||
      !isPlannedActivity(plan) ||
      lesson.screens[screen]?.kind !== "activity"
    ) {
      return null;
    }

    indexes.add(screen);
  }

  return indexes.size > 0 ? indexes : null;
}

/** A fix may fill a planned screen the draft left out, but never adds one the plan doesn't have. */
function applyLessonFixes({
  fixes,
  lesson,
  screenCount,
}: {
  fixes: z.infer<ReturnType<typeof fixSchemaOf>>;
  lesson: WrittenLesson;
  screenCount: number;
}): { changedScreens: number[]; lesson: WrittenLesson } {
  const replacements = new Map(
    fixes.screens
      .map(({ screen, ...content }): [number, WrittenScreen] => [screen - 1, content])
      .filter(([index]) => index >= 0 && index < screenCount),
  );

  const screens = Array.from(
    { length: screenCount },
    (_, index) => replacements.get(index) ?? lesson.screens[index],
  ).filter((screen) => screen !== undefined);

  return {
    changedScreens: [...replacements.keys()].toSorted((first, second) => first - second),
    lesson: {
      screens,
      summary: fixes.summary ? normalizeLessonMap(fixes.summary) : lesson.summary,
    },
  };
}

/**
 * The owner keeps the writer's own model as fixer: Luna broke the correct § 2º into § 1º (8 Nov
 * 2026). On 6 cases (11 Nov 2026), Terra, Opus, Gemini 4 Carbon and Fable all scored 10, at $12,
 * $76, $42 and $179 per 1k runs, so neither new model earned a place.
 * Returns changed screen indexes for provenance.
 */
export async function fixLessonDraft(params: FixLessonDraftParams) {
  const { analytics, lesson, model, reasoning, serviceTier, useFallback = true } = params;

  const providerOptions = buildProviderOptions({
    fallbackModels: WRITER_MODELS,
    model,
    serviceTier,
    useFallback,
  });

  const checkInstead = params.checkInstead ?? [];
  const only = practiceIndexes(params);

  const selected = selectPromptVariants({
    template: fixPrompt.replace("{{ACTIVITY}}", () => activityRules.trimEnd()),
    variants: {
      ...getNoviceVariants(params),
      curriculum: Boolean(params.spec.curriculum),
      data: Boolean(params.data?.length),
      fallback: checkInstead.length > 0,
      noData: !params.data?.length,
      practice:
        checkInstead.length === 0 &&
        params.spec.screens.some((screen) => isPlannedActivity(screen)),
      practiceOnly: Boolean(only),
      practitioner: Boolean(params.practitioner),
      readersKnow: Boolean(params.readersKnow),
      shortAnswers: Boolean(params.shortAnswers),
      shortWriting: params.spec.screens.some(
        (screen) => screen.activityTemplate === SHORT_WRITING_TEMPLATE,
      ),
      sketch: params.spec.screens.some((screen) => screen.activityTemplate === "sketch"),
      speak: params.spec.screens.some((screen) => screen.activityTemplate === "speak"),
      spotAiMistake: params.spec.screens.some(
        (screen) => screen.activityTemplate === FIND_ERROR_TEMPLATE,
      ),
      stage: Boolean(params.stage),
      usedSituations: Boolean(params.usedSituations?.length),
      writesTemplate: true,
    },
  });

  const rules = fillCharacterTargets({
    language: params.language,
    stage: params.stage,
    template: fillStageRules({ stage: params.stage, template: selected }),
  });

  const fixOutput = schemaInPrompt(fixSchemaOf(getWrittenLessonScope(params)), {
    repair: fitWrittenBounds,
  });

  const systemPrompt = `${rules}\n\n${fixOutput.outputRules}`;

  const plan = {
    ...params.spec,
    screens: params.spec.screens.map((screen, index) =>
      checkInstead.includes(index) ? asRetrievalCheck(screen) : screen,
    ),
  };

  const activityTemplates = only
    ? params.activityTemplates.filter(({ id }) =>
        plan.screens.some((screen, index) => only.has(index) && screen.activityTemplate === id),
      )
    : params.activityTemplates;

  const userPrompt = `${formatLessonPlan({ ...params, activityTemplates, spec: plan })}
${checkInstead.length > 0 ? `CHECK_INSTEAD: ${checkInstead.map((index) => index + 1).join(", ")}` : ""}
LESSON:
${formatLesson(lesson)}

PROBLEMS:
${formatLessonProblems(params.problems)}
`;

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: fixOutput.output,
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    libraryInput: !params.lens?.length,
    systemPrompt,
    task: "lesson-fix",
  });

  const data = applyLessonFixes({
    fixes: only
      ? {
          screens: result.output.screens.filter(({ screen }) => only.has(screen - 1)),
          summary: null,
        }
      : result.output,
    lesson,
    screenCount: params.spec.screens.length,
  });

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
