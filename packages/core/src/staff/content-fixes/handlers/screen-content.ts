import { type StepKind } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { validateActivity } from "../../../library/activities/validate-activity";
import { ROMANIZATION_RULE, isRomanizationOf } from "../../../library/language/_utils/romanization";
import {
  describeContentIssues,
  safeParseStepContent,
} from "../../../library/steps/contract/step-contract";
import { type Json } from "../_utils/resolved-change";

/** The text and romanization a screen written by hand carries: a spoken answer, or blank hints. */
function romanizedTexts(kind: StepKind, content: Json): [text: string, romanization: unknown][] {
  if (!isJsonObject(content)) {
    return [];
  }

  if (kind === "spokenAnswer" && typeof content.targetText === "string") {
    return [[content.targetText, content.romanization]];
  }

  return kind === "fillBlank" && isJsonObject(content.romanizations)
    ? Object.entries(content.romanizations)
    : [];
}

function romanizationProblem(kind: StepKind, content: Json): string | null {
  const broken = romanizedTexts(kind, content).find(
    ([text, romanization]) =>
      typeof romanization === "string" && !isRomanizationOf({ romanization, text }),
  );

  return broken ? `"${broken[0]}": ${ROMANIZATION_RULE}` : null;
}

export function screenContentProblem({
  content,
  kind,
}: {
  content: Json;
  kind: StepKind;
}): string | null {
  const parsed = safeParseStepContent(kind, content);

  if (!parsed.success) {
    return `content doesn't fit a ${kind} screen: ${describeContentIssues(parsed.error).join("; ")}`;
  }

  if (kind !== "activity") {
    return romanizationProblem(kind, content);
  }

  const activity = validateActivity(parsed.data);

  return activity.ok
    ? null
    : `content isn't a valid activity: ${activity.issues.map((issue) => issue.message).join("; ")}`;
}
