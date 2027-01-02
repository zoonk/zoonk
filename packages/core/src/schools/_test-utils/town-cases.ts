import { randomUUID } from "node:crypto";
import { AGREEMENT_VERSION } from "../schools/agreement-version";
import { type CapabilityCase } from "./capability-cases";
import { type SchoolWorld, type WorldPlace } from "./school-world";

/** Nobody at a school of a town, its principal included, has a say in the town. */
const OF_THE_TOWN = { can: ["townOffice"], canElsewhere: ["townOffice"] } as const;

const OF_THE_SCHOOL = { can: ["principal"], canElsewhere: ["principal"] } as const;

/** The town a school is in. One in no town is asked about as if it were one. */
const townOf = ({ schoolId }: WorldPlace, { home, sibling, townId }: SchoolWorld) =>
  [home.schoolId, sibling.schoolId].includes(schoolId) ? townId : schoolId;

/** How schools come in to a town and leave it. Whoever may is refused what isn't there, so nothing here moves. */
export const TOWN_CASES: Partial<Record<string, CapabilityCase>> = {
  acceptTownAgreement: {
    ...OF_THE_TOWN,
    input: (place, world) => ({
      acceptedAs: "Head of education",
      name: "Tess Moreau",
      schoolId: townOf(place, world),
      version: AGREEMENT_VERSION,
    }),
  },
  addTownSchools: {
    ...OF_THE_TOWN,
    input: (place, world) => ({ names: [], officialSchoolIds: [], schoolId: townOf(place, world) }),
  },
  answerTown: {
    ...OF_THE_SCHOOL,
    input: ({ schoolId }) => ({ isYes: true, schoolId, townId: randomUUID() }),
  },
  endTownSchool: {
    ...OF_THE_TOWN,
    input: (place, world) => ({ insideId: randomUUID(), schoolId: townOf(place, world) }),
  },
  findTownSchools: {
    ...OF_THE_TOWN,
    input: (place, world) => ({ inTown: null, schoolId: townOf(place, world), typed: "" }),
  },
  inviteTownLeader: {
    ...OF_THE_TOWN,
    input: ({ schoolId }) => ({ email: null, name: "Rosa Lira", schoolId }),
  },
  leaveTown: { ...OF_THE_SCHOOL, input: ({ schoolId }) => ({ schoolId, townId: randomUUID() }) },
  letSchoolIn: {
    ...OF_THE_TOWN,
    input: (place, world) => ({
      insideId: randomUUID(),
      isYes: true,
      schoolId: townOf(place, world),
      seen: { email: "rosa@example.com", name: "Rosa Lira" },
    }),
  },
  seeTown: { ...OF_THE_SCHOOL, input: ({ schoolId }) => ({ schoolId }) },
  seeTownStart: { ...OF_THE_TOWN, input: (place, world) => ({ schoolId: townOf(place, world) }) },
};
