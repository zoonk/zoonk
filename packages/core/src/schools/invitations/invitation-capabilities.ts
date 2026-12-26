import { type SchoolCapability } from "../access/define-school-capability";
import { inviteFamilies, inviteStaff, seeFamiliesToInvite, seeStaffToInvite } from "./invite";
import { closeJoinAsk, listJoinAsks, takeInWhoAsked } from "./join-asks";

/** Who may come in: those a school invites, and those who asked. */
export const INVITATION_CAPABILITIES = [
  closeJoinAsk,
  inviteFamilies,
  inviteStaff,
  listJoinAsks,
  seeFamiliesToInvite,
  seeStaffToInvite,
  takeInWhoAsked,
] as const satisfies readonly SchoolCapability[];
