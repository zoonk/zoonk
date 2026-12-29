import { normalizeDistractorKey } from "@zoonk/utils/distractors";
import { fillBlankSentence } from "../../player/contracts/check-answer";
import { type SerializedStep } from "../../player/contracts/prepare-lesson-data";
import { type PlayableLibraryStep } from "../playable-lesson";

/** The lines of the language a screen puts in front of the learner whole, answered or not. */
function listLines(step: PlayableLibraryStep): string[] {
  if (step.kind === "explanation") {
    return (step.content.tip?.steps ?? []).map(({ parts }) =>
      parts.map((part) => part.text).join(""),
    );
  }

  if (step.kind === "spokenAnswer") {
    return [step.content.targetText];
  }

  if (!("exercise" in step)) {
    return [];
  }

  const { content, sentence, word } = step.exercise;

  return [
    ...(sentence && step.kind !== "multipleChoice" ? [sentence.sentence] : []),
    ...(word ? [word.word] : []),
    ...("thread" in content ? content.thread.map((line) => line.text) : []),
    ...("template" in content ? [fillBlankSentence(content.template, content.answers)] : []),
  ];
}

/** The screens whose line an earlier screen of the lesson already showed whole. */
function listMetLines(steps: readonly PlayableLibraryStep[]): ReadonlySet<string> {
  const met = new Set<string>();
  const known = new Set<string>();

  for (const step of steps) {
    if (step.kind === "spokenAnswer" && met.has(normalizeDistractorKey(step.content.targetText))) {
      known.add(step.id);
    }

    for (const line of listLines(step)) {
      met.add(normalizeDistractorKey(line));
    }
  }

  return known;
}

/** A line the lesson already showed whole is said from memory: seeing it again would only be reading. */
export function withLinesFromMemory({
  building,
  metBefore,
  steps,
}: {
  building: ReadonlyMap<string, SerializedStep>;
  /** The learner met every line in a lesson they finished. */
  metBefore: boolean;
  steps: PlayableLibraryStep[];
}): PlayableLibraryStep[] {
  const met = metBefore ? new Set(steps.map((step) => step.id)) : listMetLines(steps);

  return steps.map((step) => {
    const tiles = building.get(step.id)?.wordBankOptions;

    return step.kind === "spokenAnswer" && tiles && met.has(step.id)
      ? { ...step, fromMemory: { tiles } }
      : step;
  });
}
