import "server-only";
import {
  type Goal,
  type TransactionClient,
  and,
  likePattern,
  or,
  prisma,
  related,
} from "@zoonk/db";
import { loadSkillConfirmations } from "../../learner/_utils/load-skill-claims";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { loadCourseStartFacts } from "../../plans/_utils/course-starts";
import { loadPlanScope } from "../../plans/_utils/plan-scope";
import { getWorkProgress, isWorkFinished } from "../../plans/_utils/work-progress";
import { LEARN_KINDS, isStandIn } from "../../plans/path/plan-item-rules";
import { listPlayedLessons } from "../../playing/_utils/list-played-lessons";
import {
  type CertifiableItem,
  type CertificateUnit,
  listCertificateUnits,
} from "./certificate-units";
import { loadSkillCourseLevels } from "./skill-course-levels";
import { type UnitPlan } from "./unit-plan";

export type UnitGoal = Pick<
  Goal,
  | "examBlueprintId"
  | "id"
  | "kind"
  | "language"
  | "primaryCourseId"
  | "targetDate"
  | "timezone"
  | "userId"
>;

/** A level counts only the chapters this learner can see, so another learner's private chapter in a shared level never blocks it. */
async function loadPrimaryCourse(db: TransactionClient, goal: UnitGoal) {
  if (!goal.primaryCourseId) {
    return null;
  }

  return db.orm.public.Course.where({ id: goal.primaryCourseId })
    .select("format", "title", "visibility")
    .include("courseChapters", (rows) =>
      rows
        .where((row) => row.chapter.some(libraryRowsVisibleTo(goal.userId)))
        .select("chapterId", "createdAt", "level"),
    )
    .first();
}

type UnitCourse = NonNullable<Awaited<ReturnType<typeof loadPrimaryCourse>>>;

async function loadHomeChapters(db: TransactionClient, plan: UnitPlan) {
  const lessonIds = plan.items.flatMap((item) =>
    LEARN_KINDS.has(item.kind) && !item.chapterId && item.lessonId ? item.lessonId : [],
  );

  if (lessonIds.length === 0) {
    return new Map<string, string | null>();
  }

  const lessons = await db.orm.public.Lesson.where((row) => row.id.in(lessonIds))
    .select("homeChapterId", "id")
    .all();

  return new Map(lessons.map((lesson) => [lesson.id, lesson.homeChapterId]));
}

/**
 * Of the chapters a level of the plan had when it began and the plan holds no item in, the ones
 * whose lessons teach only skills the plan's finished lessons taught. Not the plan's graph: an area
 * the learner skipped leaves its skills there. A chapter without lessons yet teaches nothing the
 * plan could miss.
 */
async function findChaptersTaughtInPlan(
  db: TransactionClient,
  {
    course,
    goal,
    items,
    plan,
  }: UnitInput & { course: UnitCourse | null; items: readonly CertifiableItem[] },
): Promise<Set<string>> {
  const held = new Set(items.flatMap((item) => item.chapterId ?? []));
  const levels = new Set(items.flatMap((item) => item.level ?? []));

  const missing =
    course?.courseChapters.flatMap((entry) =>
      held.has(entry.chapterId) || !levels.has(entry.level) || entry.createdAt > plan.createdAt
        ? []
        : entry.chapterId,
    ) ?? [];

  if (missing.length === 0) {
    return new Set();
  }

  const visible = libraryRowsVisibleTo(goal.userId);

  const finished = items.filter(
    (item) => LEARN_KINDS.has(item.kind) && isWorkFinished(item.status),
  );

  const [chapters, finishedSkills] = await Promise.all([
    db.orm.public.Chapter.where((chapter) => chapter.id.in(missing))
      .select("id")
      .include("lessons", (entries) =>
        entries
          .where((entry) =>
            entry.lesson.some((lesson) => and(visible(lesson), lesson.setAsideAt.isNull())),
          )
          .select("lessonId")
          .include("lesson", (lessons) =>
            lessons
              .select("id")
              .include("skills", (tags) =>
                tags.where((tag) => tag.skill.some(visible)).select("skillId"),
              ),
          ),
      )
      .all(),
    db.orm.public.LessonSkill.where((row) =>
      row.lessonId.in(finished.flatMap((item) => item.lessonId ?? [])),
    )
      .select("skillId")
      .all(),
  ]);

  const taught = new Set([
    ...finishedSkills.map(({ skillId }) => skillId),
    ...finished.flatMap((item) => (isStandIn(item) && item.skillId ? item.skillId : [])),
  ]);

  return new Set(
    chapters.flatMap((chapter) =>
      chapter.lessons.every(({ lesson }) =>
        related(lesson).skills.every((skill) => taught.has(skill.skillId)),
      )
        ? chapter.id
        : [],
    ),
  );
}

export function loadHeldCertificates(db: TransactionClient, goal: UnitGoal) {
  return db.orm.public.Certificate.where({ kind: "course", userId: goal.userId })
    .where((row) =>
      or(
        row.key.eq(goal.id),
        ...(goal.primaryCourseId
          ? [row.key.like(likePattern.startsWith(`${goal.primaryCourseId}:`))]
          : []),
      ),
    )
    .select("code", "issuedAt", "key")
    .all();
}

type UnitInput = { goal: UnitGoal; plan: UnitPlan };

function isFinishedLesson({ kind, status }: UnitPlan["items"][number]): boolean {
  return kind === "lesson" && getWorkProgress(status) === "studied";
}

