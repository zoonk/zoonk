import "server-only";
import { prisma } from "@zoonk/db";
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

  const { count } =
    isUuid(schoolId) && isUuid(userId)
      ? await prisma.school.updateMany({
          data: { joinAskedAt: null, joinAskedById: null },
          where: { id: schoolId, joinAskedById: userId },
        })
      : { count: 0 };

  return { status: count === 1 ? "done" : "notFound" };
}
