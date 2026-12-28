import { type SchoolCapability } from "../access/define-school-capability";
import { countFamiliesLeft, seeClassFamilies } from "./class-families";
import { inviteFamilies, inviteStaff, seeStaffToInvite } from "./invite";
import { closeJoinAsk, listJoinAsks, takeInWhoAsked } from "./join-asks";

/** Who may come in: those a school invites, and those who asked. */
export const INVITATION_CAPABILITIES = [
  closeJoinAsk,
  countFamiliesLeft,
  inviteFamilies,
  inviteStaff,
  listJoinAsks,
  seeClassFamilies,
  seeStaffToInvite,
  takeInWhoAsked,
] as const satisfies readonly SchoolCapability[];
