import "server-only";
import { prisma } from "@zoonk/db";
import { getLessonGenerationStates } from "../../library/generation/lesson-generation-state";
import { type HeldLesson, type WritingPayer } from "../jobs";
import { type NotHeld, holdLessons } from "./hold-writing";

type Named = {
  beside?: readonly string[];
  courseId: string;
  /** What failed before they asked is written again too, and what fails now isn't until they ask again. */
  isFirst: boolean;
  payer: WritingPayer;
  requestId: string;
};

async function listUnwritten({
  beside = [],
  courseId,
  isFirst,
}: Pick<Named, "beside" | "courseId" | "isFirst">): Promise<string[]> {
  const placed = await prisma.chapterLesson.findMany({
    orderBy: [{ chapter: { createdAt: "asc" } }, { position: "asc" }],
    select: { lessonId: true },
    where: { chapter: { homeCourseId: courseId } },
  });

  const lessonIds = [...placed.map(({ lessonId }) => lessonId), ...beside];
  const states = await getLessonGenerationStates(lessonIds);
  const wanted = new Set(isFirst ? ["failed", "notStarted"] : ["notStarted"]);
  return lessonIds.filter((id) => wanted.has(states.get(id)?.status ?? ""));
}

/**
 * Internal workflow bridge: one at a time, so a limit with room for three of five writes three. `waiting`
 * ones ask again, and get the same hold.
 */
export async function holdNamedLessons({
  beside,
  courseId,
  isFirst,
  payer,
  requestId,
}: Named): Promise<{ held: HeldLesson[]; waiting: string[] }> {
  const lessonIds = await listUnwritten({ beside, courseId, isFirst });
  const now = new Date();

  const asked = await lessonIds.reduce<
    Promise<{ answer: NotHeld | { lessons: HeldLesson[]; status: "held" }; lessonId: string }[]>
  >(async (earlier, lessonId) => {
    const answers = await earlier;

    const answer = await prisma.$transaction((tx) =>
      holdLessons(tx, { lessonIds: [lessonId], now, payer, requestId }),
    );

    return [...answers, { answer, lessonId }];
  }, Promise.resolve([]));

  return {
    held: asked.flatMap(({ answer }) => (answer.status === "held" ? answer.lessons : [])),
    waiting: asked.flatMap(({ answer, lessonId }) => (answer.status === "held" ? [] : [lessonId])),
  };
}
