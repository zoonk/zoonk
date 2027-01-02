import "server-only";
import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import { combineTaskProvenance } from "@zoonk/ai/provenance/combine-task-provenance";
import { type TaskProvenance } from "@zoonk/ai/provenance/task-provenance";
import { type CallWait, chooseServiceTier } from "@zoonk/ai/provider-options";
import { type ConfirmedDataTable } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { type DrawingRequest } from "@zoonk/ai/tasks/items/item-schemas";
import { type ItemSetDrawing, writeItemSet } from "@zoonk/ai/tasks/items/write-item-set";
import { type ItemSetTarget } from "../../lookahead/item-set-targets";
import { type ItemSetToStore, type WrittenSetItem } from "./create-item-set";
import { type ItemSources } from "./item-sources";
import { prepareWrittenItemSet } from "./prepare-item-set";

export type SetWrite = {
  analytics: AiGenerationContext;
  count: number;
  wait: CallWait;
  first: ItemSetTarget["skills"][number];
  goalId?: string;
  sources: ItemSources;
  tables: ConfirmedDataTable[];
  target: ItemSetTarget;
};

/** A drawn set's second call, which keeps the cost of the first call that asked for it. */
type SetDrawing = ItemSetDrawing & { asked: TaskProvenance };

/**
 * A first call returns a text or case set, or the drawing it asked for; with `drawing`, the set
 * written around that drawing.
 */
export async function draftItemSet({
  analytics,
  drawing,
  first,
  goalId,
  sources,
  tables,
  target,
  count,
  wait,
}: SetWrite & { drawing?: SetDrawing }): Promise<{
  prepared: ItemSetToStore<WrittenSetItem> | null;
  provenance: TaskProvenance;
  request: DrawingRequest | null;
}> {
  const { format, skills, usedTitles } = target;

  const { data, provenance } = await writeItemSet({
    analytics,
    country: first.country,
    data: tables,
    drawing: drawing && { family: drawing.family, reading: drawing.reading },
    examFormat: first.exam,
    format,
    heldFor: goalId ? "mock" : null,
    language: first.language,
    practitioner: first.audience === "practitioner",
    questionCount: count,
    serviceTier: chooseServiceTier({ wait }),
    skills: skills.map((skill) => ({
      description: skill.description,
      level: skill.level ?? "intermediate",
      name: skill.name,
      usedSituations: skill.usedSituations,
    })),
    sources: sources.text,
    targetLanguage: first.targetLanguage,
    unreadLaws: sources.unreadLaws,
    usedTitles,
  });

  const written = data.set;
  // The set's run is the call that wrote it; the call that asked for its drawing adds its cost.
  const stored = drawing ? combineTaskProvenance([provenance, drawing.asked]) : provenance;

  const prepared =
    written &&
    prepareWrittenItemSet({
      examBlueprintId: first.exam?.blueprintId ?? null,
      format,
      language: first.language,
      optionCount: format === "multipleChoice" ? (first.exam?.optionCount ?? null) : null,
      optionLanguage: first.targetLanguage,
      provenance: stored,
      skillIds: skills.map((skill) => skill.id),
      tables,
      written,
      writtenFrom: sources.source,
    });

  return { prepared, provenance, request: data.request };
}
