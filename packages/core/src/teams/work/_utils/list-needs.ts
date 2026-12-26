import {
  type TeamsAssignment,
  type TeamsCompany,
  type TeamsOwnPart,
  type TeamsTraining,
  type TeamsWork,
} from "@zoonk/db";
import { isSignedOnPaper } from "../../../requirements/certificate-fields";
import { listAnswers } from "../../../requirements/claims";
import { listGroups } from "../../../requirements/clocks";
import { isTaughtHere } from "../../../requirements/course-hours";
import { type LawCard } from "../../../requirements/requirement-contract";
import { type LawReader, holdsFor } from "../../../requirements/where";
import { readCompanyWords } from "../../required/company-part";
import { type WorkNeed, signatureSchema } from "../work-facts";

const SECONDS_PER_MINUTE = 60;

export type FinishedWork = Pick<
  TeamsWork,
  "confirmedById" | "kind" | "practicedOn" | "result" | "signature" | "taughtOn"
>;

export type NeedsInput = {
  assignment: Pick<TeamsAssignment, "checkerId">;
  card: LawCard | null;
  company: Pick<TeamsCompany, "callsOn" | "chatsOn">;
  channels: readonly string[] | null;
  hasEditions: boolean;
  isFirstTime: boolean;
  isTicked: boolean;
  /** False for a law's course we're still writing, which somebody teaches in a room until then. */
  isWritten: boolean;
  parts: readonly Pick<TeamsOwnPart, "doneAt" | "isCheck" | "isOptional" | "seconds">[];
  reader: LawReader;
  training: Pick<TeamsTraining, "companyFacts" | "mark" | "policyHash"> | null;
  work: FinishedWork;
};

/** With calls off, what was given by phone works by chat. With both off, a course counts without it. */
function canPractice({
  channels,
  company: { callsOn, chatsOn },
}: Pick<NeedsInput, "channels" | "company">): boolean {
  return channels !== null && (chatsOn || (callsOn && channels.includes("phone")));
}

export function leastSeconds({
  card,
  isFirstTime,
  reader,
}: Pick<NeedsInput, "card" | "isFirstTime" | "reader">): number | null {
  const other = isFirstTime ? "again" : "first";

  // Whoever is in two groups, as whoever leads people is, takes the longer of the two.
  const minutes = (card ? listGroups(card, reader) : []).flatMap(({ lasts }) =>
    listAnswers(
      lasts.filter((one) => one.kind !== "says" || one.round !== other),
      reader,
    ).flatMap((clause) =>
      clause.kind === "says" && typeof clause.minutes === "number" ? [clause.minutes] : [],
    ),
  );

  return minutes.length > 0 ? Math.max(...minutes) * SECONDS_PER_MINUTE : null;
}

export function countSeconds(parts: readonly Pick<TeamsOwnPart, "seconds">[]): number {
  return parts.reduce((sum, { seconds }) => sum + seconds, 0);
}

/** Ours is for every company, and theirs is about this one, so the last questions come after both. */
function mustReadWords({ training, work }: Pick<NeedsInput, "training" | "work">): boolean {
  const written = training && readCompanyWords(training);
  const read = signatureSchema.safeParse(work.signature).data?.words;
  return Boolean(written) && (read?.of ?? read?.textHash) !== written?.hash;
}

function listLessonNeeds(input: NeedsInput): (WorkNeed | false)[] {
  const { card, parts, training, work } = input;
  const least = leastSeconds(input);
  const hasPassed = work.result === "passed";

  // Whoever began it keeps the lessons they began, so a mark somebody sets later isn't theirs to reach.
  // One somebody took out is nobody's to pass.
  const hasCheck =
    training?.mark !== null && (parts.length === 0 || parts.some(({ isCheck }) => isCheck));

  const needed = parts.filter(({ isCheck, isOptional }) => !isCheck && !isOptional);
  const isRead = parts.length > 0 && needed.every(({ doneAt }) => doneAt);
  // Whoever already knows it opens the check first. What a law asks is the lessons themselves, for everybody.
  const knewIt = hasPassed && card === null;

  return [
    !isRead && !knewIt && "lessons",
    mustReadWords(input) && "companyWords",
    hasCheck && !hasPassed && "check",
    least !== null && countSeconds(parts) < least && "time",
  ];
}

function listSigningNeeds({ card, reader, training, work }: NeedsInput): (WorkNeed | false)[] {
  const signature = signatureSchema.safeParse(work.signature).data;
  const signed = signature?.policy;
  const policy = training?.policyHash ?? null;

  return [
    policy !== null && (signed?.of ?? signed?.textHash) !== policy && "signature",
    isSignedOnPaper(card, reader) && !signature?.sheet && "signedSheet",
  ];
}

function listTrainingNeeds(input: NeedsInput): (WorkNeed | false)[] {
  const { card, hasEditions, isWritten, reader, training, work } = input;
  // Whoever was in the room had the lessons of a company's own course there. A law's still asks for the ones on it.
  const hadItThere = card === null && Boolean(work.taughtOn);
  const isRead = hasEditions || (card !== null && isWritten && isTaughtHere(card, reader));
  // A handbook to sign is the document alone.
  const isOnlySigned = !hasEditions && card === null && Boolean(training?.policyHash);

  const inPerson = card?.asks.some(
    (line) => line.by === "person" && holdsFor(line, reader) === "yes",
  );

  const practice = canPractice(input) && !work.practicedOn && "practice";
  const reading = isRead && !hadItThere ? listLessonNeeds(input) : [];
  // The conversation opens a course. Whoever left it for later still reads the company's words once the lessons are over.
  const isWordsNext = reading.includes("companyWords") && !reading.includes("lessons");

  return [
    !isWordsNext && practice,
    ...reading,
    isWordsNext && practice,
    ((!isRead && !isOnlySigned) || inPerson === true) && !work.taughtOn && "inPerson",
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

export function listNeeds(input: NeedsInput): WorkNeed[] {
  return NEEDS[input.work.kind](input).filter((need) => need !== false);
}

const BY_OTHERS: ReadonlySet<WorkNeed> = new Set(["inPerson", "signedSheet"]);

/**
 * Whether the next thing of a course is for whoever has it to do. A class is for somebody to teach and a sheet for the
 * company to print, so until then nothing waits for them.
 */
export function isTheirTurn(needs: readonly WorkNeed[]): boolean {
  const [next] = needs;
  return next !== undefined && !BY_OTHERS.has(next);
}

const NOTHING_DONE: Pick<NeedsInput, "assignment" | "isFirstTime" | "isTicked" | "parts" | "work"> =
  {
    assignment: { checkerId: null },
    isFirstTime: true,
    isTicked: false,
    parts: [],
    work: {
      confirmedById: null,
      kind: "training",
      practicedOn: null,
      result: null,
      signature: null,
      taughtOn: null,
    },
  };

/** Somebody has to teach it, and there's nothing of it on a screen. The same for everybody, however far they are. */
export function isTaughtInPerson(training: Omit<NeedsInput, keyof typeof NOTHING_DONE>): boolean {
  const needs = listNeeds({ ...training, ...NOTHING_DONE });
  return needs.includes("inPerson") && !needs.includes("lessons") && !needs.includes("practice");
}
