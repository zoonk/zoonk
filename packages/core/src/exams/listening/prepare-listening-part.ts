import "server-only";
import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import { db, matching, tables } from "@zoonk/db";
import { type ItemSetToStore, type WrittenSetItem } from "../../library/items/create-item-set";
import { writeExamListeningSet } from "../../library/listening/write-exam-listening-set";
import { type ListeningExam, loadListeningExam } from "./listening-exam";
import { type ListeningPart } from "./listening-parts";
import { loadListeningSkills } from "./listening-skills";
import { MAX_SETS_PER_PART, getPartSetsFilter, pickListeningSets } from "./pick-listening-sets";

type PartInput = { heldFor?: "mock" | "test" | null; exam: ListeningExam; part: ListeningPart };

export type PartsToPrepare = { exam: ListeningExam; parts: ListeningPart[] };

function getFilter({ exam, part, heldFor }: PartInput) {
  return getPartSetsFilter({
    examBlueprintId: exam.blueprintId,
    heldFor,
    language: exam.language,
    scriptLanguage: exam.scriptLanguage,
    task: part.task,
  });
}

export async function findUnvoicedPartSet(input: PartInput): Promise<string | null> {
  const set = await db.query.itemSets.findFirst({
    columns: { id: true },
    orderBy: { createdAt: "asc" },
    where: { ...getFilter(input), mediaAssetId: { isNull: true } },
  });

  return set?.id ?? null;
}

/** Internal workflow bridge for shared content; callers must supply a trusted exam. */
export async function writePartSet({
  analytics,
  heldFor = null,
  exam,
  part,
  serviceTier,
}: PartInput & { analytics?: AiGenerationContext; serviceTier?: ServiceTier }): Promise<
  ItemSetToStore<WrittenSetItem> | "flawed" | null
> {
  const [stored, skills] = await Promise.all([
    db.$count(tables.itemSets, matching.itemSets(getFilter({ exam, heldFor, part }))),
    loadListeningSkills({
      examBlueprintId: exam.blueprintId,
      language: exam.language,
      sectionName: part.sectionName,
    }),
  ]);

  if (!heldFor && stored >= MAX_SETS_PER_PART) {
    return null;
  }

  const set = await writeExamListeningSet({
    analytics,
    exam: { blueprintId: exam.blueprintId, name: exam.name },
    language: exam.language,
    part,
    scriptLanguage: exam.scriptLanguage,
    serviceTier,
    skills,
  });

  return !set || set === "flawed"
    ? set
    : { ...set, ...(heldFor && { minItems: part.count }), heldFor };
}

async function listUnvoicedParts(exam: ListeningExam): Promise<ListeningPart[]> {
  const voiced = await Promise.all(
    exam.parts.map((part) =>
      db.$count(
        tables.itemSets,
        matching.itemSets({ ...getFilter({ exam, part }), mediaAssetId: { isNotNull: true } }),
      ),
    ),
  );

  return exam.parts.filter((_, index) => voiced[index] === 0);
}

/** Internal: the caller must derive an optional `userId` from the authenticated session. */
export async function listListeningPartsToPrepare({
  goalId,
  userId,
}: {
  goalId: string;
  userId?: string;
}): Promise<PartsToPrepare | null> {
  const exam = await loadListeningExam(goalId, undefined, "store");

  if (!exam) {
    return null;
  }

  if (!userId) {
    return { exam, parts: await listUnvoicedParts(exam) };
  }

  const picks = await pickListeningSets({
    examBlueprintId: exam.blueprintId,
    language: exam.language,
    parts: exam.parts,
    scriptLanguage: exam.scriptLanguage,
    userId,
  });

  return { exam, parts: picks.filter((pick) => pick.needsSet).map((pick) => pick.part) };
}
