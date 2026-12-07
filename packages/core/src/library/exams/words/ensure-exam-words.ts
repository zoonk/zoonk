import "server-only";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import {
  type TranslateExamWordsParams,
  translateExamWords,
} from "@zoonk/ai/tasks/research/translate-exam-words";
import { type TransactionClient, prisma } from "@zoonk/db";
import { SUPPORTED_LOCALES, getContentLocale } from "@zoonk/utils/locale";
import { revalidateCacheTags } from "../../../cache/revalidate-cache-tags";
import {
  getExamBlueprintCacheTag,
  getGoalsCacheTag,
  getLearnerModelCacheTag,
} from "../../../cache/tags";
import { formatExamName } from "../../../exams/exam-name";
import { writePlanInputs } from "../../_utils/plan-input-write";
import { readTestedLanguage } from "../blueprint-language";
import { dateSourceWords } from "./exam-publication";
import { type ExamText, type ExamWordKind } from "./exam-text";
import { withExamWordingClaim } from "./exam-wording-claim";
import { listExamWords, missingExamWords, needsExamWords, toExamWords } from "./exam-words";
import { saveExamWords } from "./exam-words-store";
import { toExamText } from "./learner-exam";

/** Names other texts are built from, so they're worded first and the rest agree with them. */
const NAME_KINDS: ReadonlySet<ExamWordKind> = new Set([
  "examName",
  "role",
  "subject",
  "shortName",
  "group",
  "choiceGroup",
  "section",
  "session",
  "part",
  "scale",
]);

type ExamLanguage = { examBlueprintId: string; incoming?: ExamText; language: string };

async function loadMissing(
  { examBlueprintId, incoming, language }: ExamLanguage,
  db: TransactionClient,
) {
  const blueprint = await db.examBlueprint.findUnique({ where: { id: examBlueprintId } });

  if (!blueprint || !needsExamWords({ blueprintLanguage: blueprint.language, language })) {
    return null;
  }

  const official = incoming ?? toExamText(blueprint);

  const [sources, notices, cutoffs, weights, row] = await Promise.all([
    dateSourceWords(db, official),
    db.sourceChangeNotice.findMany({ select: { message: true }, where: { examBlueprintId } }),
    db.targetCutoff.findMany({
      select: { edition: true, quota: true, sourceTitle: true },
      where: { examBlueprintId, status: "found" },
    }),
    db.examCourseWeights.findMany({
      select: { edition: true, sourceTitle: true },
      where: { examBlueprintId, status: "found" },
    }),
    db.examBlueprintWords.findUnique({
      select: { registered: true, wordedAt: true, wordingDue: true, words: true },
      where: { blueprintLanguage: { examBlueprintId, language } },
    }),
  ]);

  const exam: ExamText = {
    ...official,
    captions: [
      ...(official.captions ?? []),
      ...(incoming ? listExamWords(toExamText(blueprint)) : []),
      ...sources,
      ...notices.map(({ message }) => ({ kind: "changeNotice" as const, text: message })),
      ...weights.flatMap(({ edition, sourceTitle }) =>
        [edition, sourceTitle].flatMap((text) =>
          text ? [{ kind: "cutoffCaption" as const, text }] : [],
        ),
      ),
      ...cutoffs.flatMap(({ edition, quota, sourceTitle }) =>
        [edition, quota, sourceTitle].flatMap((caption) =>
          caption ? [{ kind: "cutoffCaption" as const, text: caption }] : [],
        ),
      ),
    ],
  };

  const list = listExamWords(exam);

  const words = toExamWords(row?.words);

  return {
    blueprint,
    exam,
    list,
    missing: missingExamWords({ list, words }),
    registered: row?.registered ?? false,
    wordingDue: !row?.wordedAt || row.wordingDue || row.wordedAt < blueprint.updatedAt,
    words,
  };
}

/** The languages the exam already has words in, which a new reading of it must keep whole. */
export async function listExamWordLanguages(examBlueprintId: string): Promise<string[]> {
  const rows = await prisma.examBlueprintWords.findMany({
    select: { language: true },
    where: { examBlueprintId, registered: true, wordingDue: false },
  });

  return rows.map((row) => row.language);
}

type WordingRequest = ExamLanguage & {
  analytics?: TranslateExamWordsParams["analytics"];
  serviceTier?: ServiceTier;
};

type WordingState = NonNullable<Awaited<ReturnType<typeof loadMissing>>>;

function isReady(state: WordingState) {
  return state.registered && !state.wordingDue && state.missing.length === 0;
}

async function wordClaimedExam(request: WordingRequest, latest: WordingState, owner: string) {
  const { examBlueprintId, language, analytics, serviceTier } = request;
  const { blueprint, exam, list, missing, words } = latest;

  const known = list.flatMap(({ kind, text }) => {
    const translation = words[text];
    return NAME_KINDS.has(kind) && translation ? [{ text, translation }] : [];
  });

  const generated =
    missing.length > 0
      ? await translateExamWords({
          analytics: blueprint.ownerId ? { ...analytics, contentScope: "personal" } : analytics,
          exam: formatExamName(blueprint),
          known,
          language,
          lines: missing,
          serviceTier,
          testedLanguage: readTestedLanguage(exam.structure),
        })
      : null;

  await writePlanInputs(async (tx) => {
    await saveExamWords(tx, {
      exam,
      examBlueprintId,
      language,
      words: generated?.data.words ?? {},
    });

    const current = await loadMissing({ examBlueprintId, language }, tx);

    const saved = await tx.examBlueprintWords.updateMany({
      data: {
        wordedAt: new Date(),
        wordingDue: Boolean(current?.missing.length),
        wordingOwner: null,
      },
      where: { examBlueprintId, language, wordingOwner: owner },
    });

    if (!saved.count) {
      throw new Error("The exam wording claim changed before its words were saved.");
    }
  });
}

