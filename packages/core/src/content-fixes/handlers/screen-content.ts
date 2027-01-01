import { isDeepStrictEqual } from "node:util";
import { lessonVisualSchema } from "@zoonk/ai/tasks/visuals/visual-schema";
import { type StepKind } from "@zoonk/db";
import { collectJsonStrings, isJsonObject } from "@zoonk/utils/json";
import {
  checkDrawnActivityData,
  getActivitySourceCredit,
} from "../../library/activities/activity-data";
import { validateActivity } from "../../library/activities/validate-activity";
import { drawingOfScreen } from "../../library/drawings/drawing-of-screens";
import { checkDrawnVisual } from "../../library/quality/_utils/drawn-visuals";
import { findUnboundSourceCredit } from "../../library/quality/_utils/source-credit";
import { type DataTables } from "../../library/quality/_utils/table-cells";
import { type SourceRead } from "../../library/sources/content-review-flags";
import {
  describeContentIssues,
  safeParseStepContent,
} from "../../library/steps/contract/step-contract";
import { type Json } from "../_utils/resolved-change";
import { resolveExplanationTip } from "./explanation-tip";
import { romanizationProblem, screenScriptProblem } from "./screen-language";

function field(content: unknown, key: string) {
  return isJsonObject(content) ? content[key] : undefined;
}

function drawnTableSources({
  content,
  tables: dataTables,
}: {
  content: unknown;
  tables: DataTables;
}) {
  return [
    field(content, "data"),
    field(field(content, "explore"), "data"),
    field(content, "visual"),
  ].flatMap((binding) => {
    const drawnFrom = field(binding, "drawnFrom");
    const sourceHash = field(drawnFrom, "sourceHash");
    const table = dataTables.find(({ id }) => id === field(drawnFrom, "table"));

    return table && typeof sourceHash === "string"
      ? [{ sourceHash, sourceId: table.sourceId }]
      : [];
  });
}

/**
 * What a screen reads once its content changes from `before` to
 * `after`: each table `after` draws from replaces every read of a table either one draws from,
 * read at its drawn version (any version, when the screen draws it at more than one), and its
 * other reads stay, in the order a lesson snapshot loads them. A screen with no reads is read from
 * its citation, so that read is kept once a table read joins it.
 */
export function redrawTableReads({
  after,
  before,
  citedSourceId,
  reads,
  tables: dataTables,
}: {
  after: unknown;
  before: unknown;
  citedSourceId: string | null;
  reads: readonly SourceRead[];
  tables: DataTables;
}): SourceRead[] {
  const drawn = Map.groupBy(
    drawnTableSources({ content: after, tables: dataTables }),
    (read) => read.sourceId,
  );

  const redrawn = new Set([
    ...drawnTableSources({ content: before, tables: dataTables }).map(({ sourceId }) => sourceId),
    ...drawn.keys(),
  ]);

  const cited =
    reads.length === 0 && drawn.size > 0 && citedSourceId
      ? [{ contentHash: null, sourceId: citedSourceId }]
      : reads;

  return [
    ...cited.filter(({ sourceId }) => !redrawn.has(sourceId)),
    ...[...drawn].map(([sourceId, versions]) => ({
      contentHash:
        new Set(versions.map((read) => read.sourceHash)).size === 1
          ? (versions[0]?.sourceHash ?? null)
          : null,
      sourceId,
    })),
  ].toSorted((a, b) => a.sourceId.localeCompare(b.sourceId));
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
  namesSources,
  tables: dataTables,
  value,
}: {
  before: unknown;
  namesSources: boolean;
  tables: DataTables;
  value: unknown;
}): string[] {
  const visual = lessonVisualSchema.safeParse(value);

  if (!visual.success || namesSources) {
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

  return kept ? [] : checkDrawnVisual({ tables: dataTables, visual: visual.data });
}

function activityProblems({ before, content, tables: dataTables }: DataCheck): string[] {
  const kept =
    isDeepStrictEqual(field(content, "data"), field(before, "data")) &&
    isDeepStrictEqual(field(content, "fields"), field(before, "fields"));

  return kept ? [] : checkDrawnActivityData({ content, tables: dataTables });
}

function exploreProblems({ before, content, tables: dataTables }: DataCheck): string[] {
  const explore = field(content, "explore");

  return isDeepStrictEqual(explore, field(before, "explore"))
    ? []
    : checkDrawnActivityData({ content: explore, tables: dataTables });
}

type DataCheck = {
  before?: Json;
  content: Json;
  /** Its charts credit a source in the writer's own words, not a confirmed table. */
  namesSources?: boolean;
  tables: DataTables;
};

function drawnDataProblem(check: DataCheck & { kind: StepKind }): string | null {
  const { before, content, namesSources = false, tables: dataTables } = check;

  const problems = [
    ...(check.kind === "activity" ? activityProblems(check) : exploreProblems(check)),
    ...visualProblems({
      before: field(before, "visual"),
      namesSources,
      tables: dataTables,
      value: field(content, "visual"),
    }),
  ];

  return problems.length > 0 ? problems.join(" ") : null;
}

type ScreenContentEdit<TContent extends Json> = Omit<DataCheck, "content"> & {
  content: TContent;
  kind: StepKind;
  language?: string | null;
};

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
  namesSources,
  tables: dataTables,
}: ScreenContentEdit<Json>): string | null {
  const parsed = safeParseStepContent(kind, content);

  if (!parsed.success) {
    return `content doesn't fit a ${kind} screen: ${describeContentIssues(parsed.error).join("; ")}`;
  }

  // Which places of it an answer is for can't be read in a proposal, so only what laid it out writes that.
  if (drawingOfScreen({ content }) && !isDeepStrictEqual(content, before)) {
    return "content.drawn: leave it out. A lesson taught on a drawing is made whole from its words, never screen by screen.";
  }

  const credit = screenSourceCredit({ content, kind });

  if (credit) {
    return credit;
  }

  const dataProblem = drawnDataProblem({ before, content, kind, namesSources, tables: dataTables });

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
