import "server-only";
import { randomUUID } from "node:crypto";
import { rewriteLessonLine } from "@zoonk/ai/tasks/brands/rewrite-lesson-line";
import { db } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getCompanyEditor } from "../../companies/get-company-editor";
import { type BrandRefusal } from "../_utils/brand-actor";
import { settleHold } from "../billing/charges";
import { holdCompanyWork } from "../billing/hold-company-work";
import { MAX_LINE_REQUEST, MAX_LINE_TEXT, MAX_SCREEN_WORDS } from "./line-limits";

const REWRITE_MICROS = 3000;

const askSchema = z.strictObject({
  lessonId: uuidSchema(),
  /** The line as the person has it now, which can differ from what's published, or be new. */
  line: z.string().trim().min(1).max(MAX_LINE_TEXT),
  request: z.string().trim().min(1).max(MAX_LINE_REQUEST),
  role: z.enum(["rightAnswer", "text", "title", "wrongAnswer"]),
  /** Everything its screen says as they have it. */
  screen: z.string().max(MAX_SCREEN_WORDS),
});

export type LineAsk = z.infer<typeof askSchema>;

/**
 * Writes one line of a lesson again the way someone on the team asked. It comes back as a draft for
 * them to read and change: nothing is saved. `unfit` when they asked for something that isn't about
 * the line. The company pays, so a full limit refuses it.
 */
export async function suggestLine({
  ask,
  organizationId,
}: {
  ask: unknown;
  organizationId?: string;
}): Promise<
  | BrandRefusal
  | { status: "invalid" | "limitReached" | "subscriptionNeeded" | "unfit" }
  | { status: "ready"; text: string }
> {
  const editor = await getCompanyEditor({ needsPlan: true, organizationId, role: "member" });

  if (editor.status !== "ready") {
    return editor;
  }

  const parsed = askSchema.safeParse(ask);

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const { lessonId, ...line } = parsed.data;

  const lesson = await db.query.lessons.findFirst({
    columns: { language: true, title: true },
    where: { id: lessonId, organizationId: editor.organizationId, ownerId: { isNull: true } },
  });

  if (!lesson) {
    return { status: "notFound" };
  }

  const work = await holdCompanyWork({
    costMicros: REWRITE_MICROS,
    id: `line:${randomUUID()}`,
    lessonId,
    organizationId: editor.organizationId,
  });

  if (work.status !== "held") {
    return { status: work.status === "full" ? "limitReached" : "subscriptionNeeded" };
  }

  const { holdId } = work;

  // A lesson can be the team's alone, so nothing here goes to a provider that trains on it.
  const { data } = await rewriteLessonLine({
    ...line,
    analytics: { contentScope: "personal", distinctId: editor.userId, holdId },
    language: lesson.language,
    lesson: lesson.title,
  }).catch(async (error: unknown) => {
    await settleHold(holdId);
    throw error;
  });

  // An answer that it can't be done was had too.
  await settleHold(holdId, { isMade: true });

  return data.fits ? { status: "ready", text: data.text } : { status: "unfit" };
}
