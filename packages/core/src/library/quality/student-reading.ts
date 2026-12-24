import "server-only";
import {
  type WrittenLesson,
  type WrittenScreen,
} from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { readAsStudent } from "@zoonk/ai/tasks/schools/read-as-student";
import { type ContentStage } from "@zoonk/db";
import { parseJsonOrNull } from "@zoonk/utils/json";
import { z } from "zod";
import { getScreenTexts } from "./_utils/screen-texts";

const practiceSchema = z.object({
  fields: z.unknown(),
  image: z.object({ alt: z.string() }).nullish(),
  practice: z.object({ bridge: z.object({ text: z.string(), title: z.string() }) }),
  prompt: z.string(),
});

/** Its setup, its instruction and what the tool shows. Hints come one by one, only when asked for. */
function describeActivity({ content }: Extract<WrittenScreen, { kind: "activity" }>): string {
  const parsed = practiceSchema.safeParse(parseJsonOrNull(content));

  if (!parsed.success) {
    return content;
  }

  const { fields, image, practice, prompt } = parsed.data;

  return [
    ...(image ? [`[I see: ${image.alt}]`] : []),
    `First I see: ${practice.bridge.title}\n${practice.bridge.text}`,
    `Then an exercise I work by hand opens. It says: ${prompt}`,
    `(The app draws the exercise from this, and I see its texts but never where each one goes: ${JSON.stringify(fields)})`,
  ].join("\n");
}

/** What the screen shows besides its words: a student looks at it, so what's in it isn't missing. */
function describeShown(screen: Exclude<WrittenScreen, { kind: "activity" }>): string | null {
  const picture = "image" in screen && screen.image ? screen.image.alt : null;
  const drawing = "visual" in screen && screen.visual ? JSON.stringify(screen.visual) : null;

  const numbers =
    screen.kind === "mathCheck"
      ? `answers to pick from, and in place of each {name} its number from ${JSON.stringify(screen.math)}`
      : null;

  const shown = [picture, drawing, numbers].filter(Boolean).join("; ");
  return shown ? `[I see: ${shown}]` : null;
}

function describeScreen(screen: WrittenScreen): string {
  return screen.kind === "activity"
    ? describeActivity(screen)
    : [describeShown(screen), describeWords(screen)].filter(Boolean).join("\n");
}

/** A screen's words, without telling which answer is right. */
function describeWords(screen: Exclude<WrittenScreen, { kind: "activity" }>): string {
  if (screen.kind === "hookText") {
    return `(The opening. It leaves a question open, with nothing to answer yet.)\n${screen.text}`;
  }

  if (screen.kind === "workedExample") {
    return [
      `${screen.title}\n${screen.problem}`,
      "(Then one step at a time. The next one comes when I tap, so I never read them all at once.)",
      ...screen.steps.map(({ math, text }) => `- ${[text, math].filter(Boolean).join(" ")}`),
      `- ${screen.result}`,
    ].join("\n");
  }

  if (screen.kind !== "check" && screen.kind !== "hookGuess") {
    return getScreenTexts(screen)
      .map(({ text }) => text)
      .join("\n");
  }

  const options = screen.options.map((option) =>
    "reason" in option
      ? `- ${option.text}\n  (if I pick it, it answers: ${option.reason})`
      : `- ${option.text}`,
  );

  return [
    "context" in screen ? screen.context : null,
    screen.question,
    ...options,
    "reveal" in screen ? `(then it says: ${screen.reveal})` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Where a student of the lesson's age would stop, misread or feel put down. */
export async function readLessonAsStudent({
  analytics,
  language,
  lesson,
  stage,
}: {
  analytics?: Parameters<typeof readAsStudent>[0]["analytics"];
  language: string;
  lesson: WrittenLesson;
  stage: ContentStage;
}): Promise<{ problem: string; screen: number; source: "review" }[]> {
  const { data } = await readAsStudent({
    analytics,
    language,
    pieces: lesson.screens.map((screen) => describeScreen(screen)),
    stage,
  });

  return data.problems
    .filter(({ stops, where }) => stops && where >= 1 && where <= lesson.screens.length)
    .map(({ fix, problem, quote, where }) => ({
      problem: `A student of this age, reading "${quote}": ${problem} Fix: ${fix}`,
      screen: where - 1,
      source: "review",
    }));
}
