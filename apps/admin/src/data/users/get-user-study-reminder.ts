import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getStudyReminderForAdmin } from "@zoonk/core/reminders/get-study-reminder";

export async function getUserStudyReminder(userId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  return getStudyReminderForAdmin(userId);
}
