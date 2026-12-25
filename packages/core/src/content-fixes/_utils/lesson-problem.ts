import { type Lesson, type TransactionClient } from "@zoonk/db";
import { writesFromPlan } from "../../library/curriculum/lesson-needs-plan";
import { readStagedLessonVersion } from "../../library/lessons/lesson-versions";
import { type StoredChange } from "../contract";
import { type FixScope, isOurTeamsLesson, isPrivateTo } from "./fix-scope";
import { PRIVATE_CONTENT } from "./resolved-change";

/** What a lesson's writer reads when it starts, so an unwritten lesson can still fix it. */
const OUTLINE_FIELDS: ReadonlySet<string> = new Set(["title", "description", "canDo"]);

/** Changes only a lesson's outline row: its title, description or can-do line. */
export function changesLessonOutline(changes: readonly StoredChange[]): boolean {
  return changes.every(
    (change) =>
      change.model === "Lesson" &&
      change.op === "set" &&
      change.fields.every(({ field }) => OUTLINE_FIELDS.has(field)),
  );
}

/** Changes only a lesson's plan, which a set-aside lesson's next draft is written from. */
export function changesLessonPlan(changes: readonly StoredChange[]): boolean {
  return changes.every((change) => change.model === "Lesson" && change.op === "setPlan");
}

function staffWrite(scope: FixScope, lesson: Parameters<typeof isOurTeamsLesson>[0]): boolean {
  return scope.kind === "staff" && isOurTeamsLesson(lesson);
}

/** What an unwritten lesson lets a fix change: what its writer reads when it starts. */
function unwrittenProblem(
  lesson: Pick<
    Lesson,
    "contentStatus" | "identityKey" | "setAsideAt" | "specStatus" | "targetLanguage"
  >,
  { outline, plan }: { outline: boolean; plan: boolean },
): string | null {
  // A set-aside lesson waits for staff to write it again, and that draft follows its plan.
  const unwritten = lesson.contentStatus !== "completed" && !(plan && lesson.setAsideAt);

  if (unwritten && !outline) {
    return "This lesson isn't written yet: until it's published, a fix may set only its title, description and canDo, or the plan of a lesson that was set aside.";
  }

  const planned = lesson.specStatus === "running" || lesson.specStatus === "completed";

  return unwritten && planned && writesFromPlan(lesson)
    ? "This lesson's plan was already written from its outline, and its writer reads that plan: fix it once it's published."
    : null;
}

export async function lessonProblem(
  db: TransactionClient,
  {
    lessonId,
    outline = false,
    plan = false,
    scope,
    whole = false,
  }: {
    lessonId: string;
    outline?: boolean;
    plan?: boolean;
    scope: FixScope;
    /** All of its screens at once, which a company may write before our AI does, and staff for our own company. */
    whole?: boolean;
  },
): Promise<string | null> {
  const lesson = await db.query.lessons.findFirst({
    columns: {
      contentStatus: true,
      identityKey: true,
      ownerId: true,
      setAsideAt: true,
      specStatus: true,
      targetLanguage: true,
      visibility: true,
    },
    with: { organization: { columns: { slug: true } } },
    where: { id: lessonId },
  });

  if (!lesson) {
    return `No Lesson with id ${lessonId}.`;
  }

  const writesOurs = whole && staffWrite(scope, lesson);

  if (!writesOurs && isPrivateTo(scope, lesson)) {
    return PRIVATE_CONTENT;
  }

  if (lesson.contentStatus === "running") {
    return "This lesson is being written right now; read it again and fix it once it's published.";
  }

  const mayBeFirst = writesOurs || (whole && scope.kind === "company");

  if (mayBeFirst && lesson.contentStatus !== "completed") {
    return null;
  }

  const problem = unwrittenProblem(lesson, { outline, plan });

  if (problem) {
    return problem;
  }

  return (await readStagedLessonVersion(lessonId, db))
    ? "A new version of this lesson is waiting to replace it; fix it once that version is published."
    : null;
}
