import { eq, tables } from "@zoonk/db";
import { changeSchool } from "../access/run-school-capability";
import { startLesson } from "../work/play-lesson";
import { type SchoolWorld } from "./school-world";
import { ready } from "./test-school";

/** The student begins the lesson they were given, as if for the first time. */
export async function startSeededLesson(world: SchoolWorld) {
  const { assignmentId, lessonId } = world.home.given;

  await world.within((db) =>
    db.delete(tables.works).where(eq(tables.works.assignmentId, assignmentId)),
  );

  await world.signIn("student");
  const { run } = await ready(changeSchool(startLesson, { assignmentId, lessonId, version: 1 }));
  const typed = world.course.first.steps.find((step) => step.kind === "typedAnswer");
  return { typedId: typed?.id ?? "", workId: run.runId };
}
