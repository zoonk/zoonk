import { type CapabilityCase, type OwnCase } from "./capability-case";

const WRITE = ["maya", "victor", "writer"] as const;
const LEAD = ["elena", "leo", "maya", "victor"] as const;
const THEIR_LEAD = ["leo", "maya", "victor"] as const;

/** Somebody new, and the month they get. */
export const PATH_CASES: Partial<Record<string, CapabilityCase>> = {
  answerForWhoTheyLead: {
    can: THEIR_LEAD,
    elsewhere: ({ checkOf }) => ({ answer: "notYet", workId: checkOf("elena") }),
    input: ({ checkOf }) => ({ answer: "notYet", workId: checkOf("priya") }),
  },
  changeBuddy: {
    can: THEIR_LEAD,
    elsewhere: ({ people }) => ({
      buddy: { id: people.marcus.id, until: "2099-01-08" },
      personId: people.carla.id,
    }),
    input: ({ people }) => ({
      buddy: { id: people.marcus.id, until: "2099-01-08" },
      personId: people.nina.id,
    }),
  },
  changePath: {
    can: WRITE,
    input: ({ pathId }) => ({
      change: {
        kind: "row",
        thing: { day: 2, kind: "do", who: null, words: "Read the price list" },
      },
      pathId,
    }),
  },
  // Somebody was given it, which whoever may drop one hears.
  dropPath: { can: WRITE, input: ({ pathId }) => ({ pathId }) },
  givePath: {
    can: THEIR_LEAD,
    elsewhere: ({ groupId, pathId }) => ({
      pathId,
      to: { groupIds: [groupId("Warehouse")], kind: "groups" },
    }),
    input: ({ groupId, pathId }) => ({
      pathId,
      to: { groupIds: [groupId("Support")], kind: "groups" },
    }),
  },
  listNewPeople: { can: LEAD, elsewhere: () => ({}), input: () => ({}) },
  listPaths: { can: WRITE, input: () => ({}) },
  makePath: { can: WRITE, input: () => ({ from: { kind: "ready", readyId: "shop" } }) },
  sayAway: {
    can: THEIR_LEAD,
    elsewhere: ({ people }) => ({ away: null, personId: people.carla.id }),
    input: ({ people }) => ({ away: null, personId: people.nina.id }),
  },
  seeFirstMonth: {
    can: THEIR_LEAD,
    elsewhere: ({ people }) => ({ personId: people.carla.id }),
    input: ({ people }) => ({ personId: people.nina.id }),
  },
  seePath: { can: WRITE, input: ({ pathId }) => ({ pathId }) },
  stopPath: {
    can: THEIR_LEAD,
    elsewhere: ({ groupId, pathId }) => ({
      from: { groupId: groupId("Warehouse"), kind: "group" },
      pathId,
    }),
    input: ({ groupId, pathId }) => ({
      from: { groupId: groupId("Support"), kind: "group" },
      pathId,
    }),
  },
};

export const OWN_PATH_CASES: Partial<Record<string, OwnCase>> = {
  answerForNewPerson: {
    input: ({ checkOf }, persona) => ({ answer: "notYet", workId: checkOf(persona) }),
    isAboutTheirs: true,
  },
  seeMyMonth: { input: () => ({}), isAboutTheirs: false },
  seeNewPeopleToMe: { input: () => ({}), isAboutTheirs: false },
};
