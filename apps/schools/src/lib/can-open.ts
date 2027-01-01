import { type MySchool, type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";

/** How the school works is the principal's, and its year is whoever keeps its classes'. */
export const canChangeRules = ({ settings }: SchoolAreas) => settings === "change";
export const canKeepClasses = ({ classes }: SchoolAreas) => classes === "change";
/** Whoever may take the school's records out reads where they are and how long they stay. */
export const canTakeRecords = ({ exports }: SchoolAreas) => exports !== undefined;

/** A town's office brings its own schools, and nobody else has any to bring. */
export const canAddSchools = ({ schools }: SchoolAreas) => schools === "change";

export const canSeeContract = ({ money }: SchoolAreas) => money !== undefined;

/** Whoever only pays has nothing else here, so the plan is their Today. */
export const onlySeesMoney = (areas: SchoolAreas) =>
  canSeeContract(areas) &&
  Object.keys(areas).every((area) => area === "money" || area === "settings");

/** Whether the settings have any page for this person. */
export const canOpenSettings = (areas: SchoolAreas) =>
  canChangeRules(areas) ||
  canKeepClasses(areas) ||
  (canSeeContract(areas) && !onlySeesMoney(areas)) ||
  canTakeRecords(areas) ||
  areas.roles !== undefined ||
  areas.history !== undefined;

/** What we write is there only with the plan that has it. */
export const canUseLibrary = (
  { teaching }: SchoolAreas,
  { hasLessons }: Pick<MySchool, "hasLessons">,
) => hasLessons && teaching === "change";

/**
 * How students log in and whom they can ask for. For a teacher alone both are settled with our team, when they ask to
 * let their students in.
 */
export const canSetStudentLogins = ({ keys, roles }: SchoolAreas) =>
  keys !== undefined && roles !== undefined;

/** Whether there's any number of the school they may hear. */
export function canAsk(areas: SchoolAreas | undefined, { kind }: Pick<MySchool, "kind">) {
  const { attendance, marks, people, results } = areas ?? {};

  // Each question is about one school's own classes, and a town has none.
  return kind !== "network" && ([attendance, people, results].some(Boolean) || marks === "change");
}

/** Whoever looks after the school itself has everybody in it where a teacher has their classes. A town has schools. */
export const runsSchool = (
  { classes, people, teaching }: SchoolAreas,
  { kind }: Pick<MySchool, "kind">,
) =>
  kind === "school" &&
  people !== undefined &&
  (people === "change" || classes === "change" || teaching !== "change");

/** A family has two pages, and nothing on them to look for. Neither has whoever only pays. */
export const canSearch = ({
  areas = {},
  isStudent = false,
  isYoung = false,
}: {
  areas?: SchoolAreas;
  isStudent?: boolean;
  /** A child who doesn't read yet can't type what to look for. */
  isYoung?: boolean;
}) => (isStudent ? !isYoung : Object.keys(areas).length > 0 && !onlySeesMoney(areas));
