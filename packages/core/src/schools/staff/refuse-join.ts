import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type StaffSessionRefusal, getStaffSessionUser } from "../../staff/_utils/staff-session";

/**
 * Whoever asked to get into a school nobody is in doesn't work there. They can ask again, and somebody who
 * asked since still waits.
 */
export async function refuseJoin({
  schoolId,
  userId,
}: {
  schoolId: string;
  userId: string;
}): Promise<StaffSessionRefusal | { status: "done" | "notFound" }> {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  if (!isUuid(schoolId) || !isUuid(userId)) {
    return { status: "notFound" };
  }

  const { rowCount } = await db
    .update(tables.schools)
    .set({ joinAskedAt: null, joinAskedById: null })
    .where(matching.schools({ id: schoolId, joinAskedById: userId }));

  return { status: rowCount === 1 ? "done" : "notFound" };
}
