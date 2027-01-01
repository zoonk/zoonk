import { type TeamsAssignment, type TeamsProof, type TeamsWork } from "@zoonk/db";
import { type HeldRow, type MonthRow, type NewPerson } from "../../path/_utils/month-start";
import { type LawRound } from "../../required/law-reader";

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
  /** Of a course in a first month: until when somebody may have waited for it. Null for one that was always there. */
  cameOn: Date | null;
  /** When its day was picked, or that same day when nobody changed it. */
  datedOn: Date;
  givenOn: Date;
  groupIds: ReadonlySet<string>;
  /** What its law says today of when it comes back. Null for a course no law asks for. */
  law: LawRound | null;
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
  | "isDayPicked"
  | "kind"
  | "lawGroup"
  | "round"
  | "situationId"
  | "startedOn"
  | "toldAt"
  | "trainingId"
  | "trainingVersion"
> & { language: string | null; row: HeldRow | null; validUntil: Date | null };

type PlannedProof = {
  doneOn: Date;
  isEndGiven: boolean;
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
  /** All of theirs that stand, what they did here since included. */
  records: readonly Pick<TeamsProof, "doneOn" | "lawGroup" | "trainingId">[];
  since: Date;
  /** Every time they were there, for what was only for whoever was. */
  stays: readonly { fromDay: Date; toDay: Date | null }[];
  /** The day a message about something given now leaves, by the company's clock. */
  toldOn: Date;
  works: readonly PlannedWork[];
};
