import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { runObjectTask } from "../_utils/run-object-task";
import {
  areaSchema,
  fillDraftPrompt,
  tidyArea,
  tidyHeading,
  tidyLine,
  tidyPress,
} from "./drafted-lesson";
import promptTemplate from "./write-company-lesson.prompt.md";

/**
 * Terra passes as many checks for a tenth of the price, but on real pages it skipped the traps people
 * fall in and opened without the result, and one lesson in four couldn't be kept.
 */
const defaultModel = "anthropic/claude-opus-5.6";
const defaultReasoning: Reasoning = "low";
const fallbackModels = [{ model: "openai/gpt-6.1-terra", reasoning: "low" }] as const;

const linkSchema = z.object({ label: z.string(), url: z.string() }).nullable();

const codeSchema = z.object({
  fixes: z.array(z.object({ fix: z.string(), says: z.string() })),
  line: z.string(),
  link: linkSchema,
  name: z.string(),
  shows: z.array(
    z.object({
      code: z.int(),
      file: z.string(),
      isPart: z.boolean(),
      lines: z.string(),
      marked: z.string(),
    }),
  ),
  type: z.literal("code"),
  why: z.string(),
});

const pictureSchema = z.object({
  line: z.string(),
  link: linkSchema,
  name: z.string(),
  part: areaSchema.nullable(),
  picture: z.int(),
  press: areaSchema.nullable(),
  shows: z.string(),
  type: z.literal("picture"),
});

const wordsSchema = z.object({
  copies: z.array(z.object({ field: z.string(), text: z.string() })),
  line: z.string(),
  link: linkSchema,
  name: z.string(),
  type: z.literal("words"),
});

const guessSchema = z.object({
  options: z.array(z.object({ isRight: z.boolean(), text: z.string() })),
  question: z.string(),
  reveal: z.string(),
  type: z.literal("guess"),
});

const schema = z.object({
  button: z.string(),
  leftOut: z.array(
    z.object({ code: z.int(), why: z.enum(["aside", "optional", "otherWay", "versionControl"]) }),
  ),
  needs: z.string(),
  screens: z.array(z.union([codeSchema, pictureSchema, wordsSchema, guessSchema])),
  title: z.string(),
});

/** Screens that name their code and pictures by number. Whoever asked has the bytes. */
export type CompanyLesson = z.infer<typeof schema>;
export type CompanyLessonScreen = CompanyLesson["screens"][number];

export type WriteCompanyLessonParams = {
  company: string;
  /** Files as the lessons before leave them, their blocks numbered on from the material's. */
  earlier: string;
  language: string;
  /** Its place in a course, and what people have or know before it. Null for a lesson by itself. */
  lesson: { before: readonly string[]; needs: string; title: string } | null;
  /** The pages' words, with `[picture 1]` and `[code 1]` where each sits, and what's said in their video. */
  material: string;
  pictures: readonly { data: Uint8Array; mediaType: string }[];
  product: string;
  task: string;
  analytics?: AiGenerationContext;
  /** Throws for a lesson the material doesn't bear out, so nobody is billed for it. */
  assertUsable?: (lesson: CompanyLesson) => void;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  /** The pages have a video, and some of `pictures` are moments of it. */
  hasVideo?: boolean;
  /** The pages have a video, which plays on the first screen. */
  opensOnVideo?: boolean;
};

function tidyLink(link: z.infer<typeof linkSchema>) {
  return link && link.url.trim() && link.label.trim()
    ? { label: tidyHeading(link.label), url: link.url.trim() }
    : null;
}

function tidyScreen(screen: CompanyLessonScreen): CompanyLessonScreen {
  switch (screen.type) {
    case "code":
      return {
        ...screen,
        fixes: screen.fixes.map(({ fix, says }) => ({ fix: tidyLine(fix), says: tidyLine(says) })),
        line: tidyLine(screen.line),
        link: tidyLink(screen.link),
        name: tidyHeading(screen.name),
        why: tidyLine(screen.why),
      };
    case "picture":
      return {
        ...screen,
        line: tidyLine(screen.line),
        link: tidyLink(screen.link),
        name: tidyHeading(screen.name),
        part: tidyArea(screen.part),
        press: tidyPress(screen.press),
        shows: tidyHeading(screen.shows),
      };
    case "words":
      return {
        ...screen,
        copies: screen.copies
          .map(({ field, text }) => ({ field: tidyHeading(field), text: text.trim() }))
          .filter(({ text }) => text !== ""),
        line: tidyLine(screen.line),
        link: tidyLink(screen.link),
        name: tidyHeading(screen.name),
      };
    case "guess":
      return {
        ...screen,
        options: screen.options.map(({ isRight, text }) => ({ isRight, text: tidyLine(text) })),
        question: tidyLine(screen.question),
        reveal: tidyLine(screen.reveal),
      };
    default:
      return screen satisfies never;
  }
}

const tidyLesson = ({ button, leftOut, needs, screens, title }: CompanyLesson): CompanyLesson => ({
  button: tidyHeading(button),
  leftOut,
  needs: tidyHeading(needs),
  screens: screens.map((screen) => tidyScreen(screen)),
  title: tidyHeading(title),
});

export async function writeCompanyLesson({
  analytics,
  assertUsable,
  company,
  earlier,
  hasVideo = false,
  language,
  lesson,
  material,
  model = defaultModel,
  opensOnVideo = false,
  pictures,
  product,
  reasoning = defaultReasoning,
  task,
  useFallback = true,
}: WriteCompanyLessonParams) {
  const systemPrompt = fillDraftPrompt({
    language,
    template: promptTemplate,
    variants: {
      earlier: earlier !== "",
      lesson: lesson !== null,
      opens: opensOnVideo,
      task: task !== "",
      video: hasVideo,
    },
  });

  const userPrompt = formatUntrustedInput({
    COMPANY: company,
    PRODUCT: product,
    ...(task && { TASK: task }),
    ...(lesson && {
      BEFORE: lesson.before.join("\n") || "(It's the first one.)",
      LESSON: lesson.title,
      ...(lesson.needs && { NEEDS: lesson.needs }),
    }),
    MATERIAL: material,
    ...(earlier && { EARLIER: earlier }),
  });

  const { provenance, result } = await runObjectTask({
    analytics,
    assertUsable: (answer) => assertUsable?.(tidyLesson(answer)),
    fallbackModels,
    files: pictures.map((picture, index) => ({ ...picture, label: `[picture ${index + 1}]` })),
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier("write-company-lesson"),
    systemPrompt,
    task: "write-company-lesson",
    useFallback,
    userPrompt,
  });

  return {
    data: tidyLesson(result.output),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
