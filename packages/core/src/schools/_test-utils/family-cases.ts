import { randomUUID } from "node:crypto";
import { type CapabilityCase } from "./capability-cases";
import { type SchoolWorld, type WorldPlace } from "./school-world";

const FAMILY = ["mother", "motherByPhone"] as const;
/** Whoever a message was sent to: with its link alone, or past the code. */
const RECIPIENT = ["linkHolder", "mother", "motherByPhone"] as const;
/** Whoever writes in the attendance of the whole school. */
const KEEPS_ATTENDANCE = ["coordinator", "office", "principal"] as const;
const SCHOOL_WIDE = ["coordinator", "counselor", "office", "principal"] as const;
const WRITES_TO_FAMILIES = [...SCHOOL_WIDE, "homeroom", "mathTeacher"] as const;

/** The mother's copy of what the school itself wrote about her child. Elsewhere it's a copy nobody has. */
function copyOf({ personId }: WorldPlace, { deliveryId, home }: SchoolWorld) {
  return { deliveryId: personId === home.personId ? deliveryId : randomUUID() };
}

/** What a family does with its own copy, and nobody on the staff in its place. */
const onOwnCopy = { can: RECIPIENT, canElsewhere: [], input: copyOf } satisfies CapabilityCase;

const onOwnChild = {
  can: FAMILY,
  canElsewhere: [],
  input: ({ personId }: WorldPlace) => ({ personId }),
} satisfies CapabilityCase;

/** Every list of a family's answers anybody, so what says this place is in it is its own school. */
const ofFamily = {
  can: FAMILY,
  canElsewhere: FAMILY,
  input: () => ({}),
  shows: ({ schoolId }: WorldPlace) => schoolId,
} satisfies CapabilityCase;

