import { type SchoolAction, type SchoolArea } from "./areas";

export type RoleAccess = Partial<Record<SchoolArea, SchoolAction>>;

const TEACHING: RoleAccess = {
  attendance: "change",
  classes: "see",
  contacts: "see",
  keys: "change",
  learning: "see",
  marks: "change",
  messages: "change",
  notes: "change",
  people: "see",
  teaching: "change",
  work: "change",
};

/** What every school starts with. A school changes any of them, and adds its own, in its settings. */
const READY_ROLES = {
  coordinator: {
    ...TEACHING,
    care: "change",
    classes: "change",
    health: "see",
    history: "see",
    results: "see",
    rounds: "change",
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
    keys: "change",
    marks: "see",
    messages: "change",
    people: "change",
    settings: "see",
  },
  principal: {
    attendance: "change",
    care: "change",
    classes: "change",
    contacts: "change",
    custody: "change",
    exports: "change",
    health: "change",
    history: "see",
    keys: "change",
    learning: "see",
    marks: "change",
    messages: "change",
    money: "change",
    notes: "change",
    people: "change",
    results: "change",
    roles: "change",
    rounds: "change",
    settings: "change",
    teaching: "change",
    work: "change",
  },
  substitute: {
    attendance: "change",
    classes: "see",
    keys: "change",
    learning: "see",
    notes: "change",
    people: "see",
    teaching: "change",
    work: "see",
  },
  teacher: TEACHING,
  /** A teacher alone answers for all of their own space, which has no staff, no families and no student logins. */
  teacherAlone: {
    attendance: "change",
    classes: "change",
    exports: "change",
    learning: "see",
    marks: "change",
    money: "change",
    notes: "change",
    people: "change",
    results: "change",
    settings: "change",
    teaching: "change",
    work: "change",
  },
  /** The education office of a town, over its schools. */
  townOffice: {
    classes: "see",
    history: "see",
    people: "see",
    results: "change",
    rounds: "change",
    schools: "change",
    settings: "see",
  },
} as const satisfies Record<string, RoleAccess>;

export type ReadyRole = keyof typeof READY_ROLES;

const ready: Partial<Record<string, RoleAccess>> = READY_ROLES;

/** A school's own word on a role wins whole, so what it took away never comes back with ours. */
export function getRoleAccess({
  role,
  roles,
}: {
  role: string;
  /** The school's own, from its settings. */
  roles: Partial<Record<string, { access: RoleAccess }>>;
}): RoleAccess {
  return roles[role]?.access ?? ready[role] ?? {};
}
