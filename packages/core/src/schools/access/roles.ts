import { type SchoolAction, type SchoolArea } from "./areas";

export type RoleAccess = Partial<Record<SchoolArea, SchoolAction>>;

const EVERYTHING: RoleAccess = {
  attendance: "change",
  care: "change",
  classes: "change",
  contacts: "change",
  custody: "change",
  exports: "change",
  health: "change",
  history: "see",
  learning: "see",
  marks: "change",
  messages: "change",
  money: "change",
  notes: "change",
  people: "change",
  results: "see",
  roles: "change",
  settings: "change",
  support: "change",
  teaching: "change",
  work: "change",
};

const TEACHING: RoleAccess = {
  attendance: "change",
  classes: "see",
  contacts: "see",
  learning: "see",
  marks: "change",
  messages: "change",
  notes: "change",
  people: "see",
  teaching: "change",
  work: "change",
};

/** What every school starts with. A school changes any of them, and adds its own, in its settings. */
export const READY_ROLES = {
  coordinator: {
    ...TEACHING,
    care: "change",
    classes: "change",
    health: "see",
    history: "see",
    results: "see",
    support: "change",
  },
  counselor: {
    attendance: "see",
    care: "change",
    classes: "see",
    contacts: "see",
    health: "see",
    learning: "see",
    messages: "change",
    notes: "change",
    people: "see",
    support: "change",
  },
  finance: { money: "change", settings: "see" },
  office: {
    attendance: "change",
    care: "see",
    classes: "change",
    contacts: "change",
    custody: "change",
    exports: "change",
    health: "change",
    history: "see",
    marks: "see",
    messages: "change",
    people: "change",
    settings: "see",
  },
  principal: EVERYTHING,
  substitute: {
    attendance: "change",
    classes: "see",
    learning: "see",
    notes: "change",
    people: "see",
    teaching: "change",
    work: "see",
  },
  teacher: TEACHING,
  /** A teacher alone answers for everything in their own space. */
  teacherAlone: EVERYTHING,
  /** The education office of a town, over its schools. */
  townOffice: { classes: "see", history: "see", people: "see", results: "see", settings: "see" },
} as const satisfies Record<string, RoleAccess>;

export type ReadyRole = keyof typeof READY_ROLES;

const ready: Partial<Record<string, RoleAccess>> = READY_ROLES;

/** A school's own word on a role wins whole, so what it took away never comes back with ours. */
export function getRoleAccess({
  changes,
  role,
}: {
  changes: Partial<Record<string, RoleAccess>>;
  role: string;
}): RoleAccess {
  return changes[role] ?? ready[role] ?? {};
}

/** What someone's own role lets them change here, for a change that writes in more than one area. */
export function canChange({
  areas,
  role,
  roles,
}: {
  areas: readonly SchoolArea[];
  role: string;
  /** The school's own word on its roles. */
  roles: Partial<Record<string, { access: RoleAccess }>>;
}): boolean {
  const access = getRoleAccess({
    changes: Object.fromEntries(
      Object.entries(roles).map(([name, change]) => [name, change?.access]),
    ),
    role,
  });

  return areas.every((area) => access[area] === "change");
}
