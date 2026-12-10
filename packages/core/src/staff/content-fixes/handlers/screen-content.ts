import { isDeepStrictEqual } from "node:util";
import { lessonVisualSchema } from "@zoonk/ai/tasks/visuals/visual-schema";
import { type StepKind } from "@zoonk/db";
import { collectJsonStrings, isJsonObject } from "@zoonk/utils/json";
import {
  checkDrawnActivityData,
  getActivitySourceCredit,
} from "../../../library/activities/activity-data";
import { validateActivity } from "../../../library/activities/validate-activity";
import { getChallengeEditableTexts } from "../../../library/challenges/challenge-edits";
import { checkDrawnVisual } from "../../../library/quality/_utils/drawn-visuals";
import { findUnboundSourceCredit } from "../../../library/quality/_utils/source-credit";
import { type DataTables } from "../../../library/quality/_utils/table-cells";
import { toSourceVersions } from "../../../library/sources/content-review-flags";
import {
  describeContentIssues,
  safeParseStepContent,
} from "../../../library/steps/contract/step-contract";
import { type Json } from "../_utils/resolved-change";
import { resolveExplanationTip } from "./explanation-tip";
import { romanizationProblem, screenScriptProblem } from "./screen-language";

function field(content: unknown, key: string) {
  return isJsonObject(content) ? content[key] : undefined;
}

function challengeNodes(content: unknown): unknown[] {
  const nodes = field(content, "nodes");
  return Array.isArray(nodes) ? nodes : [];
}

export function screenTableSources({ content, tables }: { content: Json; tables: DataTables }) {
  const bindings = [
    field(content, "data"),
    field(field(content, "explore"), "data"),
    field(content, "visual"),
    ...challengeNodes(content).map((node) => field(node, "visual")),
  ];

  const drawn = bindings.map((binding) => field(binding, "drawnFrom"));

  return toSourceVersions(
    tables.filter(({ id, sourceHash }) =>
      drawn.some(
        (binding) => field(binding, "table") === id && field(binding, "sourceHash") === sourceHash,
      ),
    ),
  );
}

function screenSourceCredit({
  kind,
  content,
}: {
  kind: StepKind;
  content: unknown;
}): string | null {
  if (kind === "activity") {
    return getActivitySourceCredit(content);
  }

  if (kind === "challenge") {
    return findUnboundSourceCredit({ texts: getChallengeEditableTexts(content) });
  }

  if (!isJsonObject(content)) {
    return null;
  }

  const { explore, visual: _visual, ...text } = content;

  return (
    findUnboundSourceCredit({ texts: collectJsonStrings(text) }) ?? getActivitySourceCredit(explore)
  );
}

/** A drawn chart kept as the screen had it was checked when it was stored. */
function visualProblems({
  before,
  tables,
  value,
}: {
  before: unknown;
  tables: DataTables;
  value: unknown;
}): string[] {
  const visual = lessonVisualSchema.safeParse(value);

  if (!visual.success) {
    return [];
  }

  const credit = findUnboundSourceCredit({ texts: [], visual: visual.data });

  if (credit) {
    return [credit];
  }

  const kept =
    visual.data.kind !== "timeline" &&
    visual.data.drawnFrom !== null &&
    isDeepStrictEqual(value, before);

  return kept ? [] : checkDrawnVisual({ tables, visual: visual.data });
}

function challengeVisualProblems({ before, content, tables }: DataCheck): string[] {
  const beforeById = new Map(
    challengeNodes(before).map((node) => [field(node, "id"), field(node, "visual")]),
  );

  return challengeNodes(content).flatMap((node) =>
    visualProblems({
      before: beforeById.get(field(node, "id")),
      tables,
      value: field(node, "visual"),
    }),
  );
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

function drawnDataProblem(check: DataCheck & { kind: StepKind }): string | null {
  const { before, content, tables } = check;

  const problems = [
    ...(check.kind === "activity" ? activityProblems(check) : exploreProblems(check)),
    ...visualProblems({ before: field(before, "visual"), tables, value: field(content, "visual") }),
    ...(check.kind === "challenge" ? challengeVisualProblems(check) : []),
  ];

  return problems.length > 0 ? problems.join(" ") : null;
}

type ScreenContentEdit<TContent extends Json> = Omit<DataCheck, "content"> & {
  content: TContent;
  kind: StepKind;
  language?: string | null;
};

/** Validates the submitted content and derives fields the screen copies. */
export function prepareScreenContent(edit: ScreenContentEdit<Record<string, Json>>): {
  content: Record<string, Json>;
  problem: string | null;
};
export function prepareScreenContent(edit: ScreenContentEdit<Json>): {
  content: Json;
  problem: string | null;
};
export function prepareScreenContent(edit: ScreenContentEdit<Json>) {
  const tip = isJsonObject(edit.content)
    ? resolveExplanationTip({ ...edit, content: edit.content })
    : { content: edit.content };

  if ("problem" in tip) {
    return { content: edit.content, problem: tip.problem };
  }

  const { content } = tip;
  return { content, problem: screenContentProblem({ ...edit, content }) };
}

/** `language` is the lesson's language learned, which a language lesson's exercises are written in. */
export function screenContentProblem({
  before,
  content,
  kind,
  language,
  tables,
}: ScreenContentEdit<Json>): string | null {
  const parsed = safeParseStepContent(kind, content);

  if (!parsed.success) {
    return `content doesn't fit a ${kind} screen: ${describeContentIssues(parsed.error).join("; ")}`;
  }

  const credit = screenSourceCredit({ content, kind });

  if (credit) {
    return credit;
  }

  const dataProblem = drawnDataProblem({ before, content, kind, tables });

  if (dataProblem) {
    return dataProblem;
  }

  if (kind !== "activity") {
    return (
      romanizationProblem({ content, kind, language }) ??
      screenScriptProblem({ content, kind, language })
    );
  }

  const activity = validateActivity(parsed.data);

  if (!activity.ok) {
    return `content isn't a valid activity: ${activity.issues.map((issue) => issue.message).join("; ")}`;
  }

  return screenScriptProblem({ content, kind, language });
}
