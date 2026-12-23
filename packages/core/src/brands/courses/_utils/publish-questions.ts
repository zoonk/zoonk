import { prisma } from "@zoonk/db";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { toJson } from "../../../content-fixes/_utils/resolved-change";
import { checkItemContent } from "../../../content-fixes/handlers/item-content-rules";
import { type SentDraft } from "../lesson-draft-contract";
import { isSameContent, mergeContent } from "../merge-content";
import { practicedWith } from "./practice-questions";
import { NOTHING, type Part } from "./publish-part";

type SentQuestion = SentDraft["questions"][number];

function toNewQuestion({ content, lessonId }: { content: JsonObject; lessonId: string }): Part {
  return { ...NOTHING, fixes: [{ changes: [{ create: { content, lessonId }, model: "Item" }] }] };
}

/** What practice asks about the lesson: each question they changed, added or deleted. */
export async function readQuestions({
  draft: { lessonId, questions },
  organizationId,
  skillIds,
}: {
  draft: SentDraft;
  organizationId: string;
  skillIds: string[];
}): Promise<Part[]> {
  const ids = questions.flatMap((question) => ("id" in question ? [question.id] : []));

  const items = await prisma.item.findMany({
    where: { ...practicedWith({ organizationId, skillIds }), id: { in: ids }, retiredAt: null },
  });

  return questions.map((question: SentQuestion): Part => {
    if (!("id" in question)) {
      return toNewQuestion({ content: question.content, lessonId });
    }

    const { id, was } = question;
    const item = items.find((row) => row.id === id);
    const theirs = isJsonObject(item?.content) ? item.content : null;

    if (!item || !theirs) {
      return { ...NOTHING, kept: [id] };
    }

    if ("isDeleted" in question) {
      return isSameContent(theirs, was)
        ? { ...NOTHING, fixes: [{ changes: [{ id, model: "Item", retire: true }] }] }
        : { ...NOTHING, kept: [id] };
    }

    const { conflicts, content } = mergeContent({ mine: question.content, theirs, was });

    if (conflicts.length > 0) {
      return { ...NOTHING, kept: [id] };
    }

    // New words keep the question and what people answered to it; a new answer key is a new question.
    const reworded = checkItemContent({
      byCompany: true,
      inPlace: true,
      item,
      sent: toJson(content),
    });

    return {
      fixes: [
        {
          changes: [
            "after" in reworded
              ? { id, model: "Item", set: { content } }
              : { id, model: "Item", replace: { content } },
          ],
        },
      ],
      kept: [],
      seen: [{ field: "content", id, value: toJson(theirs) }],
    };
  });
}
