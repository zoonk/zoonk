import "server-only";
import { askSchool } from "../access/run-school-capability";
import { type HistoryKind, seeHistory } from "../history/see-history";
import { seeFamiliesToInvite, seeStaffToInvite } from "../invitations/invite";
import { seeSignInSettings } from "../keys/sign-in-settings";
import { seeRoles } from "./school-roles";

export async function getRoles({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeRoles, { schoolId });
}

export async function getHistory(input: {
  after: string | null;
  kind: HistoryKind | null;
  name: string;
  schoolId: string;
}) {
  "use cache: private";

  return askSchool(seeHistory, input);
}

export async function getStaffToInvite({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeStaffToInvite, { schoolId });
}

export async function getFamiliesToInvite({ classId }: { classId: string }) {
  "use cache: private";

  return askSchool(seeFamiliesToInvite, { classId });
}

export async function getSignInSettings({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeSignInSettings, { schoolId });
}
