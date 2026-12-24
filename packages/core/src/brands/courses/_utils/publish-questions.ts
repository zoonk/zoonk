import { type Item, and, countRows, jsonAt, or, prisma } from "@zoonk/db";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { toOriginId } from "../../../content-fixes/_utils/origin-id";
import { toJson } from "../../../content-fixes/_utils/resolved-change";
import { contentFixChangesSchema } from "../../../content-fixes/contract";
import { checkItemContent } from "../../../content-fixes/handlers/item-content-rules";
import { COMPANY_WRITER } from "../../../library/courses/whole-course";
import { type SentDraft } from "../lesson-draft-contract";
import { isSameContent, mergeContent } from "../merge-content";
import { type SeenAnswer, areAnswersSame } from "../seen-screen";
import { practicedWith } from "./practice-questions";
import { NOTHING, type Part } from "./publish-part";
import { type AnswerChange, toAnswerPart, toSeenAnswers } from "./publish-saved-answers";

type SentQuestion = SentDraft["questions"][number];

/** What a question someone added said as it was sent, when their press went live unheard. */
async function readAdded(organizationId: string, keys: readonly string[]) {
  const fixes =
    keys.length > 0
      ? await prisma.orm.public.ContentFix.where({
          organizationId,
          status: "applied",
          unit: "item",
        })
          .where((fix, tools) =>
            or(
              fix.unitId.in(keys),
              ...keys.map((key) =>
                jsonAt(tools, fix.changes).contains([{ op: "create", row: { originId: key } }]),
              ),
            ),
          )
          .orderBy((fix) => fix.id.asc())
          .select("changes")
          .all()
      : [];

  return new Map(
    fixes
      .flatMap((fix) => contentFixChangesSchema.parse(fix.changes))
      .flatMap((change) =>
        change.model === "Item" && change.op === "create"
          ? [[change.row.originId ?? change.id, change.row.content] as const]
          : [],
      ),
  );
}

type Practiced = Item & { answerExplanations: { explanation: string; normalizedAnswer: string }[] };

/** The questions practice asks about the lesson that a draft names, by what each goes by. */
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
  findQuestion: (key: string) => Practiced | undefined;
}> {
  const keys = questions.flatMap((question) => ("key" in question ? [question.key] : []));

  const named = [
    ...keys,
    ...questions.flatMap((question) => ("id" in question ? [question.id] : [])),
    ...answers.map(({ placeId }) => placeId),
  ];

  const items =
    named.length > 0
      ? await prisma.orm.public.Item.where(practicedWith({ organizationId, skillIds }))
          .where((row) =>
            and(
              or(and(row.id.in(named), row.originId.isNull()), row.originId.in(named)),
              row.retiredAt.isNull(),
            ),
          )
          .include("answerExplanations", (answerExplanations) =>
            answerExplanations
              .where({ model: COMPANY_WRITER })
              .orderBy((answerExplanation) => answerExplanation.id.asc()),
          )
          .all()
      : [];

  const asked = new Map(items.map((item) => [toOriginId(item), item]));

  return {
    added: await readAdded(
      organizationId,
      keys.filter((key) => asked.has(key)),
    ),
    findQuestion: (key) => asked.get(key),
  };
}

type Practice = Awaited<ReturnType<typeof readPracticed>>;

async function isTaken(id: string): Promise<boolean> {
  return (await countRows(prisma.orm.public.Item.where({ id }))) > 0;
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
  // One that's gone comes back as another question, under the name it had.
  const change = (await isTaken(key))
    ? { create: { content, lessonId, originId: key } }
    : { create: { content, lessonId }, id: key };

  return { ...NOTHING, fixes: [{ changes: [{ ...change, model: "Item" }] }] };
}

function toDeleted(
  { id, was }: Extract<SentQuestion, { isDeleted: true }>,
  item: Practiced | undefined,
): Part {
  // It's gone, as they want it.
  if (!item) {
    return NOTHING;
  }

  const answers: SeenAnswer[] = item.answerExplanations.map(
    ({ explanation, normalizedAnswer }) => ({
      asked: { kind: "answer", words: normalizedAnswer },
      text: explanation,
    }),
  );

  const isAsSeen =
    isJsonObject(item.content) &&
    isSameContent(item.content, was.content) &&
    areAnswersSame(answers, was.answers);

  return isAsSeen
    ? {
        fixes: [{ changes: [{ id: item.id, model: "Item", retire: true }] }],
        kept: [],
        seen: [
          { field: "content", id: item.id, value: toJson(item.content) },
          { field: "answers", id: item.id, value: toJson(answers) },
        ],
      }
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
    asked.kind === "answer" ? [{ after: text, answer: asked.words }] : [],
  );

  const replace = { content, ...(written.length > 0 && { answers: written }) };

  return {
    fixes: [{ changes: [{ id: item.id, model: "Item", replace }] }],
    kept: [],
    seen: [...seen, ...toSeenAnswers(onIt)],
  };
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
