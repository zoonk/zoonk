import "server-only";
import { prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type StoredChange, contentFixChangesSchema } from "../../../content-fixes/contract";
import { readAnswerRows } from "../../../content-fixes/handlers/lesson-screens/said-answers";
import { COMPANY_WRITER } from "../../../library/courses/whole-course";
import { CURRENT_STEPS } from "../../../library/lessons/lesson-versions";
import { readIdeas } from "./lesson-ideas";
import { type CurrentScreen } from "./merge-screens";
import { readBeside } from "./screen-beside";
import { readEarlierIds } from "./screen-lineage";

const VERSIONS_READ = 40;

type Lists = Extract<StoredChange, { op: "setScreens" }>;
type Added = Extract<NonNullable<Lists["proposal"]>["screens"][number], { kind: string }>;

/** What each screen added by hand said as it was sent, by the key it was sent with. */
function readAdded(changes: readonly StoredChange[]): Map<string, Added> {
  return new Map(
    changes
      .flatMap((change) => (change.op === "setScreens" ? (change.proposal?.screens ?? []) : []))
      .flatMap((entry) => ("kind" in entry && entry.key ? [[entry.key, entry] as const] : [])),
  );
}

/** A company's lesson as it is, with what finds each screen by an id it had before. */
export async function readEditedLesson({
  lessonId,
  organizationId,
}: {
  lessonId: string;
  organizationId: string;
}) {
  const lesson = await prisma.lesson.findFirst({
    include: {
      skills: { select: { skillId: true } },
      steps: {
        include: { item: { select: { format: true } } },
        orderBy: { position: "asc" },
        where: CURRENT_STEPS,
      },
    },
    where: { id: lessonId, organizationId, ownerId: null },
  });

  if (!lesson) {
    return null;
  }

  const ids = lesson.steps.map((step) => step.id);

  const [fixes, answers] = await Promise.all([
    prisma.contentFix.findMany({
      orderBy: { decidedAt: "desc" },
      take: VERSIONS_READ,
      where: { organizationId, status: "applied", unit: "lesson", unitId: lessonId },
    }),
    readAnswerRows(prisma, ids),
  ]);

  const applied = fixes.map((fix) => ({ changes: contentFixChangesSchema.parse(fix.changes) }));

  const names = new Map(
    [...readEarlierIds({ applied, ids })].flatMap(([id, before]) =>
      [id, ...before].map((name) => [name, id] as const),
    ),
  );

  return {
    added: readAdded(applied.flatMap(({ changes }) => changes)),
    findId: (id: string) => names.get(id) ?? null,
    ideas: readIdeas(lesson.summary),
    screens: lesson.steps.map((step): CurrentScreen => ({
      ...step,
      answers: answers
        .filter(({ model, screenId }) => screenId === step.id && model === COMPANY_WRITER)
        .map(({ asked, text }) => ({ asked, text })),
      beside: readBeside(step),
      content: isJsonObject(step.content) ? step.content : {},
    })),
    skillIds: lesson.skills.map((link) => link.skillId),
    version: lesson.steps[0]?.version ?? 0,
  };
}

export type EditedLesson = NonNullable<Awaited<ReturnType<typeof readEditedLesson>>>;
