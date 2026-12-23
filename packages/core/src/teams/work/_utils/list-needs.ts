import {
  type TeamsAssignment,
  type TeamsCompany,
  type TeamsOwnPart,
  type TeamsTraining,
  type TeamsWork,
} from "@zoonk/db";
import { type Requirement } from "../../../requirements/requirement-contract";
import { type WorkNeed, signatureSchema } from "../work-facts";

const SECONDS_PER_MINUTE = 60;

export type FinishedWork = Pick<
  TeamsWork,
  "confirmedById" | "kind" | "practicedOn" | "result" | "signature" | "taughtOn"
>;

export type NeedsInput = {
  assignment: Pick<TeamsAssignment, "checkerId">;
  /** The law it answers. */
  card: Requirement | null;
  company: Pick<TeamsCompany, "callsOn" | "chatsOn">;
  /** Null when no conversation opens the course. */
  channels: readonly string[] | null;
  /** Whether the course has a language of its own to read. A law's course has ours. */
  hasEditions: boolean;
  isTicked: boolean;
  parts: readonly Pick<TeamsOwnPart, "doneAt" | "isCheck" | "isOptional" | "seconds">[];
  training: Pick<TeamsTraining, "mark" | "policyHash"> | null;
  work: FinishedWork;
};

/** With calls off, what was given by phone works by chat. With both off, a course counts without it. */
export function canPractice({
  channels,
  company: { callsOn, chatsOn },
}: Pick<NeedsInput, "channels" | "company">): boolean {
  return channels !== null && (chatsOn || (callsOn && channels.includes("phone")));
}

/**
 * The clause that holds for everybody. One that depends on who somebody is, such as more hours for whoever
 * leads, is chosen by whoever gives the course to them.
 */
function forEverybody<Clause extends { for?: unknown }>(clauses: readonly Clause[]): Clause[] {
  return clauses.filter((clause) => !clause.for);
}

export function leastSeconds(card: Requirement | null): number | null {
  const minutes = forEverybody(card?.time.minimum ?? []).flatMap((clause) =>
    clause.minutes === "companySets" ? [] : [clause.minutes],
  );

  return minutes.length > 0 ? Math.max(...minutes) * SECONDS_PER_MINUTE : null;
}

export function countSeconds(parts: readonly Pick<TeamsOwnPart, "seconds">[]): number {
  return parts.reduce((sum, { seconds }) => sum + seconds, 0);
}

/** Brazil's certificates carry a signature made by hand, on the sheet or on what's printed from the record. */
function asksSheet(card: Requirement | null): boolean {
  return (
    card?.places.some(({ country }) => country === "BR") === true &&
    forEverybody(card.proof.shows).some(({ fields }) => fields.includes("personSignature"))
  );
}

/** What's left of the lessons themselves, the ones ours answer for included. */
function listLessonNeeds({ card, parts, training, work }: NeedsInput): (WorkNeed | false)[] {
  const least = leastSeconds(card);
  const hasPassed = work.result === "passed";
  const hasCheck = training?.mark !== null || parts.some(({ isCheck }) => isCheck);
  const needed = parts.filter(({ isOptional }) => !isOptional);
  const isRead = needed.length > 0 && needed.every(({ doneAt }) => doneAt);
  // Whoever already knows it opens the check first, unless a law fixes the time.
  const knewIt = hasPassed && least === null;

  return [
    !isRead && !knewIt && "lessons",
    hasCheck && !hasPassed && "check",
    least !== null && countSeconds(parts) < least && "time",
  ];
}

function listSigningNeeds({ card, training, work }: NeedsInput): (WorkNeed | false)[] {
  const signature = signatureSchema.safeParse(work.signature).data;
  const policy = training?.policyHash ?? null;

  return [
    policy !== null && signature?.policy?.textHash !== policy && "signature",
    asksSheet(card) && !signature?.sheet && "signedSheet",
  ];
}

function listTrainingNeeds(input: NeedsInput): (WorkNeed | false)[] {
  const { card, hasEditions, work } = input;
  const hasLessons = hasEditions || (card?.lessons.length ?? 0) > 0;
  const isTaught = !hasLessons || card?.asks.some(({ by }) => by === "person") === true;

  return [
    canPractice(input) && !work.practicedOn && "practice",
    ...(hasLessons ? listLessonNeeds(input) : []),
    isTaught && !work.taughtOn && "inPerson",
    ...listSigningNeeds(input),
  ];
}

function listTaskNeeds({ assignment, isTicked, work }: NeedsInput): (WorkNeed | false)[] {
  return assignment.checkerId
    ? [!work.confirmedById && "confirmation"]
    : [!isTicked && !work.confirmedById && "tick"];
}

const NEEDS: Record<FinishedWork["kind"], (input: NeedsInput) => (WorkNeed | false)[]> = {
  // Never done: the company sees who started.
  language: () => ["tick"],
  meeting: listTaskNeeds,
  news: ({ isTicked }) => [!isTicked && "tick"],
  situation: ({ work }) => [!work.practicedOn && "practice"],
  task: listTaskNeeds,
  training: listTrainingNeeds,
};

/** Everything a work waits for. Empty, it's done. */
export function listNeeds(input: NeedsInput): WorkNeed[] {
  return NEEDS[input.work.kind](input).filter((need) => need !== false);
}
