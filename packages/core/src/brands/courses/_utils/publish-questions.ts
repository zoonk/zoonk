import { type Item, prisma } from "@zoonk/db";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { toJson } from "../../../content-fixes/_utils/resolved-change";
import { contentFixChangesSchema } from "../../../content-fixes/contract";
import { checkItemContent } from "../../../content-fixes/handlers/item-content-rules";
import { COMPANY_WRITER } from "../../../library/courses/whole-course";
import { type SentDraft } from "../lesson-draft-contract";
import { isSameContent, mergeContent } from "../merge-content";
import { areAnswersSame } from "../seen-screen";
import { practicedWith } from "./practice-questions";
import { NOTHING, type Part } from "./publish-part";
import { type AnswerChange, toAnswerPart } from "./publish-saved-answers";

type SentQuestion = SentDraft["questions"][number];

/** Every question that took another's place since, by the first one's id, in order. */
async function followReplaced(
  organizationId: string,
  ids: readonly string[],
): Promise<Map<string, string[]>> {
  const fixes =
    ids.length > 0
      ? await prisma.contentFix.findMany({
          orderBy: { decidedAt: "asc" },
          where: { organizationId, status: "applied", unit: "item", unitId: { in: [...ids] } },
        })
      : [];

  const next = Map.groupBy(
    fixes
      .flatMap((fix) => contentFixChangesSchema.parse(fix.changes))
      .filter((change) => change.model === "Item" && change.op === "replace"),
    ({ id }) => id,
  );

  const replacements = [...next.values()].flat().map(({ replacementId }) => replacementId);

  if (replacements.length === 0) {
    return new Map();
  }

  const later = await followReplaced(organizationId, replacements);

  return new Map(
    [...next].map(([id, changes]) => [
      id,
      changes.flatMap(({ replacementId }) => [replacementId, ...(later.get(replacementId) ?? [])]),
    ]),
  );
}

/** What a question someone added said as it was sent, when their press went live unheard. */
async function readAdded(organizationId: string, ids: readonly string[]) {
  const fixes =
    ids.length > 0
      ? await prisma.contentFix.findMany({
          where: { organizationId, status: "applied", unit: "item", unitId: { in: [...ids] } },
        })
      : [];

  return new Map(
    fixes
      .flatMap((fix) => contentFixChangesSchema.parse(fix.changes))
      .flatMap((change) =>
        change.model === "Item" && change.op === "create"
          ? [[change.id, change.row.content] as const]
          : [],
      ),
  );
}

type Practiced = Item & { answerExplanations: { explanation: string; normalizedAnswer: string }[] };

/** The questions practice asks about the lesson that a draft names, by the id it knows each by. */
export async function readPracticed({
  draft: { answers, questions },
  organizationId,
  skillIds,
}: {
  draft: SentDraft;
  organizationId: string;
  skillIds: string[];
}): Promise<{
  added: Map<string, JsonObject>;
  findQuestion: (id: string) => Practiced | undefined;
}> {
  const keys = questions.flatMap((question) => ("key" in question ? [question.key] : []));

  const named = [
    ...keys,
    ...questions.flatMap((question) => ("id" in question ? [question.id] : [])),
    ...answers.map(({ placeId }) => placeId),
  ];

  const replaced = await followReplaced(organizationId, named);

  const items = await prisma.item.findMany({
    include: { answerExplanations: { where: { model: COMPANY_WRITER } } },
    where: {
      ...practicedWith({ organizationId, skillIds }),
      id: { in: [...named, ...[...replaced.values()].flat()] },
      retiredAt: null,
    },
  });

  // Taking a replacement back brings the one before it, so whichever is asked now is the one.
  const findQuestion = (id: string) => {
    const names = new Set([id, ...(replaced.get(id) ?? [])]);
    return items.find((item) => names.has(item.id));
  };

  return {
    added: await readAdded(
      organizationId,
      keys.filter((key) => findQuestion(key)),
    ),
    findQuestion,
  };
}

type Practice = Awaited<ReturnType<typeof readPracticed>>;

async function isTaken(id: string): Promise<boolean> {
  return (await prisma.item.count({ where: { id } })) > 0;
}

