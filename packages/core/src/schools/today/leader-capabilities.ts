import { type SchoolCapability } from "../access/define-school-capability";
import { changeNoteKinds, seeNoteSettings } from "../notes/note-settings";
import { seeFamiliesWaiting } from "./see-families-waiting";
import { seeSchoolDay } from "./see-school-day";

/** What whoever leads a school sees and decides about all of it. */
export const LEADER_CAPABILITIES = [
  changeNoteKinds,
  seeFamiliesWaiting,
  seeNoteSettings,
  seeSchoolDay,
] as const satisfies readonly SchoolCapability[];
