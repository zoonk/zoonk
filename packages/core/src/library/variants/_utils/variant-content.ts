import { type WrittenScreen } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { type WrittenVariant } from "@zoonk/ai/tasks/variants/step-variant";
import { type CourseLevel, type StepKind } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { drawScreen } from "../../quality/drawn-screens";
import { checkScreenText } from "../../quality/lesson-code-checks";
import { repairScreenText } from "../../quality/lesson-repairs";
import { safeParseStepContent } from "../../steps/contract/step-contract";
import { toStepContent } from "../../steps/written-screens";

const CARRIED_FIELDS = ["exampleLineSlot", "visual"] as const;

/** A version rewrites only the words, so the original's drawing stays, sources included. */
function getCarriedFields(original: unknown): Record<string, unknown> {
  if (!isJsonObject(original)) {
    return {};
  }

  return Object.fromEntries(
    CARRIED_FIELDS.flatMap((field) =>
      original[field] === undefined ? [] : [[field, original[field]]],
    ),
  );
}

function toWrittenScreen(written: WrittenVariant): WrittenScreen {
  const shown = { image: null, visual: null };

  switch (written.kind) {
    case "explanation":
      return { ...written, ...shown, everydayExample: null, explore: null };
    case "check":
      return {
        ...written,
        ...shown,
        basis: null,
        options: written.options.map((option) => ({ ...option, picture: null })),
        standsAlone: null,
      };
    case "workedExample":
      return { ...written, ...shown };
    default:
      return written satisfies never;
  }
}

export function toVariantContent({
  language,
  level,
  original,
  stepKind,
  written,
}: {
  language: string;
  level: CourseLevel;
  original: unknown;
  stepKind: StepKind;
  written: WrittenVariant;
}): { content: object; ok: true } | { ok: false; problems: string[] } {
  const screen = repairScreenText(toWrittenScreen(written));
  const drawn = drawScreen({ screen, tables: [] });

  if (drawn.problems.length > 0) {
    return { ok: false, problems: drawn.problems };
  }

  const converted = toStepContent(drawn.screen, { allowImage: false, language });

  if (!converted.ok) {
    return converted;
  }

  if (converted.kind !== stepKind) {
    return { ok: false, problems: [`Wrote a ${converted.kind} for a ${stepKind} screen.`] };
  }

  const content = { ...converted.content, ...getCarriedFields(original) };
  const parsed = safeParseStepContent(stepKind, content);
  const textProblems = checkScreenText({ language, level, screen });

  if (!parsed.success || textProblems.length > 0) {
    return {
      ok: false,
      problems: [...(parsed.error?.issues.map((issue) => issue.message) ?? []), ...textProblems],
    };
  }

  return { content: parsed.data, ok: true };
}
