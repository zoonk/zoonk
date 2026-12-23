import "server-only";
import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { toJson } from "../../content-fixes/_utils/resolved-change";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { getBrandEditor } from "../_utils/brand-actor";
import { readScreenTexts } from "../changes/_utils/screen-lines";
import { type PublishAnswer, toPublishAnswer } from "../changes/publish-answer";
import { publishBrandChanges } from "../changes/publish-brand-changes";
import { replaceText } from "./_utils/screen-edits";
import { MAX_LINE_TEXT } from "./line-limits";

const MAX_EDITS = 100;
const MAX_DEPTH = 12;
const MAX_KEY = 60;

const lessonEditsSchema = z.strictObject({
  edits: z
    .array(
      z.strictObject({
        path: z.array(z.string().max(MAX_KEY)).min(1).max(MAX_DEPTH),
        screenId: uuidSchema(),
        text: z.string().trim().min(1).max(MAX_LINE_TEXT),
        /** What the person saw there, so nothing newer is written over. */
        was: z.string().max(MAX_LINE_TEXT),
      }),
    )
    .min(1)
    .max(MAX_EDITS),
  lessonId: uuidSchema(),
});

export type LessonEdits = z.infer<typeof lessonEditsSchema>;

type Edit = LessonEdits["edits"][number];

function applyEdits(content: unknown, edits: readonly Edit[]): unknown {
  return edits.reduce((current: unknown, { path, text, was }) => {
    const shown = readScreenTexts(current).find(
      (entry) => entry.path.join("\n") === path.join("\n"),
    );

    return shown?.text === was ? replaceText(current, path, text) : null;
  }, content);
}

/**
 * Publishes what a person rewrote in a lesson, all of it or nothing. `changed` when a screen no
 * longer says what they saw. It's recorded as one change, which anyone on the team can undo.
 */
export async function publishLessonEdits({
  input,
  organizationId,
}: {
  input: unknown;
  organizationId?: string;
}): Promise<PublishAnswer> {
  const editor = await getBrandEditor({ organizationId, role: "member" });

  if (editor.status !== "ready") {
    return editor;
  }

  const parsed = lessonEditsSchema.safeParse(input);

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const { edits, lessonId } = parsed.data;

  const screens = await prisma.step.findMany({
    where: {
      ...CURRENT_STEPS,
      id: { in: edits.map((edit) => edit.screenId) },
      lesson: { id: lessonId, organizationId: editor.organizationId, ownerId: null },
    },
  });

  const rewritten = screens.map(({ content, id }) => ({
    content: applyEdits(
      content,
      edits.filter((edit) => edit.screenId === id),
    ),
    id,
  }));

  if (
    new Set(edits.map((edit) => edit.screenId)).size !== screens.length ||
    rewritten.some(({ content }) => content === null)
  ) {
    return { status: "changed" };
  }

  const result = await publishBrandChanges({
    input: {
      fixes: [
        { changes: rewritten.map(({ content, id }) => ({ id, model: "Step", set: { content } })) },
      ],
    },
    organizationId,
    // The lines above were checked against this, so nothing saved since is written over.
    seen: screens.map(({ content, id }) => ({ field: "content", id, value: toJson(content) })),
  });

  return toPublishAnswer(result);
}
