import "server-only";
import { type TransactionClient, db, eq, foundRow, tables } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { normalizeString } from "@zoonk/utils/string";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { createAnswerCourse } from "../problems/answer-course";
import { TEAM_COURSE } from "../team/_utils/end-team-study";

/** The course's lessons are named by a run of its own, once the company's documents are read. */
export function oweWriting(
  tx: TransactionClient,
  { courseId, userId }: { courseId: string; userId: string },
) {
  return oweFollowUps({
    db: tx,
    followUps: [{ input: { courseId }, kind: "writeBrandCourse" }],
    userId,
  });
}

/**
 * Internal: `requestCourse` authorized the company's change. A course only the company's team
 * studies, empty until its run names its lessons. Asked for twice under one name, it's the same course.
 */
export async function createTeamCourse({
  language,
  organizationId,
  title,
  userId,
}: {
  language: string;
  organizationId: string;
  title: string;
  userId: string;
}): Promise<string> {
  return db.transaction(async (tx) => {
    await lockCourseHome({ homeId: organizationId, transaction: tx });

    const existing = await tx.query.courses.findFirst({
      where: {
        ...TEAM_COURSE,
        archivedAt: { isNull: true },
        language,
        normalizedTitle: normalizeString(title),
        organizationId,
      },
    });

    if (existing) {
      return existing.id;
    }

    const { courseId } = await createAnswerCourse({
      asked: {
        language,
        need: { summary: title, title },
        organizationId,
        ownerId: null,
        products: [],
        provenance: null,
        teamId: organizationId,
      },
      target: { id: crypto.randomUUID(), kind: "team" },
      tx,
    });

    await oweWriting(tx, { courseId, userId });
    return courseId;
  });
}

/** Tries again to name a team course's lessons. Null when it isn't one of the company's. */
export async function oweTeamCourse({
  courseId,
  organizationId,
  userId,
}: {
  courseId: string;
  organizationId: string;
  userId: string;
}): Promise<string | null> {
  return db.transaction(async (tx) => {
    const course = await tx.query.courses.findFirst({
      where: { ...TEAM_COURSE, archivedAt: { isNull: true }, id: courseId, organizationId },
    });

    if (!course) {
      return null;
    }

    if (course.outlineStatus === "failed") {
      await oweWriting(tx, { courseId, userId });

      foundRow(
        await tx
          .update(tables.courses)
          .set({ outlineStatus: "pending" })
          .where(eq(tables.courses.id, courseId))
          .returning({ id: tables.courses.id }),
      );
    }

    return courseId;
  });
}