async function toNewQuestion({
  content,
  key,
  lessonId,
}: {
  content: JsonObject;
  key: string;
  lessonId: string;
}): Promise<Part> {
  // One they added before that's gone since comes back as another question.
  const id = (await isTaken(key)) ? undefined : key;

  return {
    ...NOTHING,
    fixes: [{ changes: [{ create: { content, lessonId }, ...(id && { id }), model: "Item" }] }],
  };
}

function toDeleted(
  { id, was }: Extract<SentQuestion, { isDeleted: true }>,
  item: Practiced | undefined,
): Part {
  // It's gone, as they want it.
  if (!item) {
    return NOTHING;
  }

  const answers = item.answerExplanations.map(({ explanation, normalizedAnswer }) => ({
    asked: { kind: "answer" as const, words: normalizedAnswer },
    text: explanation,
  }));

  const isAsSeen =
    isJsonObject(item.content) &&
    isSameContent(item.content, was.content) &&
    areAnswersSame(answers, was.answers);

  return isAsSeen
    ? { ...NOTHING, fixes: [{ changes: [{ id: item.id, model: "Item", retire: true }] }] }
    : { ...NOTHING, kept: [id] };
}

function toEdited({
  answers,
  item,
  mine,
  name,
  was,
}: {
  answers: readonly AnswerChange[];
  item: Practiced | undefined;
  mine: JsonObject;
  /** The id the draft knows it by. */
  name: string;
  was: JsonObject;
}): Part {
  const onIt = answers.filter(({ place }) => place.id === item?.id);
  const theirs = isJsonObject(item?.content) ? item.content : null;

  if (!item || !theirs) {
    return { ...NOTHING, kept: [name] };
  }

  const { conflicts, content } = mergeContent({ mine, theirs, was });
  const said = toAnswerPart(onIt);

  if (conflicts.length > 0 || isSameContent(content, theirs)) {
    return { ...said, kept: conflicts.length > 0 ? [name] : [] };
  }

  const seen = [{ field: "content", id: item.id, value: toJson(theirs) }];

  // New words keep the question and what people answered to it; a new answer key is a new question.
  const reworded = checkItemContent({
    byCompany: true,
    inPlace: true,
    item,
    sent: toJson(content),
  });

  if ("after" in reworded) {
    const change = { id: item.id, model: "Item", set: { content } };
    // First, since new words drop what a model of ours answered about the old ones.
    return {
      fixes: [...said.fixes, { changes: [change] }],
      kept: [],
      seen: [...seen, ...said.seen],
    };
  }

  // What they wrote for its answers is about the new words, so it goes on the new question.
  const written = onIt.flatMap(({ asked, text }) =>
    asked.kind === "answer" ? [{ answer: asked.words, explanation: text }] : [],
  );

  const replace = { content, ...(written.length > 0 && { answers: written }) };
  return { fixes: [{ changes: [{ id: item.id, model: "Item", replace }] }], kept: [], seen };
}

/**
 * What practice asks about the lesson, with what people read after a wrong answer: each question they
 * changed, added or deleted.
 */
export async function readQuestions({
  answers,
  draft: { lessonId, questions },
  practice,
}: {
  answers: readonly AnswerChange[];
  draft: SentDraft;
  practice: Practice;
}): Promise<Part[]> {
  const named = new Set(
    questions.flatMap((question) =>
      "isDeleted" in question
        ? []
        : (practice.findQuestion("id" in question ? question.id : question.key)?.id ?? []),
    ),
  );

  const parts = await Promise.all(
    questions.map(async (question): Promise<Part> => {
      if ("isDeleted" in question) {
        return toDeleted(question, practice.findQuestion(question.id));
      }

      const name = "id" in question ? question.id : question.key;
      const item = practice.findQuestion(name);

      if ("key" in question && !item) {
        return toNewQuestion({ content: question.content, key: question.key, lessonId });
      }

      const was = "was" in question ? question.was : (practice.added.get(name) ?? {});
      return toEdited({ answers, item, mine: question.content, name, was });
    }),
  );

  return [toAnswerPart(answers.filter(({ place }) => !named.has(place.id))), ...parts];
}