/** A POST and a workflow step take the same database claim before either calls the model. */
export async function ensureStoredExamWords({
  analytics,
  serviceTier,
  ...request
}: WordingRequest): Promise<boolean> {
  const language = getContentLocale(request.language);

  if (!language) {
    throw new Error("Unsupported exam wording language");
  }

  const key = { ...request, language };
  const { examBlueprintId } = key;
  const initial = await loadMissing(key, prisma);

  if (!initial) {
    return false;
  }

  if (isReady(initial)) {
    return false;
  }

  if (!initial.registered) {
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM exam_blueprints WHERE id=${examBlueprintId}::uuid FOR SHARE`;

      await tx.examBlueprintWords.upsert({
        create: { examBlueprintId, language },
        update: { registered: true },
        where: { blueprintLanguage: { examBlueprintId, language } },
      });
    });
  }

  const wrote = await withExamWordingClaim({ examBlueprintId, language }, async (owner) => {
    const latest = await loadMissing(key, prisma);

    if (!latest || isReady(latest)) {
      return false;
    }

    await wordClaimedExam({ ...key, analytics, serviceTier }, latest, owner);
    return true;
  });

  if (!wrote) {
    return false;
  }

  const goals = await prisma.goal.findMany({
    select: { language: true, userId: true },
    where: { examBlueprintId },
  });

  revalidateCacheTags([
    getExamBlueprintCacheTag(examBlueprintId),
    ...goals
      .filter((goal) => getContentLocale(goal.language) === language)
      .flatMap(({ userId }) => [getGoalsCacheTag(userId), getLearnerModelCacheTag(userId)]),
  ]);

  return true;
}

export async function ensureGoalExamWords(goal: {
  examBlueprintId: string | null;
  language: string;
}) {
  if (!goal.examBlueprintId) {
    return false;
  }

  return ensureStoredExamWords({ examBlueprintId: goal.examBlueprintId, language: goal.language });
}

export async function ensureGoalExamWordsById(goalId: string, userId?: string) {
  const goal = await prisma.goal.findFirst({
    select: { examBlueprintId: true, language: true },
    where: { id: goalId, userId },
  });

  if (goal) {
    await ensureGoalExamWords(goal);
  }
}

/** Includes goals linked by a previous release after the migration registered existing goals. */
export async function listOwedExamWords(after: string | null) {
  return prisma.$queryRaw<{ examBlueprintId: string; language: string }[]>`
    WITH pending AS (
      SELECT DISTINCT b.id, lower(split_part(replace(g.language,'_','-'),'-',1)) AS language
      FROM goals g JOIN exam_blueprints b ON b.id=g.exam_blueprint_id
      LEFT JOIN exam_blueprint_words w ON w.exam_blueprint_id=b.id AND w.language=lower(split_part(replace(g.language,'_','-'),'-',1))
      WHERE (w.worded_at IS NULL OR w.wording_due OR NOT w.registered OR w.worded_at < b.updated_at
        OR EXISTS (SELECT 1 FROM source_change_notices n WHERE n.exam_blueprint_id=b.id AND n.message<>'' AND NOT (w.words ? n.message))
        OR EXISTS (SELECT 1 FROM target_cutoffs c WHERE c.exam_blueprint_id=b.id AND c.status='found'
          AND EXISTS (SELECT 1 FROM unnest(ARRAY[c.edition,c.quota,c.source_title]) caption WHERE caption<>'' AND NOT (w.words ? caption)))
        OR EXISTS (SELECT 1 FROM exam_course_weights c WHERE c.exam_blueprint_id=b.id AND c.status='found'
          AND EXISTS (SELECT 1 FROM unnest(ARRAY[c.edition,c.source_title]) caption WHERE caption<>'' AND NOT (w.words ? caption)))
        OR EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(b.edition->'dates')='array' THEN b.edition->'dates' ELSE '[]' END) d
          JOIN sources s ON s.id::text=d #>> '{citation,sourceId}' WHERE s.visibility='public' AND s.title<>'' AND NOT (w.words ? s.title))
      ) AND lower(split_part(replace(g.language,'_','-'),'-',1)) <> lower(split_part(replace(b.language,'_','-'),'-',1))
        AND lower(split_part(replace(g.language,'_','-'),'-',1)) = ANY(${[...SUPPORTED_LOCALES]}::text[])
        AND (${after}::uuid IS NULL OR b.id > ${after}::uuid)
    )
    SELECT id AS "examBlueprintId", language FROM pending
    WHERE id IN (SELECT DISTINCT id FROM pending ORDER BY id LIMIT 50)
    ORDER BY id, language
  `;
}
