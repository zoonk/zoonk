import "server-only";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { formatChapterLessons } from "../_utils/chapter-lessons";
import { type HouseWords, formatHouseWords } from "../_utils/house-words";
import { type LessonCurriculum, formatLessonCurriculum } from "../_utils/lesson-curriculum";
import { formatLessonDocuments } from "../_utils/lesson-documents";
import { formatLessonExams } from "../_utils/lesson-exams";
import { formatLessonLens } from "../_utils/lesson-lens";
import { fillPromptLanguages, getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { formatReadersKnow } from "../_utils/readers-know";
import { runObjectTask } from "../_utils/run-object-task";
import { type ContentStage, fillStageRules } from "../_utils/stage";
import { getVerbForm } from "../_utils/verb-form";
import computerRules from "../lesson-spec/learner-computer.prompt.md";
import {
  LESSON_KIND_RULES,
  type LessonKindParams,
  formatLessonKind,
  getKindTitleProblem,
  getLessonKindVariants,
  keepKindSize,
} from "../lesson-spec/lesson-kinds";
import { type LessonSpecParams } from "../lesson-spec/lesson-spec";
import { toBulletList } from "./answer-blocks";
import promptTemplate from "./lesson-brief.prompt.md";

/**
 * The lesson planner's own model and fallbacks (`lesson-spec.ts`): it names, splits and describes a
 * lesson from the same facts, without its screens.
 */
const defaultModel = "openai/gpt-6.1-sol";
const defaultFallbackModels = ["openai/gpt-6.1-terra", "anthropic/claude-opus-5.6"] as const;

/** Somebody short of time gets fewer screens, whatever an ordinary lesson has. */
const QUICK_NEEDS =
  "It's a quick lesson: two cases, or three only when its idea has three different results, and no surprise. One try, or two when the second needs something new. At most one screen between what it's for and the first case.";

const skillSchema = z.object({
  description: z.string(),
  example: z.string(),
  hard: z.boolean(),
  name: z.string(),
  topic: z.string(),
  useCase: z.string(),
});

const NO_TOOL = "none";

const lessonShape = {
  canDo: z.string(),
  description: z.string(),
  facts: z.array(z.string()).min(1),
  goal: z.string(),
  learner: z.string(),
  skills: z.array(skillSchema).min(1),
  title: z.string(),
};

export const LESSON_MAKINGS = ["drawing", "tool"] as const;

/** What a learner does with their own hands: `tool` is a template's id, or null when none has them do it. */
export type LessonPractice = { does: string; tool: string | null };

export type BriefedLesson = z.infer<z.ZodObject<typeof lessonShape>> & {
  needs?: string[];
  practice: LessonPractice;
};

function briefSchema({ needs, tools }: { needs: boolean; tools: LessonBriefParams["tools"] }) {
  const practice = z.object({
    does: z.string(),
    tool: z.enum([NO_TOOL, ...tools.map(({ id }) => id)]),
  });

  const lesson = z.object({ ...lessonShape, practice });

  return z.object({
    lessons: z.array(needs ? lesson.extend({ needs: z.array(z.string()).min(1) }) : lesson).min(1),
    made: z.enum(LESSON_MAKINGS),
  });
}

function toPractice({ does, tool }: { does: string; tool: string }): LessonPractice {
  return { does, tool: tool === NO_TOOL ? null : tool };
}

export type LessonBriefParams = Pick<
  LessonSpecParams,
  | "chapterLessons"
  | "chapterTitle"
  | "country"
  | "courseTitle"
  | "exams"
  | "language"
  | "lessonCanDo"
  | "lessonDescription"
  | "lens"
  | "lessonTitle"
  | "level"
  | "material"
  | "practitioner"
  | "readersKnow"
  | "skills"
  | "sources"
> &
  LessonKindParams & {
    analytics?: AiGenerationContext;
    /** What a school's official curriculum expects of it. */
    curriculum?: LessonCurriculum;
    fallbackModels?: readonly string[];
    /** The words that company uses and avoids. */
    houseWords?: HouseWords;
    libraryInput: boolean;
    model?: string;
    reasoning?: Reasoning;
    serviceTier?: ServiceTier;
    /** The age it's written for. Null for teens and adults. */
    stage?: ContentStage | null;
    /** The company whose own people the lesson is for; `material` is then what it wrote for them. */
    team?: string;
    /** The tools a lesson can be practiced on, with what a learner does on each. */
    tools: readonly { description: string; id: string }[];
    useFallback?: boolean;
  };

function formatInput(params: Omit<LessonBriefParams, "libraryInput" | "tools">): string {
  const { country, language, skills = [] } = params;

  return `LANGUAGE: ${getPromptLanguageName({ language, region: country })}
VERB_FORM: ${getVerbForm(language)}
LEVEL: ${params.level}
${formatReadersKnow(params.readersKnow)}${params.team ? `TEAM: ${params.team}\n${formatHouseWords(params.houseWords)}` : ""}COURSE_TITLE: ${params.courseTitle}
CHAPTER_TITLE: ${params.chapterTitle}
LESSON_TITLE: ${params.lessonTitle}
LESSON_DESCRIPTION: ${params.lessonDescription}
LESSON_CAN_DO: ${params.lessonCanDo ?? "none"}
OUTLINE_SKILLS: ${skills.join("; ") || "none"}
${formatLessonExams(params.exams)}
${formatLessonCurriculum(params.curriculum)}CHAPTER_LESSONS: ${formatChapterLessons(params.chapterLessons)}
${formatLessonLens(params.lens)}${formatLessonDocuments({ material: params.material, sources: params.sources })}${formatLessonKind(params)}`;
}

/**
 * An official item reaches its lessons through their skills, so each asked name stays letter for letter,
 * whatever the brief called it.
 */
function keepAskedSkills({
  asked,
  skills,
}: {
  asked: readonly string[];
  skills: BriefedLesson["skills"];
}): BriefedLesson["skills"] {
  const byName = new Map(skills.map((skill) => [normalizeString(skill.name), skill]));

  const kept = asked.flatMap((name, index) => {
    const skill = byName.get(normalizeString(name)) ?? skills[index] ?? skills[0];
    return skill ? [{ ...skill, name }] : [];
  });

  return kept.length > 0 ? kept : skills;
}

/** An ordinary lesson and a quick one need nothing of whoever makes them that its facts don't say. */
function hasNeeds({
  curriculum,
  deepening,
  lens,
  material,
  secondTake,
  team,
}: LessonBriefParams): boolean {
  return [curriculum, deepening, lens?.length, material, secondTake, team].some(Boolean);
}

/** Decides a lesson's one idea, what's true about it, and whether a drawing or a tool teaches it. */
export async function briefLesson(params: LessonBriefParams) {
  const {
    analytics,
    fallbackModels = defaultFallbackModels,
    libraryInput,
    model = defaultModel,
    reasoning = "low",
    serviceTier,
    tools,
    useFallback = true,
  } = params;

  const needs = hasNeeds(params);

  const single = Boolean(params.curriculum ?? params.stage);

  const systemPrompt = fillPromptLanguages({
    learnerLanguage: params.language,
    learnerRegion: params.country,
    template: fillStageRules({
      stage: params.stage,
      template: selectPromptVariants({
        template: promptTemplate
          .replace("{{COMPUTER}}", () => computerRules.trimEnd())
          .replace("{{KINDS}}", () => LESSON_KIND_RULES.trimEnd())
          .replace("{{TOOLS}}", () =>
            toBulletList(tools.map(({ description, id }) => `\`${id}\`: ${description}`)),
          ),
        variants: {
          ...getLessonKindVariants(params),
          curriculum: Boolean(params.curriculum),
          exams: (params.exams?.length ?? 0) > 0,
          lens: (params.lens?.length ?? 0) > 0,
          material: Boolean(params.material) && !params.team,
          needs,
          pages: Boolean(params.material),
          practitioner: Boolean(params.practitioner),
          readersKnow: Boolean(params.readersKnow),
          single,
          sources: Boolean(params.sources),
          stage: Boolean(params.stage),
          team: Boolean(params.team),
        },
      }),
    }),
  });

  const userPrompt = formatInput(params);

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput,
    model,
    reasoning,
    schema: briefSchema({ needs, tools }),
    serviceTier,
    systemPrompt,
    task: "lesson-brief",
    useFallback,
    userPrompt,
  });

  const kept = keepKindSize(params, result.output.lessons).slice(0, single ? 1 : undefined);

  const briefed: BriefedLesson[] = kept.map((lesson) => ({
    ...lesson,
    practice: toPractice(lesson.practice),
    ...(params.curriculum && {
      skills: keepAskedSkills({ asked: params.skills ?? [], skills: lesson.skills }),
    }),
  }));

  // Another lesson would be one nobody saw before paying, and one less would lose its rules.
  const problem =
    params.team && briefed.length > 1
      ? `A company's lesson came back as ${briefed.length}.`
      : getKindTitleProblem(params, briefed);

  if (problem) {
    throw new Error(problem);
  }

  const lessons = briefed.map((lesson) => ({
    ...lesson,
    ...(params.quick && { needs: [...(lesson.needs ?? []), QUICK_NEEDS] }),
    // The company picked it by this name, and its picture was picked for it.
    ...(params.team && { title: params.lessonTitle }),
  }));

  return {
    data: { lessons, made: result.output.made },
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
