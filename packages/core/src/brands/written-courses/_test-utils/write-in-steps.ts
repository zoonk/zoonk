import { writeBrandCulture } from "@zoonk/ai/tasks/brands/write-brand-culture";
import { writeOpeningPath } from "@zoonk/ai/tasks/brands/write-opening-path";
import { writeTeamPath } from "@zoonk/ai/tasks/brands/write-team-path";
import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { generateSearchTerms } from "@zoonk/ai/tasks/identity/library-search-terms";
import { taskResult } from "@zoonk/testing/task-result";
import { vi } from "vitest";
import { resolveScopeLessons } from "../../../library/curriculum/resolve-lesson-skills";
import {
  attachOutlineChapter,
  finishOutlineChapter,
} from "../../../library/curriculum/save-outline-chapter";
import { type CourseTarget } from "../course-target";
import { pickPages } from "../pick-pages";
import {
  claimWrittenCourse,
  finishWrittenCourse,
  planWrittenChapter,
} from "../save-written-course";
import { listPlacedLessons, writeLessons } from "../write-lessons";
import { ensureWrittenCourse } from "../written-course";

const RUN = "writing";

/** A path as any of its writers returns it, each lesson with a skill of its own. */
function toPath({ lessons, title }: { lessons: readonly string[]; title: string }) {
  return taskResult({
    description: "Get a rider back on the road.",
    lessons: lessons.map((lesson) => ({
      canDo: `Do ${lesson}`,
      description: `Covers ${lesson}.`,
      estimatedMinutes: 3,
      skills: [`Do ${lesson} ${crypto.randomUUID()}`],
      title: lesson,
    })),
    objectives: ["Lend a safe bike"],
    skillKeys: [],
    title,
    tools: [],
  });
}

/** Every lesson is new to the library. */
function mockNewLessons(): void {
  vi.mocked(generateSearchTerms).mockImplementation(async ({ subjects }) =>
    taskResult({ subjects: subjects.map(() => ({ terms: [] })) }),
  );

  vi.mocked(decideLibraryIdentity).mockResolvedValue({ match: null, verdicts: [] });
}

export function mockJobPath(): void {
  vi.mocked(writeBrandCulture).mockImplementation(async () =>
    toPath({ lessons: ["Tell a mistake early", "Say no kindly"], title: "How Halden works" }),
  );

  vi.mocked(writeOpeningPath).mockImplementation(async () =>
    toPath({
      lessons: ["Find a worn chain", "Answer an upset rider", "Practice interview"],
      title: "Ready for the workshop",
    }),
  );

  mockNewLessons();
}

export function mockTeamPath(lessons: number): void {
  vi.mocked(writeTeamPath).mockImplementation(async () =>
    toPath({
      lessons: Array.from({ length: lessons }, (_, index) => `Step ${index + 1}`),
      title: "Lent and back in one piece",
    }),
  );

  mockNewLessons();
}

/** A written course's run, as its workflow makes it. */
export async function writeInSteps(target: CourseTarget) {
  const course = await ensureWrittenCourse(target);

  if (!course || !(await claimWrittenCourse({ chapterId: course.chapterId, workflowRunId: RUN }))) {
    throw new Error("There's nothing to write.");
  }

  await pickPages({ course, target, workflowRunId: RUN });
  const written = await writeLessons({ courseId: course.courseId, target, workflowRunId: RUN });

  if (!written) {
    throw new Error("The lessons weren't written.");
  }

  const plan = await planWrittenChapter({ course, target, workflowRunId: RUN, written });

  const attached = await attachOutlineChapter({
    plan,
    resolution: {
      id: course.chapterId,
      kind: "existing",
      match: "exact",
      probability: null,
      verdicts: [],
    },
  });

  const own = attached.lessons && (await resolveScopeLessons(attached.lessons));
  const lessonIds = own && [...(await listPlacedLessons(target)), ...own];
  const saved = await finishOutlineChapter({ ...attached, lessonIds, plan });
  await finishWrittenCourse({ course, status: "completed", workflowRunId: RUN });
  return { ...course, lessonIds: saved.lessonIds };
}
