import "server-only";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import { type TranslateExamWordsParams } from "@zoonk/ai/tasks/research/translate-exam-words";
import { isUnusableOutput } from "@zoonk/ai/unusable-output";
import { db, foundRow, matching, sql, tables } from "@zoonk/db";
import { SUPPORTED_LOCALES, getContentLocale } from "@zoonk/utils/locale";
import { revalidateCourseContent } from "../../../cache/revalidate-course-content";
import {
  getExamBlueprintCacheTag,
  getGoalsCacheTag,
  getLearnerModelCacheTag,
} from "../../../cache/tags";
import { formatExamName } from "../../../exams/exam-name";
import { readTestedLanguage } from "../blueprint-language";
import { type ExamWord, type ExamWordKind } from "./exam-text";
import { finishFailedExamWording, withExamWordingClaim } from "./exam-wording-claim";
import {
  type ExamLanguage,
  FAILURE_WINDOW_MS,
  type WordingState,
  loadMissing,
  owesOnlyPartNames,
  recentlyFailed,
  wordingInput,
} from "./exam-wording-input";
import { type ExamWords } from "./exam-words";
import { saveExamWords } from "./exam-words-store";
import { toWrittenPartText } from "./written-part-word";

/** Names other texts are built from, so they're worded first and the rest agree with them. */
const NAME_KINDS: ReadonlySet<ExamWordKind> = new Set([
  "examName",
  "role",
  "subject",
  "shortName",
  "group",
  "choiceGroup",
  "section",
  "writtenPart",
  "session",
  "part",
  "scale",
]);

/** The languages the exam already has words in, which a new reading of it must keep whole. */
export async function listExamWordLanguages(examBlueprintId: string): Promise<string[]> {
  const rows = await db.query.examBlueprintWords.findMany({
    columns: { language: true },
    where: { examBlueprintId, registered: true, wordingDue: false },
  });

  return rows.map((row) => row.language);
}

type WordingRequest = ExamLanguage & {
  analytics?: TranslateExamWordsParams["analytics"];
  partNamesCanWait?: boolean;
  serviceTier?: ServiceTier;
};

function isReady(state: WordingState) {
  return state.registered && !state.wordingDue && state.missing.length === 0;
}

function checkRecentFailure(state: WordingState) {
  if (recentlyFailed(state)) {
    throw new Error("Exam wording is waiting for changed inputs or its next attempt.");
  }
}

function withSharedWordings({
  known,
  missing,
  written,
}: {
  known: ExamWords;
  missing: readonly ExamWord[];
  written: ExamWords;
}): ExamWords {
  const shared: ExamWords = Object.fromEntries(
    missing.flatMap(({ sameAs, text }) =>
      sameAs ? [[text, known[sameAs] ?? written[sameAs] ?? sameAs]] : [],
    ),
  );

  return { ...written, ...shared };
}

async function wordClaimedExam(request: WordingRequest, latest: WordingState, owner: string) {
  const { examBlueprintId, language, analytics, serviceTier } = request;
  const { blueprint, exam, list, missing, words } = latest;

  const known = list.flatMap(({ kind, text }) => {
    const translation = words[text];
    return NAME_KINDS.has(kind) && translation ? [{ text, translation }] : [];
  });

  if (missing.length > 0) {
    foundRow(
      await db
        .update(tables.examBlueprintWords)
        .set({ wordingFailedAt: null, wordingInput: wordingInput(latest) })
        .where(matching.examBlueprintWords({ examBlueprintId, language, wordingOwner: owner }))
        .returning({ id: tables.examBlueprintWords.id }),
    );
  }

  const unwritten = missing.filter(({ sameAs }) => !sameAs);

  const { translateExamWords } = await import("@zoonk/ai/tasks/research/translate-exam-words");

  const generated =
    unwritten.length > 0
      ? await translateExamWords({
          analytics: blueprint.ownerId ? { ...analytics, contentScope: "personal" } : analytics,
          exam: formatExamName(blueprint),
          known,
          language,
          lines: unwritten,
          noticeLanguage: `${blueprint.language}-${blueprint.country}`,
          serviceTier,
          testedLanguage: readTestedLanguage(exam.structure),
        })
      : null;

  const added = withSharedWordings({ known: words, missing, written: generated?.data.words ?? {} });

  await db.transaction(async (tx) => {
    await saveExamWords(tx, { exam, examBlueprintId, language, words: added });

    const current = await loadMissing({ examBlueprintId, language }, tx);

    const saved = await tx
      .update(tables.examBlueprintWords)
      .set({
        wordedAt: new Date(),
        wordingDue: Boolean(current?.missing.length),
        wordingFailedAt: null,
        wordingInput: null,
        wordingOwner: null,
      })
      .where(matching.examBlueprintWords({ examBlueprintId, language, wordingOwner: owner }));

    if (!saved.rowCount) {
      throw new Error("The exam wording claim changed before its words were saved.");
    }
  });
}

