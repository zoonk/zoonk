import "server-only";
import { jsonAt, or, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { toOriginId } from "../../../content-fixes/_utils/origin-id";
import { type StoredChange, contentFixChangesSchema } from "../../../content-fixes/contract";
import { readAnswerRows } from "../../../content-fixes/handlers/lesson-screens/said-answers";
import { COMPANY_WRITER } from "../../../library/courses/whole-course";
import { CURRENT_STEPS } from "../../../library/lessons/lesson-versions";
import { readIdeas } from "./lesson-ideas";
import { type CurrentScreen } from "./merge-screens";
import { readBeside } from "./screen-beside";

type Lists = Extract<StoredChange, { op: "setScreens" }>;
export type AddedScreen = Extract<
  NonNullable<Lists["proposal"]>["screens"][number],
  { kind: string }
>;

/** What each screen added by hand said as it was sent, by the key it was sent with. */
export async function readAddedScreens(
  lessonId: string,
  keys: readonly string[],
): Promise<Map<string, AddedScreen>> {
  const fixes =
    keys.length > 0
      ? await prisma.orm.public.ContentFix.where({
          status: "applied",
          unit: "lesson",
          unitId: lessonId,
        })
          .where((fix, tools) =>
            or(
              ...keys.map((key) =>
                jsonAt(tools, fix.changes).contains([
                  { op: "setScreens", proposal: { screens: [{ key }] } },
                ]),
              ),
            ),
          )
          .orderBy((fix) => fix.id.asc())
          .select("changes")
          .all()
      : [];

  return new Map(
    fixes
      .flatMap(({ changes }) => contentFixChangesSchema.parse(changes))
      .flatMap((change) => (change.op === "setScreens" ? (change.proposal?.screens ?? []) : []))
      .flatMap((entry) => ("kind" in entry && entry.key ? [[entry.key, entry] as const] : [])),
  );
}

/** A company's lesson as it is, with what finds each screen by what it goes by. */
export async function readEditedLesson({
  lessonId,
  organizationId,
}: {
  lessonId: string;
  organizationId: string;
}) {
  const lesson = await prisma.orm.public.Lesson.where({
    id: lessonId,
    organizationId,
    ownerId: null,
  })
    .include("skills", (skills) => skills.select("skillId"))
    .include("steps", (steps) =>
      steps
        .where(CURRENT_STEPS)
        .orderBy((step) => step.position.asc())
        .include("item", (item) => item.select("format")),
    )
    .first();

  if (!lesson) {
    return null;
  }

  const ids = lesson.steps.map((step) => step.id);

  const answers = await readAnswerRows(prisma, ids);
  const names = new Map(lesson.steps.map((step) => [toOriginId(step), step.id]));

  return {
    findId: (key: string) => names.get(key) ?? null,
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
