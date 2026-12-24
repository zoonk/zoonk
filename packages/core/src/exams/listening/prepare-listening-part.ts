import "server-only";
import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import { countRows, prisma } from "@zoonk/db";
import { type ItemSetToStore, type WrittenSetItem } from "../../library/items/create-item-set";
import { writeExamListeningSet } from "../../library/listening/write-exam-listening-set";
import { type ListeningExam, loadListeningExam } from "./listening-exam";
import { type ListeningPart } from "./listening-parts";
import { loadListeningSkills } from "./listening-skills";
import { MAX_SETS_PER_PART, getPartSetsFilter, pickListeningSets } from "./pick-listening-sets";

type PartInput = { mockOnly?: boolean; exam: ListeningExam; part: ListeningPart };

export type PartsToPrepare = { exam: ListeningExam; parts: ListeningPart[] };

function getFilter({ exam, part, mockOnly }: PartInput) {
  return getPartSetsFilter({
    examBlueprintId: exam.blueprintId,
    language: exam.language,
    mockOnly,
    scriptLanguage: exam.scriptLanguage,
    task: part.task,
  });
}

export async function findUnvoicedPartSet(input: PartInput): Promise<string | null> {
  const set = await prisma.orm.public.ItemSet.where(getFilter(input))
    .where({ mediaAssetId: null })
    .orderBy((row) => row.createdAt.asc())
    .select("id")
    .first();

  return set?.id ?? null;
}

/** Internal workflow bridge for shared content; callers must supply a trusted exam. */
export async function writePartSet({
  analytics,
  mockOnly = false,
  exam,
  part,
  serviceTier,
}: PartInput & { analytics?: AiGenerationContext; serviceTier?: ServiceTier }): Promise<
  ItemSetToStore<WrittenSetItem> | "flawed" | null
> {
  const [stored, skills] = await Promise.all([
    countRows(prisma.orm.public.ItemSet.where(getFilter({ exam, mockOnly, part }))),
    loadListeningSkills({
      examBlueprintId: exam.blueprintId,
      language: exam.language,
      sectionName: part.sectionName,
    }),
  ]);

  if (!mockOnly && stored >= MAX_SETS_PER_PART) {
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
    : { ...set, ...(mockOnly && { minItems: part.count }), mockOnly };
}

async function listUnvoicedParts(exam: ListeningExam): Promise<ListeningPart[]> {
  const voiced = await Promise.all(
    exam.parts.map((part) =>
      countRows(
        prisma.orm.public.ItemSet.where(getFilter({ exam, part })).where((row) =>
          row.mediaAssetId.isNotNull(),
        ),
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
