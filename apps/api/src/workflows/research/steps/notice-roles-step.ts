import { readNoticeRoles } from "@zoonk/core/library/exams/read-notice-roles";

export async function readNoticeRolesStep(input: Parameters<typeof readNoticeRoles>[0]) {
  "use step";
  return readNoticeRoles(input);
}