/** Messages, absences, a family's own page and meetings. */
export const FAMILY_CASES: Partial<Record<string, CapabilityCase>> = {
  addOwnContact: {
    ...onOwnChild,
    input: ({ personId }) => ({ address: "new@example.com", personId, proof: null }),
  },
  announceAbsence: {
    can: [...FAMILY, ...KEEPS_ATTENDANCE],
    canElsewhere: KEEPS_ATTENDANCE,
    // Before today, so it's refused to whoever got in and nothing is left for the next person.
    input: ({ personId }) => ({
      endsOn: "2001-01-01",
      personId,
      reason: "sick",
      startsOn: "2001-01-01",
      words: "",
    }),
  },
  answerFamilyRequest: {
    can: ["office", "principal"],
    canElsewhere: ["office", "principal"],
    input: ({ personId }) => ({ isYes: false, personId, requestId: randomUUID() }),
  },
  answerMessage: {
    ...onOwnCopy,
    input: (place, world) => ({ ...copyOf(place, world), choice: null, words: null }),
  },
  askForAdult: {
    ...onOwnChild,
    input: ({ personId }) => ({ ask: { forget: randomUUID() }, personId }),
  },
  bookMeeting: {
    ...onOwnCopy,
    input: (place, world) => ({ ...copyOf(place, world), slotId: null }),
  },
  bookTogether: {
    ...onOwnCopy,
    input: (place, world) => ({ ...copyOf(place, world), others: [], slotId: randomUUID() }),
  },
  bringWords: {
    ...onOwnCopy,
    input: (place, world) => ({
      ...copyOf(place, world),
      childId: place.personId,
      voice: null,
      words: "On the bus",
    }),
  },
  callFamily: {
    can: ["coordinator", "homeroom", "mathTeacher", "office", "principal", "substitute"],
    canElsewhere: ["coordinator", "office", "principal"],
    input: ({ personId }) => ({ absenceId: randomUUID(), adultId: randomUUID(), personId }),
  },
  // Nobody in the world offered a time, so there's none to take back. `meetings.test.ts` has them.
  cancelMeeting: { can: [], canElsewhere: [], input: () => ({ slotId: randomUUID() }) },
  changeQuietHours: {
    can: ["principal"],
    canElsewhere: ["principal"],
    input: ({ schoolId }) => ({ quietHours: { from: "20:00", to: "07:00" }, schoolId }),
  },
  chooseLanguage: { ...onOwnChild, input: ({ personId }) => ({ language: "en", personId }) },
  listChildren: ofFamily,
  listMeetingsTogether: { ...ofFamily, can: [], canElsewhere: [] },
  listMyMeetings: { ...ofFamily, can: [], canElsewhere: [] },
  listQuestions: { ...ofFamily, can: [], canElsewhere: [] },
  // Through a link, the list holds that one message.
  listTalks: { ...ofFamily, can: RECIPIENT, canElsewhere: RECIPIENT },
  offerMeetings: {
    can: WRITES_TO_FAMILIES,
    canElsewhere: SCHOOL_WIDE,
    input: ({ classId }) => ({
      classId,
      evenings: [{ day: "2001-01-01", ends: "20:00", starts: "18:00" }],
      how: "inPerson",
      minutes: 10,
      personIds: null,
    }),
  },
  openMessage: {
    can: [...RECIPIENT, ...WRITES_TO_FAMILIES, "helper"],
    canElsewhere: [],
    input: copyOf,
  },
  recordAiChoice: {
    can: ["office", "principal"],
    canElsewhere: ["office", "principal"],
    input: ({ personId }) => ({ adultId: randomUUID(), mayUse: false, personId }),
  },
  removeOwnContact: {
    ...onOwnChild,
    input: ({ personId }) => ({ contactId: randomUUID(), personId }),
  },
  sayAiChoice: { ...onOwnChild, input: ({ personId }) => ({ mayUse: true, personId }) },
  sayNoAnswer: {
    can: KEEPS_ATTENDANCE,
    canElsewhere: KEEPS_ATTENDANCE,
    input: ({ personId }) => ({ absenceId: randomUUID(), adultId: randomUUID(), personId }),
  },
  sayWhatTheySaid: {
    can: KEEPS_ATTENDANCE,
    canElsewhere: KEEPS_ATTENDANCE,
    input: ({ personId }) => ({
      absenceId: randomUUID(),
      adultId: null,
      personId,
      said: "unknown",
      seen: 0,
    }),
  },
  sayWhereTheyAre: {
    can: ["coordinator", "homeroom", "mathTeacher", "office", "principal", "substitute"],
    canElsewhere: ["coordinator", "office", "principal"],
    input: ({ personId }) => ({
      absenceId: randomUUID(),
      personId,
      seen: 0,
      words: "With their aunt",
    }),
  },
  seeAbsences: {
    can: SCHOOL_WIDE,
    canElsewhere: SCHOOL_WIDE,
    input: ({ schoolId }) => ({ schoolId }),
  },
  seeAiChoice: { ...onOwnChild },
  seeAiNoes: {
    can: ["office", "principal"],
    canElsewhere: ["office", "principal"],
    input: ({ personId }) => ({ personId }),
  },
  seeAlarms: {
    can: SCHOOL_WIDE,
    canElsewhere: SCHOOL_WIDE,
    input: ({ schoolId }) => ({ schoolId }),
  },
  seeAnswerFile: {
    can: [...WRITES_TO_FAMILIES, "helper"],
    canElsewhere: [],
    input: (place, world) => ({ ...copyOf(place, world), place: 0, which: "paper" }),
  },
  seeFamily: onOwnChild,
  seeFamilyRequests: {
    can: ["office", "principal"],
    canElsewhere: ["office", "principal"],
    input: ({ schoolId }) => ({ schoolId }),
  },
  seeHomeNeeds: { ...onOwnChild },
  seeMeetingTimes: onOwnCopy,
  seeMessage: onOwnCopy,
  seeQuietHours: {
    can: ["finance", "office", "principal", "townOffice"],
    canElsewhere: ["finance", "office", "principal", "townOffice"],
    input: ({ schoolId }) => ({ schoolId }),
  },
  seeRecipients: {
    can: WRITES_TO_FAMILIES,
    canElsewhere: SCHOOL_WIDE,
    input: ({ classId }) => ({ classId }),
  },
  seeReportWords: { ...onOwnChild },
  seeSaidAway: {
    can: KEEPS_ATTENDANCE,
    canElsewhere: KEEPS_ATTENDANCE,
    input: ({ personId }) => ({ personId }),
  },
  seeSentMessage: { can: [...WRITES_TO_FAMILIES, "helper"], canElsewhere: [], input: copyOf },
  seeTeachers: onOwnChild,
  seeThread: {
    can: [...RECIPIENT, ...WRITES_TO_FAMILIES, "helper"],
    canElsewhere: [],
    input: copyOf,
  },
  sendMessage: {
    can: WRITES_TO_FAMILIES,
    canElsewhere: SCHOOL_WIDE,
    // Nobody in the class has this id, so it's refused to whoever got in.
    input: ({ classId }) => ({ classId, personIds: [randomUUID()], words: "Bring a jar" }),
  },
  sendToSchool: {
    can: SCHOOL_WIDE,
    canElsewhere: SCHOOL_WIDE,
    input: ({ schoolId }) => ({ schoolId, words: "No classes on Monday" }),
  },
  // Turned back on and not off, or whoever comes after has no link left.
  stopMessages: {
    ...onOwnCopy,
    input: (place, world) => ({ ...copyOf(place, world), stops: false }),
  },
  takeBackAbsence: {
    can: [...FAMILY, ...KEEPS_ATTENDANCE],
    canElsewhere: KEEPS_ATTENDANCE,
    input: ({ personId }) => ({ endsOn: "2001-01-01", personId, startsOn: "2001-01-01" }),
  },
  takeBackMessage: { can: [...WRITES_TO_FAMILIES, "helper"], canElsewhere: [], input: copyOf },
  tellAboutReading: {
    can: SCHOOL_WIDE,
    canElsewhere: SCHOOL_WIDE,
    input: ({ schoolId }) => ({ schoolId }),
  },
  writeInTalk: {
    can: [...RECIPIENT, ...WRITES_TO_FAMILIES, "helper"],
    canElsewhere: [],
    input: (place, world) => ({ ...copyOf(place, world), words: "Thank you" }),
  },
  writeToTeacher: {
    ...onOwnChild,
    input: ({ personId }) => ({ personId, teacherId: randomUUID(), words: "Hello" }),
  },
};
