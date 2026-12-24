import {
  type TeamsAssignment,
  type TeamsCompany,
  type TeamsOwnPart,
  type TeamsTraining,
  type TeamsWork,
} from "@zoonk/db";
import { type RequirementFacts, holdsFor, pickClause } from "../../../requirements/applies-to";
import { isSignedOnPaper } from "../../../requirements/certificate-fields";
import { isTaughtHere } from "../../../requirements/course-hours";
import { type LawCard } from "../../../requirements/requirement-contract";
import { type WorkNeed, signatureSchema } from "../work-facts";

const SECONDS_PER_MINUTE = 60;

export type FinishedWork = Pick<
  TeamsWork,
  "confirmedById" | "kind" | "practicedOn" | "result" | "signature" | "taughtOn"
>;

export type NeedsInput = {
  assignment: Pick<TeamsAssignment, "checkerId">;
  /** The law it answers. */
  card: LawCard | null;
  company: Pick<TeamsCompany, "callsOn" | "chatsOn">;
  /** Null when no conversation opens the course. */
  channels: readonly string[] | null;
  /** The company and this person, as the law asks about them. */
  facts: RequirementFacts;
  /** Whether the course has a language of its own to read. A law's course has ours. */
  hasEditions: boolean;
  /** Some laws set other hours for whoever took it before. */
  isFirstTime: boolean;
  isTicked: boolean;
  parts: readonly Pick<TeamsOwnPart, "doneAt" | "isCheck" | "isOptional" | "seconds">[];
  training: Pick<TeamsTraining, "mark" | "policyHash"> | null;
  work: FinishedWork;
};

/** With calls off, what was given by phone works by chat. With both off, a course counts without it. */
function canPractice({
  channels,
  company: { callsOn, chatsOn },
}: Pick<NeedsInput, "channels" | "company">): boolean {
  return channels !== null && (chatsOn || (callsOn && channels.includes("phone")));
}

/** The least time the law sets for this person, in seconds. */
export function leastSeconds({
  card,
  facts,
  isFirstTime,
}: Pick<NeedsInput, "card" | "facts" | "isFirstTime">): number | null {
  const other = isFirstTime ? "again" : "first";
  const clauses = card?.time.minimum.filter(({ round }) => round !== other) ?? [];
  const minutes = pickClause(clauses, facts)?.minutes ?? "companySets";
  return minutes === "companySets" ? null : minutes * SECONDS_PER_MINUTE;
}

export function countSeconds(parts: readonly Pick<TeamsOwnPart, "seconds">[]): number {
  return parts.reduce((sum, { seconds }) => sum + seconds, 0);
}

/** What's left of the lessons themselves, the ones ours answer for included. */
function listLessonNeeds(input: NeedsInput): (WorkNeed | false)[] {
  const { card, parts, training, work } = input;
  const least = leastSeconds(input);
  const hasPassed = work.result === "passed";

  // Whoever began it keeps the lessons they began, so a mark somebody sets later isn't theirs to reach.
  const hasCheck =
    parts.length > 0 ? parts.some(({ isCheck }) => isCheck) : training?.mark !== null;

  const needed = parts.filter(({ isOptional }) => !isOptional);
  const isRead = needed.length > 0 && needed.every(({ doneAt }) => doneAt);
  // A course that opens with a practice is done when the practice is, however it went. If it also waited for the
  // lessons that person missed, the company would see who did well by who finished the same day.
  const isPracticed = work.practicedOn !== null;
  // Whoever already knows it opens the check first. What a law asks is the lessons themselves, for everybody.
  const knewIt = card === null && (hasPassed || isPracticed);

  return [
    !isRead && !knewIt && "lessons",
    hasCheck && !hasPassed && "check",
    least !== null && countSeconds(parts) < least && "time",
  ];
}

function listSigningNeeds({ card, facts, training, work }: NeedsInput): (WorkNeed | false)[] {
  const signature = signatureSchema.safeParse(work.signature).data;
  const policy = training?.policyHash ?? null;

  return [
    policy !== null && signature?.policy?.textHash !== policy && "signature",
    isSignedOnPaper(card, facts) && !signature?.sheet && "signedSheet",
  ];
}

function listTrainingNeeds(input: NeedsInput): (WorkNeed | false)[] {
  const { card, facts, hasEditions, work } = input;
  const isRead = hasEditions || (card !== null && isTaughtHere(card, facts));

  const inPerson = card?.asks.some(
    (line) => line.by === "person" && (!line.for || holdsFor(line.for, facts)),
  );

  return [
    canPractice(input) && !work.practicedOn && "practice",
    ...(isRead ? listLessonNeeds(input) : []),
    (!isRead || inPerson === true) && !work.taughtOn && "inPerson",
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
