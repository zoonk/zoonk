import { type TeamsAssignment, type TeamsWork } from "@zoonk/db";
import { type HeldRow, type MonthRow, type NewPerson } from "../../path/_utils/month-start";

export type PlannedAssignment = Pick<
  TeamsAssignment,
  | "apart"
  | "createdAt"
  | "dueInDays"
  | "dueInMonths"
  | "dueOn"
  | "everyMonths"
  | "forEveryone"
  | "id"
  | "kind"
  | "language"
  | "lawGroup"
  | "newsVersion"
  | "situationId"
  | "trainingId"
  | "whoeverJoins"
> & {
  /** When its day was picked, or that same day when nobody changed it. */
  datedOn: Date;
  givenOn: Date;
  groupIds: ReadonlySet<string>;
  month: MonthRow | null;
  /** The month and day its law's own year opens for everybody, where it has one. */
  season: string | null;
  personIds: ReadonlySet<string>;
};

export type PlannedWork = Pick<
  TeamsWork,
  | "assignmentId"
  | "createdAt"
  | "doneOn"
  | "dueOn"
  | "id"
  | "isDayPicked"
  | "kind"
  | "lawGroup"
  | "round"
  | "situationId"
  | "startedOn"
  | "trainingId"
  | "trainingVersion"
> & { language: string | null; row: HeldRow | null; validUntil: Date | null };

type PlannedProof = {
  doneOn: Date;
  /** Taken here, in an earlier stay. */
  isOurs: boolean;
  lawGroup: string | null;
  trainingId: string;
  validUntil: Date | null;
  /** One from somewhere else has none. */
  version?: number;
};

export type PlannedPerson = NewPerson & {
  proofs: readonly PlannedProof[];
  since: Date;
  /** Every time they were there, for what was only for whoever was. */
  stays: readonly { fromDay: Date; toDay: Date | null }[];
  /** The day a message about something given now leaves, by the company's clock. */
  toldOn: Date;
  works: readonly PlannedWork[];
};
