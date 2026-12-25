import { type TeamsAssignment, type TeamsWork } from "@zoonk/db";
import { type HeldRow, type MonthRow, type NewPerson } from "../../path/_utils/month-start";

export type PlannedAssignment = Pick<
  TeamsAssignment,
  | "createdAt"
  | "dueInDays"
  | "dueOn"
  | "everyMonths"
  | "forEveryone"
  | "id"
  | "kind"
  | "language"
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
  personIds: ReadonlySet<string>;
};

export type PlannedWork = Pick<
  TeamsWork,
  | "assignmentId"
  | "createdAt"
  | "doneOn"
  | "dueOn"
  | "id"
  | "kind"
  | "round"
  | "situationId"
  | "startedOn"
  | "trainingId"
  | "trainingVersion"
> & { language: string | null; row: HeldRow | null };

type PlannedProof = {
  doneOn: Date;
  trainingId: string;
  validUntil: Date | null;
  /** Of a course taken here, in an earlier stay. One from somewhere else has none. */
  version?: number;
};

export type PlannedPerson = NewPerson & {
  proofs: readonly PlannedProof[];
  since: Date;
  /** Every time they were there, for what was only for whoever was. */
  stays: readonly { fromDay: Date; toDay: Date | null }[];
  works: readonly PlannedWork[];
};
