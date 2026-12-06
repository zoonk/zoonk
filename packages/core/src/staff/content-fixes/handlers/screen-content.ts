import { isDeepStrictEqual } from "node:util";
import { lessonVisualSchema } from "@zoonk/ai/tasks/visuals/visual-schema";
import { type StepKind } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { checkDrawnActivityData } from "../../../library/activities/activity-data";
import { validateActivity } from "../../../library/activities/validate-activity";
import { ROMANIZATION_RULE, isRomanizationOf } from "../../../library/language/_utils/romanization";
import { checkDrawnVisual } from "../../../library/quality/_utils/drawn-visuals";
import { type DataTables } from "../../../library/quality/_utils/table-cells";
import {
  describeContentIssues,
  safeParseStepContent,
} from "../../../library/steps/contract/step-contract";
import { type Json } from "../_utils/resolved-change";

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

function field(content: Json | undefined, key: string): unknown {
  return isJsonObject(content) ? content[key] : undefined;
}

/** A drawn chart kept as the screen had it was checked when it was stored. */
function visualProblems({ before, content, tables }: DataCheck): string[] {
  const visual = lessonVisualSchema.safeParse(field(content, "visual"));

  if (!visual.success) {
    return [];
  }

  const kept =
    visual.data.kind !== "timeline" &&
    visual.data.drawnFrom !== null &&
    isDeepStrictEqual(field(content, "visual"), field(before, "visual"));

  return kept ? [] : checkDrawnVisual({ tables, visual: visual.data });
}

function activityProblems({ before, content, tables }: DataCheck): string[] {
  const kept =
    isDeepStrictEqual(field(content, "data"), field(before, "data")) &&
    isDeepStrictEqual(field(content, "fields"), field(before, "fields"));

  return kept ? [] : checkDrawnActivityData({ content, tables });
}

function exploreProblems({ before, content, tables }: DataCheck): string[] {
  const explore = field(content, "explore");

  return isDeepStrictEqual(explore, field(before, "explore"))
    ? []
    : checkDrawnActivityData({ content: explore, tables });
}

type DataCheck = { before?: Json; content: Json; tables: DataTables };

/**
 * A screen names a real source only for numbers drawn from a confirmed table, as a writer's would:
 * a named source without its table, or values that differ from the table's cells, is refused.
 */
function drawnDataProblem(check: DataCheck & { kind: StepKind }): string | null {
  const problems =
    check.kind === "activity"
      ? activityProblems(check)
      : [...visualProblems(check), ...exploreProblems(check)];

  return problems.length > 0 ? problems.join(" ") : null;
}

export function screenContentProblem({
  before,
  content,
  kind,
  tables,
}: {
  /** The screen as it's stored now, so a drawn chart it keeps unchanged isn't checked again. */
  before?: Json;
  content: Json;
  kind: StepKind;
  /** The confirmed tables of the screen's lesson, which a drawn chart or activity must match. */
  tables: DataTables;
}): string | null {
  const parsed = safeParseStepContent(kind, content);

  if (!parsed.success) {
    return `content doesn't fit a ${kind} screen: ${describeContentIssues(parsed.error).join("; ")}`;
  }

  const dataProblem = drawnDataProblem({ before, content, kind, tables });

  if (dataProblem) {
    return dataProblem;
  }

  if (kind !== "activity") {
    return romanizationProblem(kind, content);
  }

  const activity = validateActivity(parsed.data);

  return activity.ok
    ? null
    : `content isn't a valid activity: ${activity.issues.map((issue) => issue.message).join("; ")}`;
}
