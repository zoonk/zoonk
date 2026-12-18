import { OPTION_CHARACTERS, countScreenCharacters } from "@zoonk/ai/tasks/_utils/screen-length";
import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { isJsonObject, parseJsonOrNull } from "@zoonk/utils/json";
import { type DrawnLesson, type DrawnScreen } from "../drawn-screens";

/**
 * The instruction is the acting screen's title, read before the case: one short line, about two
 * option lengths, so it never fills a phone screen before the thing the learner acts on.
 */
const MAX_INSTRUCTION_CHARACTERS = OPTION_CHARACTERS * 2;

const SENTENCE_END = /[.!?…。！？](?=\s+\S)/u;
const CODE_SPAN = /`[^`]+`/u;

type ActingProblem = { code: "actingScreen" | "instruction"; problem: string; screen: number };

function findInstructionProblem(instruction: string): string | null {
  const line = instruction.trim();

  if (CODE_SPAN.test(line)) {
    return `The instruction "${line}" shows code. It's the title the learner reads first: say what to get done in one short line ("Fix line 2 so members ship free"), and put the rule and the code on the screen and its context.`;
  }

  if (SENTENCE_END.test(line) || countScreenCharacters(line) > MAX_INSTRUCTION_CHARACTERS) {
    return `The instruction "${line}" is longer than one short line. It's the title the learner reads first: keep only what to get done, in the situation's words, and move the rule, the candidates and every detail to the context screen or this screen's case.`;
  }

  return null;
}

function readActivity(content: string): Record<string, unknown> | null {
  const parsed = parseJsonOrNull(content);
  return isJsonObject(parsed) ? parsed : null;
}

/**
 * A decision made through a template: its prompt is the instruction, it never waits on a picture,
 * and its consequence follows the learner's own move. A typed number is graded against one
 * explanation that can't say what the learner's number gives, so the moves are a choice, each
 * option's reason working out what that value does.
 */
function getActivityProblems(
  screen: Extract<DrawnScreen, { kind: "activity" }>,
): Omit<ActingProblem, "screen">[] {
  const activity = readActivity(screen.content);

  if (!activity) {
    return [];
  }

  const { check, image, prompt } = activity;
  const instruction = typeof prompt === "string" ? findInstructionProblem(prompt) : null;

  return [
    ...(instruction ? [{ code: "instruction" as const, problem: instruction }] : []),
    ...(image
      ? [
          {
            code: "actingScreen" as const,
            problem:
              "This screen asks the learner to act on a picture that may fail to draw. Draw the case with the template (`shapes` for a layout, sizes or a spectrum) or give it in the prompt, with no `image`.",
          },
        ]
      : []),
    ...(isJsonObject(check) && check.kind === "numeric"
      ? [
          {
            code: "actingScreen" as const,
            problem:
              "The learner's move here is unscored, and a typed number gets one explanation that can't say what their own number gives. Ask a `choice` among the values a learner would set, each with a `value` and a reason that works out what that value gives on this case.",
          },
        ]
      : []),
  ];
}

/** The screens the learner acts on in a situation: its decisions and their ways back. */
export function checkActingScreens({
  lesson,
  spec,
}: {
  lesson: DrawnLesson;
  spec: Pick<LessonSpec, "screens">;
}): ActingProblem[] {
  return lesson.screens.flatMap((screen, index): ActingProblem[] => {
    const planned = spec.screens[index]?.kind;

    if (planned !== "decision" && planned !== "wayBack") {
      return [];
    }

    if (screen.kind === "decision") {
      const problem = findInstructionProblem(screen.instruction);
      return problem ? [{ code: "instruction", problem, screen: index }] : [];
    }

    if (screen.kind !== "activity") {
      return [];
    }

    return getActivityProblems(screen).map((problem) => ({ ...problem, screen: index }));
  });
}
