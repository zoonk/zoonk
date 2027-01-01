import { type CheckQuestion } from "../../lessons/_utils/screen-question-item";
import { type StepContentByKind, safeParseStepContent } from "../contract/step-contract";

type Check = StepContentByKind["check"];

/** Its pictures join it once they're drawn (`linkHeardPictures`). */
function toHeardPicture({
  alt,
  counted,
  prompt,
}: Pick<NonNullable<Check["options"][number]["picture"]>, "alt" | "counted" | "prompt">) {
  return { alt, assetId: null, ...(counted && { counted }), prompt };
}

function toHeard({ heard, image }: Check): CheckQuestion["heard"] {
  return heard && { picture: image ? toHeardPicture(image) : null, words: heard.words ?? null };
}

/** A screen as a question of the bank. Only one that's heard keeps its pictures, which are its answers. */
export function toCheckQuestion(content: unknown): CheckQuestion | null {
  const parsed = safeParseStepContent("check", content);

  if (
    !parsed.success ||
    (!parsed.data.heard &&
      (parsed.data.image || parsed.data.options.some((option) => option.picture)))
  ) {
    return null;
  }

  const { context, heard, options, question, visual } = parsed.data;

  return {
    context: context ?? null,
    difficulty: "medium",
    fixedOrder: false,
    format: "multipleChoice",
    ...(heard && { heard: toHeard(parsed.data) }),
    image: null,
    options: options.map(({ isCorrect, picture, reason, text }) => ({
      isCorrect,
      misconception: null,
      ...(heard && picture && { picture: toHeardPicture(picture) }),
      reason,
      text,
    })),
    question,
    visual: visual ?? null,
  };
}