/** A POST and a workflow step take the same database claim before either calls the model. */
async function wordExam(
  { analytics, partNamesCanWait, serviceTier, ...request }: WordingRequest,
  owner: string,
): Promise<boolean> {
  const language = getContentLocale(request.language);

  if (!language) {
    throw new Error("Unsupported exam wording language");
  }

  const key = { ...request, language };
  const { examBlueprintId } = key;
  const initial = await loadMissing(key, db);

  if (!initial) {
    return false;
  }

  if (initial.owner !== owner && isReady(initial)) {
    return false;
  }

  if (owesOnlyPartNames(initial) && (partNamesCanWait || recentlyFailed(initial))) {
    return false;
  }

  checkRecentFailure(initial);

  if (!initial.registered) {
    await db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT id FROM exam_blueprints WHERE id=${examBlueprintId}::uuid FOR SHARE`,
      );

      await tx
        .insert(tables.examBlueprintWords)
        .values({ examBlueprintId, language })
        .onConflictDoUpdate({
          set: { registered: true },
          target: [tables.examBlueprintWords.examBlueprintId, tables.examBlueprintWords.language],
        });
    });
  }

  const wrote = await withExamWordingClaim({ examBlueprintId, language }, owner, async () => {
    const latest = await loadMissing(key, db);

    if (!latest || isReady(latest)) {
      return false;
    }

    checkRecentFailure(latest);
    await wordClaimedExam({ ...key, analytics, serviceTier }, latest, owner);
    return true;
  });

  if (!wrote) {
    return false;
  }

  const goals = await db.query.goals.findMany({
    columns: { language: true, userId: true },
    where: { examBlueprintId },
  });

  revalidateCourseContent([
    getExamBlueprintCacheTag(examBlueprintId),
    ...goals
      .filter((goal) => getContentLocale(goal.language) === language)
      .flatMap(({ userId }) => [getGoalsCacheTag(userId), getLearnerModelCacheTag(userId)]),
  ]);

  return true;
}

export async function attemptExamWording(
  request: WordingRequest | { goalId: string; userId?: string },
  owner: string,
) {
  if ("goalId" in request) {
    const goal = await db.query.goals.findFirst({
      columns: { examBlueprintId: true, language: true },
      where: {
        id: request.goalId,
        ...(request.userId !== undefined && { userId: request.userId }),
      },
    });

    return goal?.examBlueprintId
      ? wordExam({ ...goal, examBlueprintId: goal.examBlueprintId, partNamesCanWait: true }, owner)
      : false;
  }

  return wordExam(request, owner);
}

/** Interactive submissions have no workflow retry boundary. */
export async function ensureGoalExamWords(goal: {
  examBlueprintId: string | null;
  language: string;
}) {
  if (!goal.examBlueprintId) {
    return false;
  }

  const owner = crypto.randomUUID();

  try {
    return await wordExam(
      { examBlueprintId: goal.examBlueprintId, language: goal.language, partNamesCanWait: true },
      owner,
    );
  } catch (error) {
    await finishFailedExamWording(owner, isUnusableOutput(error));
    throw error;
  }
}

/** Includes goals linked by a previous release after the migration registered existing goals. */
async function listOwedPage(after: string | null) {
  return db
    .execute<{ examBlueprintId: string; language: string; recentFailure: boolean }>(sql`
    WITH pending AS (
      SELECT DISTINCT b.id, lower(split_part(replace(g.language,'_','-'),'-',1)) AS language,
        coalesce(w.wording_failed_at > ${new Date(Date.now() - FAILURE_WINDOW_MS)},false) AS "recentFailure"
      FROM goals g JOIN exam_blueprints b ON b.id=g.exam_blueprint_id
      LEFT JOIN exam_blueprint_words w ON w.exam_blueprint_id=b.id AND w.language=lower(split_part(replace(g.language,'_','-'),'-',1))
      WHERE (EXISTS (
          SELECT 1 FROM jsonb_path_query(b.structure,'$.mock.sections[*] ? (@.kind == "written")') part
          JOIN jsonb_path_query(b.structure,'$.mock.sections[*] ? (@.kind == "objective")') paper
            ON lower(btrim(regexp_replace(normalize(paper->>'name'),'\\s+',' ','g')))=lower(btrim(regexp_replace(normalize(part->>'name'),'\\s+',' ','g')))
              AND paper->'day'=part->'day'
          WHERE btrim(part->>'name')<>'' AND NOT coalesce(w.words ? (part->>'name' || ${toWrittenPartText("")}::text),false)
        ) OR (lower(split_part(replace(g.language,'_','-'),'-',1)) <> lower(split_part(replace(b.language,'_','-'),'-',1))
        AND (w.worded_at IS NULL OR w.wording_due OR NOT w.registered
        OR EXISTS (SELECT 1 FROM source_change_notices n WHERE n.exam_blueprint_id=b.id AND n.message<>'' AND NOT (w.words ? n.message))
        OR EXISTS (SELECT 1 FROM target_cutoffs c WHERE c.exam_blueprint_id=b.id AND c.status='found'
          AND EXISTS (SELECT 1 FROM unnest(ARRAY[c.edition,c.quota,c.source_title]) caption WHERE caption<>'' AND NOT (w.words ? caption)))
        OR EXISTS (SELECT 1 FROM exam_course_weights c WHERE c.exam_blueprint_id=b.id AND c.status='found'
          AND EXISTS (SELECT 1 FROM unnest(ARRAY[c.edition,c.source_title]) caption WHERE caption<>'' AND NOT (w.words ? caption)))
        OR EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(b.edition->'dates')='array' THEN b.edition->'dates' ELSE '[]' END) d
          JOIN sources s ON s.id::text=d #>> '{citation,sourceId}' WHERE s.visibility='public' AND s.title<>'' AND NOT (w.words ? s.title))
      )))
        AND lower(split_part(replace(g.language,'_','-'),'-',1)) = ANY(${sql.param([...SUPPORTED_LOCALES])}::text[])
        AND (${after}::uuid IS NULL OR b.id > ${after}::uuid)
    )
    SELECT id AS "examBlueprintId", language, "recentFailure" FROM pending
    WHERE id IN (SELECT DISTINCT id FROM pending ORDER BY id LIMIT 50)
    ORDER BY id, language
  `)
    .then(({ rows }) => rows);
}

export async function listOwedExamWords(
  after: string | null,
): Promise<{ examBlueprintId: string; language: string }[]> {
  let cursor = after;

  do {
    // oxlint-disable-next-line no-await-in-loop -- A full page of suppressed pairs must not hide later exams.
    const page = await listOwedPage(cursor);
    // oxlint-disable-next-line no-await-in-loop -- Only recent failures need their current inputs compared.
    const candidates = await Promise.all(
      page.map(async ({ recentFailure, ...pair }) => {
        if (!recentFailure) {
          return pair;
        }

        const state = await loadMissing(pair, db);
        return state && !recentlyFailed(state) ? pair : null;
      }),
    );

    const owed = candidates.filter((pair) => pair !== null);

    if (owed.length > 0) {
      return owed;
    }

    cursor = page.at(-1)?.examBlueprintId ?? null;
  } while (cursor);

  return [];
}
