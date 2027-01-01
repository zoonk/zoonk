import { db } from "@zoonk/db";
import { changeBrief } from "../trainings/brief";
import { createTraining } from "../trainings/create-training";
import { makeCourse } from "./teams-courses";

/** What a company may have named in a day with none of it written. */
const NAMINGS_A_DAY = 30;

/** A course of the company's own with no lesson written, and the training people are given it by. */
export async function makeOwnTraining({
  lessons,
  organizationId,
}: {
  lessons?: string[];
  organizationId: string;
}) {
  const course = await makeCourse({
    ...(lessons && { chapters: [lessons] }),
    contentStatus: "pending",
    organizationId,
  });

  const made = await db.transaction((tx) =>
    createTraining(tx, { course: { id: course.courseId }, organizationId, title: "Refunds" }),
  );

  return { ...course, trainingId: made.status === "created" ? made.trainingId : "" };
}

/** As if it was named again and again today, so the company has one more try. */
export async function leaveOneNaming(given: {
  organizationId: string;
  trainingId: string;
}): Promise<void> {
  await db.transaction((tx) =>
    changeBrief(tx, {
      change: ({ namings: [at = ""] }) => ({
        namings: Array.from({ length: NAMINGS_A_DAY - 1 }, () => at),
      }),
      ...given,
    }),
  );
}