/** A lesson finished with nothing played taught nothing, so an instrument's certificate leaves it out. */
async function leaveOutUnplayed(db: TransactionClient, { goal, plan }: UnitInput) {
  const played = await listPlayedLessons(db, {
    lessonIds: plan.items.flatMap((item) => (isFinishedLesson(item) && item.lessonId) || []),
    userId: goal.userId,
  });

  return plan.items.filter((item) => !isFinishedLesson(item) || played.has(item.lessonId ?? ""));
}

/**
 * Named by a course, never by the goal's title, which the learner can rename: the primary course,
 * or for a plan without one, the course its first chapter was written for. A unit nothing names
 * earns no certificate.
 */
async function nameUnits(
  db: TransactionClient,
  { course, units }: { course: UnitCourse | null; units: readonly CertificateUnit[] },
) {
  if (course) {
    return units.map((unit) => ({ ...unit, title: course.title }));
  }

  const chapterIds = [...new Set(units.flatMap((unit) => unit.chapterIds))];

  const chapters =
    chapterIds.length > 0
      ? await db.orm.public.Chapter.where((row) =>
          and(row.homeCourseId.isNotNull(), row.id.in(chapterIds)),
        )
          .select("id")
          .include("homeCourse", (rows) => rows.select("title"))
          .all()
      : [];

  const titles = new Map(chapters.map((chapter) => [chapter.id, chapter.homeCourse?.title]));

  return units.flatMap((unit) => {
    const title = unit.chapterIds.map((id) => titles.get(id)).find(Boolean);
    return title ? { ...unit, title } : [];
  });
}

/**
 * The plan's level and plan certificates, finished or not, with the ones the learner holds and the
 * finished ones they're owed.
 */
export async function loadCertificateUnits(
  { goal, plan }: UnitInput,
  db: TransactionClient = prisma,
) {
  const [course, homeChapters, held, scope, startFacts] = await Promise.all([
    loadPrimaryCourse(db, goal),
    loadHomeChapters(db, plan),
    loadHeldCertificates(db, goal),
    loadPlanScope(db, { goal, plan }),
    goal.kind === "learn" && plan.items.some((item) => item.status === "testedOut")
      ? loadCourseStartFacts(goal.id, db)
      : null,
  ]);

  const levels = new Map(course?.courseChapters.map((entry) => [entry.chapterId, entry.level]));

  const chapterOf = (item: UnitPlan["items"][number]) =>
    item.chapterId ?? (item.lessonId ? homeChapters.get(item.lessonId) : null) ?? null;

  const skillLevels = await loadSkillCourseLevels(db, {
    chapterLevels: levels,
    goal,
    heldChapters: new Map(
      plan.items.flatMap((item) =>
        LEARN_KINDS.has(item.kind) && item.lessonId
          ? [[item.lessonId, chapterOf(item)] as const]
          : [],
      ),
    ),
    plan,
    scope,
  });

  const unproven = new Set(startFacts?.starts.keys());

  if (unproven.size > 0) {
    const { confirmed } = await loadSkillConfirmations({
      goalId: goal.id,
      skillIds: [...unproven],
      timeZone: goal.timezone ?? "UTC",
      tx: db,
      userId: goal.userId,
    });

    for (const skillId of confirmed) {
      unproven.delete(skillId);
    }
  }

  const pendingLessons =
    unproven.size > 0
      ? await db.orm.public.LessonSkill.where((row) =>
          and(
            row.lessonId.in(
              plan.items.flatMap((item) =>
                item.status === "testedOut" && item.lessonId ? [item.lessonId] : [],
              ),
            ),
            row.skillId.in([...unproven]),
          ),
        )
          .select("lessonId", "skillId")
          .all()
      : [];

  const pendingByLesson = Map.groupBy(pendingLessons, (row) => row.lessonId);

  const isInstrument = course?.format === "instrument";
  const counted = isInstrument ? await leaveOutUnplayed(db, { goal, plan }) : plan.items;

  const items = counted.map((item): CertifiableItem => {
    if (!LEARN_KINDS.has(item.kind)) {
      return { ...item, chapterId: null, level: null };
    }

    const chapterId = chapterOf(item);
    const standInLevel = isStandIn(item) ? skillLevels.get(item.skillId ?? "")?.at(0) : null;
    const level = chapterId ? (levels.get(chapterId) ?? null) : (standInLevel ?? null);

    const line = startFacts?.itemLines.get(item.id);

    const pending =
      line &&
      item.status === "testedOut" &&
      ((item.skillId && unproven.has(item.skillId)) ||
        (item.lessonId &&
          pendingByLesson.get(item.lessonId)?.some((row) => line.has(row.skillId))));

    return { ...item, chapterId, level, status: pending ? "todo" : item.status };
  });

  const taught = await findChaptersTaughtInPlan(db, { course, goal, items, plan });
  const heldKeys = new Set(held.map(({ key }) => key));

  const units = listCertificateUnits({
    goal,
    hasFights: !isInstrument,
    heldKeys,
    items,
    levelChapters:
      course?.courseChapters.map((entry) => ({
        ...entry,
        taughtInPlan: taught.has(entry.chapterId),
      })) ?? [],
    levelCourseId:
      course?.visibility === "public" && course.format === "core" ? goal.primaryCourseId : null,
    planCreatedAt: plan.createdAt,
    scope,
    skillLevels: new Map(
      [...skillLevels].filter(([skillId]) =>
        scope.keptSkills.some((skill) => skill.skillId === skillId),
      ),
    ),
  });

  const unitKeys = new Set(units.map((unit) => unit.key));

  const due = await nameUnits(db, {
    course,
    units: units.filter((unit) => unit.finished && !heldKeys.has(unit.key)),
  });

  return { due, held: held.filter((row) => unitKeys.has(row.key)), units };
}
