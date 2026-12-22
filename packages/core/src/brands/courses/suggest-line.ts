import "server-only";
import { randomUUID } from "node:crypto";
import {
  type RewriteLessonLineParams,
  rewriteLessonLine,
} from "@zoonk/ai/tasks/brands/rewrite-lesson-line";
import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { type BrandRefusal, getBrandEditor } from "../_utils/brand-actor";
import { holdCompanyWork } from "../billing/hold-company-work";
import { settleHold } from "../billing/holds";
import { type EditableText, readEditableTexts } from "./_utils/screen-edits";
import { MAX_LINE_REQUEST, MAX_LINE_TEXT } from "./line-limits";

const REWRITE_MICROS = 3000;
const MAX_DEPTH = 12;
const MAX_KEY = 60;

const askSchema = z.strictObject({
  lessonId: uuidSchema(),
  /** The line as the person has it now, which can already differ from what's published. */
  line: z.string().trim().min(1).max(MAX_LINE_TEXT),
  path: z.array(z.string().max(MAX_KEY)).min(1).max(MAX_DEPTH),
  request: z.string().trim().min(1).max(MAX_LINE_REQUEST),
  screenId: uuidSchema(),
});

export type LineAsk = z.infer<typeof askSchema>;

function toRole({ correct, role }: EditableText): RewriteLessonLineParams["role"] {
  if (role === "answer") {
    return correct === false ? "wrongAnswer" : "rightAnswer";
  }

  return role;
}

/** The screen as it would read with the person's own draft of the line in it. */
function describeScreen({
  line,
  texts,
  picked,
}: {
  line: string;
  picked: EditableText;
  texts: readonly EditableText[];
}): string {
  return texts
    .map((entry) => {
      const words = entry === picked ? line : entry.text;
      return entry.correct ? `${words} (right)` : words;
    })
    .join("\n");
}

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
  const editor = await getBrandEditor({ organizationId, role: "member" });

  if (editor.status !== "ready") {
    return editor;
  }

  const parsed = askSchema.safeParse(ask);

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const { lessonId, line, path, request, screenId } = parsed.data;

  const screen = await prisma.step.findFirst({
    include: { lesson: { select: { language: true, title: true } } },
    where: {
      ...CURRENT_STEPS,
      id: screenId,
      lesson: { id: lessonId, organizationId: editor.organizationId, ownerId: null },
    },
  });

  const texts = screen ? readEditableTexts(screen) : [];
  const key = path.join("\n");
  const picked = texts.find((entry) => entry.canEdit && entry.path.join("\n") === key);

  if (!screen || !picked) {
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
    analytics: { contentScope: "personal", distinctId: editor.userId, holdId },
    language: screen.lesson.language,
    lesson: screen.lesson.title,
    line,
    request,
    role: toRole(picked),
    screen: describeScreen({ line, picked, texts }),
  }).finally(() => settleHold(holdId));

  return data.fits ? { status: "ready", text: data.text } : { status: "unfit" };
}
