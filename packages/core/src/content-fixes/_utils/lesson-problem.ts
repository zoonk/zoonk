import { type Lesson, type TransactionClient } from "@zoonk/db";
import { writesFromPlan } from "../../library/curriculum/lesson-needs-plan";
import { readStagedLessonVersion } from "../../library/lessons/lesson-versions";
import { type StoredChange } from "../contract";
import { isCoverField } from "../handlers/lesson-cover-fields";
import { type FixScope, isOurTeamsLesson, isPrivateTo } from "./fix-scope";
import { PRIVATE_CONTENT } from "./resolved-change";

/** What a lesson's writer reads when it starts, so an unwritten lesson can still fix it. */
const OUTLINE_FIELDS: ReadonlySet<string> = new Set(["title", "description", "canDo"]);

/** All a fix changes, when it's one of the parts an unwritten lesson can take. */
type LessonPart = "cover" | "outline" | "plan";

export function findLessonPart(changes: readonly StoredChange[]): LessonPart | null {
  if (changes.every((change) => change.model === "Lesson" && change.op === "setPlan")) {
    return "plan";
  }

  const fields = changes.flatMap((change) =>
    change.model === "Lesson" && change.op === "set"
      ? change.fields.map(({ field }) => field)
      : [null],
  );

  if (fields.every((field) => field && isCoverField(field))) {
    return "cover";
  }

  return fields.every((field) => field && (OUTLINE_FIELDS.has(field) || isCoverField(field)))
    ? "outline"
    : null;
}

const UNWRITTEN = {
  company:
    "This lesson isn't written yet: until it's published, only its title, description and canDo can change, or all its screens at once.",
  staff:
    "This lesson isn't written yet: until it's published, a fix may set only its title, description, canDo and cover, or the plan of a lesson that was set aside.",
} as const satisfies Record<FixScope["kind"], string>;

function staffWrite(scope: FixScope, lesson: Parameters<typeof isOurTeamsLesson>[0]): boolean {
  return scope.kind === "staff" && isOurTeamsLesson(lesson);
}

/** What an unwritten lesson lets a fix change: what its writer reads when it starts. */
function unwrittenProblem(
  lesson: Pick<
    Lesson,
    "contentStatus" | "identityKey" | "setAsideAt" | "specStatus" | "targetLanguage"
  >,
  { part, scope }: { part: LessonPart | null; scope: FixScope },
): string | null {
  // A set-aside lesson waits for staff to write it again, and that draft follows its plan.
  const unwritten = lesson.contentStatus !== "completed" && !(part === "plan" && lesson.setAsideAt);

  if (unwritten && part !== "cover" && part !== "outline") {
    return UNWRITTEN[scope.kind];
  }

  const planned = lesson.specStatus === "running" || lesson.specStatus === "completed";

  return unwritten && part === "outline" && planned && writesFromPlan(lesson)
    ? "This lesson's plan was already written from its outline, and its writer reads that plan: fix it once it's published."
    : null;
}

export async function lessonProblem(
  db: TransactionClient,
  {
    lessonId,
    part = null,
    scope,
    whole = false,
  }: {
    lessonId: string;
    part?: LessonPart | null;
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
    where: { id: lessonId },
    with: { organization: { columns: { slug: true } } },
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

  const problem = unwrittenProblem(lesson, { part, scope });

  if (problem) {
    return problem;
  }

  return (await readStagedLessonVersion(lessonId, db))
    ? "A new version of this lesson is waiting to replace it; fix it once that version is published."
    : null;
}
