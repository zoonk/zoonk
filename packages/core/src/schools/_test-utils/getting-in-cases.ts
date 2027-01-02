import { randomUUID } from "node:crypto";
import { type CapabilityCase } from "./capability-cases";

const LETS_STUDENTS_IN = [
  "coordinator",
  "homeroom",
  "mathTeacher",
  "office",
  "principal",
  "substitute",
] as const;

const LETS_ANY_STUDENT_IN = ["coordinator", "office", "principal"] as const;

const READS_HISTORY = ["coordinator", "office", "principal", "townOffice"] as const;

/** Keys, invitations, roles and the history of all of it. */
export const GETTING_IN_CASES: Partial<Record<string, CapabilityCase>> = {
  changeSignInSettings: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ schoolId }) => ({ picturesUpTo: "none", schoolId }),
  },
  // An ask that isn't there is refused to whoever may answer one.
  closeJoinAsk: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ schoolId }) => ({ askId: randomUUID(), isClosed: true, schoolId }),
  },
  countFamiliesLeft: {
    can: ["office", "principal"],
    canElsewhere: ["office", "principal"],
    input: ({ schoolId }) => ({ schoolId }),
  },
  dropRole: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ schoolId }) => ({ role: "own-nobody", schoolId }),
  },
  // Nobody there has an email, and only whoever may write to them hears it.
  emailClass: {
    can: LETS_STUDENTS_IN,
    canElsewhere: LETS_ANY_STUDENT_IN,
    input: ({ classId }) => ({ classId }),
  },
  endHold: {
    can: ["office", "principal"],
    canElsewhere: ["office", "principal"],
    input: ({ personId, schoolId }) => ({ holdId: personId, schoolId }),
  },
  endRole: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ personId, schoolId }) => ({ roleId: personId, schoolId }),
  },
  exportAttendance: {
    can: ["office", "principal"],
    canElsewhere: ["office", "principal"],
    input: ({ classId }) => ({ classId, classSubjectId: null, term: "year" }),
  },
  exportHistory: {
    can: ["office", "principal"],
    canElsewhere: ["office", "principal"],
    input: ({ schoolId }) => ({ day: "2026-09-08", schoolId }),
  },
  exportStudents: {
    can: ["office", "principal"],
    canElsewhere: ["office", "principal"],
    input: ({ classId }) => ({ classId }),
  },
  forgetChildRecords: {
    can: ["office", "principal"],
    canElsewhere: ["office", "principal"],
    input: ({ personId }) => ({ personId }),
  },
  giveRole: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ personId, schoolId }) => ({ role: "finance", schoolId, who: { personId } }),
  },
  holdRecords: {
    can: ["office", "principal"],
    canElsewhere: ["office", "principal"],
    input: ({ personId, schoolId }) => ({
      askedBy: "The county court",
      personId,
      schoolId,
      until: "2099-12-31",
      why: "An open case",
    }),
  },
  inviteFamilies: {
    can: ["office", "principal"],
    canElsewhere: ["office", "principal"],
    input: ({ classId, personId }) => ({ classId, isNew: false, personIds: [personId] }),
  },
  inviteStaff: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ personId, schoolId }) => ({ isNew: false, personIds: [personId], schoolId }),
  },
  leaveStaff: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ personId, schoolId }) => ({ personId, schoolId }),
  },
  listJoinAsks: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ schoolId }) => ({ schoolId }),
  },
  listLockedOut: {
    can: [],
    canElsewhere: [],
    input: () => ({}),
    // Nobody in this world tried too often, so it names no class to anybody.
    shows: ({ classId }) => classId,
  },
  makeClassCards: {
    can: LETS_STUDENTS_IN,
    canElsewhere: LETS_ANY_STUDENT_IN,
    input: ({ classId }) => ({ classId }),
  },
  openClassCode: {
    can: LETS_STUDENTS_IN,
    canElsewhere: LETS_ANY_STUDENT_IN,
    input: ({ classId }) => ({ classId, isNew: false }),
  },
  openClassPictures: {
    can: LETS_STUDENTS_IN,
    canElsewhere: LETS_ANY_STUDENT_IN,
    input: ({ classId }) => ({ classId }),
  },
  openStudentCard: {
    can: LETS_STUDENTS_IN,
    canElsewhere: LETS_ANY_STUDENT_IN,
    input: ({ enrollmentId }) => ({ enrollmentId, isLost: false }),
  },
  openStudentPictures: {
    can: LETS_STUDENTS_IN,
    canElsewhere: LETS_ANY_STUDENT_IN,
    input: ({ enrollmentId }) => ({ enrollmentId, isNew: false }),
  },
  saveRole: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ schoolId }) => ({
      access: { people: "see" },
      own: { name: "Library", reach: "school" },
      role: null,
      schoolId,
    }),
  },
  seeClassFamilies: {
    can: ["office", "principal"],
    canElsewhere: ["office", "principal"],
    input: ({ classId }) => ({ classId }),
  },
  seeClassKeys: {
    can: LETS_STUDENTS_IN,
    canElsewhere: LETS_ANY_STUDENT_IN,
    input: ({ classId }) => ({ classId }),
  },
  seeHistory: {
    can: READS_HISTORY,
    canElsewhere: READS_HISTORY,
    input: ({ schoolId }) => ({ after: null, kind: null, name: "", schoolId }),
  },
  seeRoles: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ schoolId }) => ({ schoolId }),
  },
  seeSignInSettings: {
    can: ["finance", "office", "principal", "townOffice"],
    canElsewhere: ["finance", "office", "principal", "townOffice"],
    input: ({ schoolId }) => ({ schoolId }),
  },
  seeStaffToInvite: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ schoolId }) => ({ schoolId }),
  },
  takeChildRecords: {
    can: ["office", "principal"],
    canElsewhere: ["office", "principal"],
    input: ({ personId }) => ({ personId }),
  },
  takeInWhoAsked: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ personId, schoolId }) => ({
      askId: randomUUID(),
      role: "finance",
      schoolId,
      who: { personId },
    }),
  },
  takeSchoolRecords: {
    can: ["office", "principal"],
    canElsewhere: ["office", "principal"],
    input: ({ schoolId }) => ({ schoolId }),
  },
};
