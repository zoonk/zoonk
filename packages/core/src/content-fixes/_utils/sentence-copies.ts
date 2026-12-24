import { type Filter, type TransactionClient, and, found, or, related, toJson } from "@zoonk/db";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { conversationLine } from "../../library/language/_utils/language-lesson-activities";
import { copySpokenSentence } from "../../library/language/_utils/language-lesson-steps";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { parseStepContent } from "../../library/steps/contract/step-contract";
import { anyOf } from "./any-of";

export async function findSentenceCopies(db: TransactionClient, where: Filter<"Step">[]) {
  const sources =
    where.length === 0
      ? []
      : await db.orm.public.Step.where(CURRENT_STEPS)
          .where((row) => row.kind.in(["spokenAnswer", "reply"]))
          .where(anyOf(where))
          .orderBy((row) => row.id.asc())
          .select("content", "id", "kind", "lessonId", "position", "sentenceId")
          .all();

  const spoken = sources.filter((step) => step.kind === "spokenAnswer");
  const replies = sources.filter((step) => step.kind === "reply");

  if (replies.length === 0) {
    return { spoken, threads: [] };
  }

  const later = await db.orm.public.Step.where(CURRENT_STEPS)
    .where({ kind: "reply" })
    .where((row) =>
      or(
        ...replies.map(({ lessonId, position }) =>
          and(row.lessonId.eq(lessonId), row.position.gt(position)),
        ),
      ),
    )
    .select("content", "id", "lessonId", "position")
    .all();

  const byLesson = Map.groupBy(later, (step) => step.lessonId);

  const threads = replies.flatMap(({ content, lessonId, position, sentenceId }) => {
    const { partner, thread } = parseStepContent("reply", content);

    return (byLesson.get(lessonId) ?? []).flatMap((step) => {
      const reply = parseStepContent("reply", step.content);

      return step.position > position &&
        reply.partner === partner &&
        reply.thread[thread.length]?.speaker === "you"
        ? [{ content: reply, id: step.id, index: thread.length, lessonId, sentenceId }]
        : [];
    });
  });

  return { spoken, threads };
}

function spokenPrompt({
  romanization: _romanization,
  translation: _translation,
  ...prompt
}: JsonObject) {
  return prompt;
}

export async function copySentences(
  tx: TransactionClient,
  copying: Awaited<ReturnType<typeof findSentenceCopies>>,
) {
  const screens = [...copying.spoken, ...copying.threads];

  if (screens.length === 0) {
    return;
  }

  const links = await tx.orm.public.LessonSentence.where((row) =>
    or(
      ...screens.flatMap(({ lessonId, sentenceId }) =>
        sentenceId ? [and(row.lessonId.eq(lessonId), row.sentenceId.eq(sentenceId))] : [],
      ),
    ),
  )
    .select("lessonId", "sentenceId", "translation")
    .include("sentence", (sentence) => sentence.select("romanization", "sentence"))
    .all();

  const linkOf = new Map(links.map((link) => [`${link.lessonId}:${link.sentenceId}`, link]));

  for (const screen of screens) {
    const link = linkOf.get(`${screen.lessonId}:${screen.sentenceId}`);

    if (link && isJsonObject(screen.content)) {
      const sentence = { ...related(link.sentence), translation: link.translation };

      const content =
        "index" in screen
          ? {
              ...screen.content,
              thread: screen.content.thread.with(
                screen.index,
                conversationLine({ ...sentence, speaker: "you", text: sentence.sentence }),
              ),
            }
          : { ...spokenPrompt(screen.content), ...copySpokenSentence(sentence) };

      // oxlint-disable-next-line no-await-in-loop -- Each screen gets its own content, and an interactive transaction runs one statement at a time.
      await found(
        tx.orm.public.Step.where({ id: screen.id }).updateAll({ content: toJson(content) }),
      );
    }
  }
}
