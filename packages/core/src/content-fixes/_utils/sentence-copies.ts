import { type Filter, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { conversationLine } from "../../library/language/_utils/language-lesson-activities";
import { copySpokenSentence } from "../../library/language/_utils/language-lesson-steps";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { parseStepContent } from "../../library/steps/contract/step-contract";

export async function findSentenceCopies(db: TransactionClient, where: Filter<"steps">[]) {
  const sources =
    where.length === 0
      ? []
      : await db.query.steps.findMany({
          columns: {
            content: true,
            id: true,
            kind: true,
            lessonId: true,
            position: true,
            sentenceId: true,
          },
          orderBy: { id: "asc" },
          where: { OR: where, kind: { in: ["spokenAnswer", "reply"] }, ...CURRENT_STEPS },
        });

  const spoken = sources.filter((step) => step.kind === "spokenAnswer");
  const replies = sources.filter((step) => step.kind === "reply");

  if (replies.length === 0) {
    return { spoken, threads: [] };
  }

  const later = await db.query.steps.findMany({
    columns: { content: true, id: true, lessonId: true, position: true },
    where: {
      ...CURRENT_STEPS,
      OR: replies.map(({ lessonId, position }) => ({ lessonId, position: { gt: position } })),
      kind: "reply",
    },
  });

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

  const places = screens.flatMap(({ lessonId, sentenceId }) =>
    sentenceId ? [{ lessonId, sentenceId }] : [],
  );

  const links =
    places.length > 0
      ? await tx.query.lessonSentences.findMany({
          columns: { lessonId: true, sentenceId: true, translation: true },
          where: { OR: places },
          with: { sentence: { columns: { romanization: true, sentence: true } } },
        })
      : [];

  const linkOf = new Map(links.map((link) => [`${link.lessonId}:${link.sentenceId}`, link]));

  for (const screen of screens) {
    const link = linkOf.get(`${screen.lessonId}:${screen.sentenceId}`);

    if (link && isJsonObject(screen.content)) {
      const sentence = { ...link.sentence, translation: link.translation };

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

      foundRow(
        // oxlint-disable-next-line no-await-in-loop -- Each screen gets its own content, and an interactive transaction runs one statement at a time.
        await tx
          .update(tables.steps)
          .set({ content })
          .where(eq(tables.steps.id, screen.id))
          .returning({ id: tables.steps.id }),
      );
    }
  }
}
