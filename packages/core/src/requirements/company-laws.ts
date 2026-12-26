import {
  type Reach,
  type RequirementFacts,
  decideClause,
  decideConditions,
  decideGroup,
  decideReach,
} from "./applies-to";
import { listAnswers } from "./claims";
import { getLawQuestionKey } from "./law-question-key";
import {
  ACTIVITIES,
  type Activity,
  type LawCard,
  type RequirementCondition,
  type RequirementPlace,
  isWorkplace,
} from "./requirement-contract";
import { lawCards } from "./requirements";
import { type MissingFact, decidePlace } from "./where";

export type CompanyLaw = {
  card: LawCard;
  isOrdered: boolean;
  isUnsure: boolean;
  /** What would settle it, while it's unsure. */
  missing: readonly MissingFact[];
  /** The day it starts, for one that hadn't when we read it. */
  since: string | null;
};

export type LawQuestion = ActivityQuestion | Exclude<MissingFact, { kind: "does" }>;

/** `more`: what goes with something the company picked and it didn't pick too, so one tick never stands for a no. */
type ActivityQuestion = {
  about: "more" | "tasks" | "workplaces";
  kind: "does";
  options: Activity[];
};

/** Whoever picks the first may take the others for said. */
const GOES_WITH: Partial<Record<Activity, readonly Activity[]>> = {
  buildingWork: ["couldFall", "heightsOver2Meters", "oldBuildings", "tools", "vibration"],
  callCenter: ["longScreenDays", "screens"],
  cleansBuildings: ["chemicals", "buildingWork"],
  healthCare: ["careForPeople", "touchesBlood", "screens"],
  hotel: ["food", "alcohol"],
  machines: ["loudNoise", "tools", "vibration"],
  nightlife: ["alcohol"],
  office: ["longScreenDays", "screens"],
  protectiveEquipment: ["respirators"],
  restaurantOrBar: ["food", "alcohol", "openFood", "tools"],
  retail: ["tools"],
  warehouse: ["lifting", "forklifts"],
};

/**
 * The cheapest to answer come first, and one that settles a law spares the ones after it: whoever says there's
 * a CIPA isn't asked for the risk grade.
 */
const QUESTION_ORDER: readonly MissingFact["kind"][] = [
  "region",
  "does",
  "city",
  "is",
  "count",
  "riskGrade",
];

type Subject = LawCard["subject"];

/** Where a place has no law on the first one, these hold what it does say about it. */
const NEAR_SUBJECTS: Partial<Record<Subject, readonly Subject[]>> = {
  fire: ["firstAid"],
  forklifts: ["machines"],
  harassment: ["sexualViolence", "equalTreatment"],
  heights: ["machines"],
  jobSafety: ["safetyBasics"],
  sexualViolence: ["harassment"],
};

export type LawHere =
  | { card: LawCard; kind: "here" }
  | { country: string; kind: "askRegion" }
  | { kind: "none" };

/** The subject first, then what else may stand for it where a place has no law on it. */
export function listNearSubjects(subject: Subject): Subject[] {
  return [subject, ...(NEAR_SUBJECTS[subject] ?? [])];
}

/**
 * A subject's course is another one in each place, so one picked before a company's place was known is picked
 * again with this. `none`: we have no card on it for that place, so nothing of ours stands in for its law.
 */
export function findLawHere({ subject }: LawCard, place: RequirementPlace): LawHere {
  const found = listNearSubjects(subject).map((one): LawHere => {
    const cards = lawCards.filter((card) => card.subject === one);
    const card = cards.find(({ places }) => decidePlace(places, place) === true);

    if (card) {
      return { card, kind: "here" };
    }

    return cards.some(({ places }) => decidePlace(places, place) !== false)
      ? { country: place.country, kind: "askRegion" }
      : { kind: "none" };
  });

  return found.find(({ kind }) => kind !== "none") ?? { kind: "none" };
}

/** We couldn't read or settle its text, so it's never said to be asked of a company, nor left out. */
function isOpenQuestion({ basis }: LawCard): boolean {
  return basis === "maybe";
}

function decideOrder({ basis, orderedFor }: LawCard, facts: RequirementFacts) {
  if (basis === "law" || !orderedFor) {
    return { reaches: basis === "law" ? "yes" : "no" } as const;
  }

  return decideConditions(
    orderedFor.map((clause) => clause.for),
    facts,
  );
}

/** For a law that may reach this company too. What isn't known doesn't count as an order. */
export function isOrderedFor(card: LawCard, facts: RequirementFacts): boolean {
  return decideOrder(card, facts).reaches === "yes" && decideReach(card, facts).reaches !== "no";
}

export function isAskedOf(card: LawCard, facts: RequirementFacts): boolean {
  return decideReach(card, facts).reaches === "yes" && isOrderedFor(card, facts);
}

/** What a law orders comes before what it may, and that before what's only wise. */
function rankLaw({ isOrdered, isUnsure }: CompanyLaw): number {
  return Number(!isOrdered) * 2 + Number(isUnsure);
}

/** One group it already asks for is enough for it to have started. */
function findStart({ groups }: LawCard, facts: RequirementFacts): string | null {
  const starts = groups
    .filter((group) => decideGroup(group, facts).reaches !== "no")
    .map(({ since }) => since);

  const days = starts.filter((since) => since !== undefined);
  return days.length === starts.length ? (days.toSorted()[0] ?? null) : null;
}

export function listCompanyLaws(facts: RequirementFacts): CompanyLaw[] {
  const laws = lawCards.flatMap((card): CompanyLaw[] => {
    const reach = decideReach(card, facts);
    // One that may order it is a maybe too, never only good advice.
    const order = decideOrder(card, facts);

    return reach.reaches === "no"
      ? []
      : [
          {
            card,
            isOrdered: isOpenQuestion(card) || order.reaches !== "no",
            isUnsure:
              isOpenQuestion(card) || [order, reach].some(({ reaches }) => reaches === "maybe"),
            missing: listMissing([reach, order]),
            since: findStart(card, facts),
          },
        ];
  });

  return laws.toSorted((one, other) => rankLaw(one) - rankLaw(other));
}

/** Where people work first, then what they do, and last what may go with it. */
function toActivityQuestion(
  open: readonly Activity[],
  { does = {} }: RequirementFacts,
): LawQuestion {
  const workplaces = open.filter((activity) => isWorkplace(activity));

  if (workplaces.length > 0) {
    return { about: "workplaces", kind: "does", options: workplaces };
  }

  const beside = listBeside(ACTIVITIES.filter((activity) => does[activity]));
  const isMore = open.every((activity) => beside.has(activity));
  return { about: isMore ? "more" : "tasks", kind: "does", options: [...open] };
}

function listBeside(done: readonly Activity[]): ReadonlySet<Activity> {
  return new Set(done.flatMap((activity) => GOES_WITH[activity] ?? []));
}

/**
 * What not picking one says: no, unless it goes with something they did pick, which `more` then asks by itself. Whoever
 * isn't sure of the rest said nothing of it.
 */
export function readPicked({
  about,
  does,
  isUnsure,
  options,
  picked,
}: Pick<ActivityQuestion, "about" | "options"> & {
  /** Everything it said before. */
  does: readonly Activity[];
  isUnsure: boolean;
  picked: readonly Activity[];
}): Partial<Record<Activity, boolean>> {
  const isPicked = new Set(picked);
  const beside = listBeside([...does, ...picked]);

  const said = options.filter(
    (activity) =>
      isPicked.has(activity) || (!isUnsure && (about === "more" || !beside.has(activity))),
  );

  return Object.fromEntries(said.map((activity) => [activity, isPicked.has(activity)]));
}

function listMissing(reaches: readonly Reach[]): MissingFact[] {
  const missing = reaches.flatMap((one) => (one.reaches === "maybe" ? one.missing : []));
  return [...new Map(missing.map((fact) => [getLawQuestionKey(fact), fact])).values()];
}

/** What would decide whether a law, or a group of the people it names, is about this company. */
function listOpenReach(card: LawCard, facts: RequirementFacts): MissingFact[] {
  const groups = card.groups.map((group) => decideGroup(group, facts));
  return listMissing([decideReach(card, facts), ...groups]);
}

type Clause = { for?: RequirementCondition };

/** What would decide a line of it, a date or what to keep. */
function listOpenLines(card: LawCard, facts: RequirementFacts): MissingFact[] {
  const { asks, before, cost, groups, online, proof } = card;

  const lines: Clause[] = [...asks, ...before, ...cost, ...proof.keeps, ...proof.keepFor].filter(
    (clause: Clause) => decideClause(clause.for, facts) !== "no",
  );

  const theirs = groups
    .filter((group) => decideGroup(group, facts).reaches !== "no")
    .flatMap(({ again, first, holds, id, lasts, starts }) => {
      const own = { ...facts, groups: [id] };

      const answers = [again, first, holds, lasts].flatMap((claim) =>
        listAnswers<Clause & (typeof claim)[number]>(claim, own),
      );

      return [...answers, ...starts];
    });

  const open = [...lines, ...listAnswers(online, facts), ...theirs].flatMap(
    (clause: Clause) => clause.for ?? [],
  );

  return listMissing(open.map((condition) => decideConditions([condition], facts)));
}

function byMostLaws(missing: readonly MissingFact[]): MissingFact[] {
  return [...Map.groupBy(missing, (fact) => getLawQuestionKey(fact)).values()]
    .toSorted((one, other) => other.length - one.length)
    .flatMap(([fact]) => fact ?? []);
}

/**
 * One question at a time, since an answer can make the rest unnecessary. Of two as cheap, what may add a law comes
 * before what only makes one an order, that before what only changes a line, and then the one more laws turn on.
 * `skipped` are the ones the company doesn't know. Null: nothing left would change the list.
 */
export function getNextLawQuestion(
  facts: RequirementFacts,
  skipped: ReadonlySet<string> = new Set(),
): LawQuestion | null {
  const here = lawCards.filter((card) => decideReach(card, facts).reaches !== "no");

  const steps = [
    here.flatMap((card) => listOpenReach(card, facts)),
    here.flatMap((card) => listMissing([decideOrder(card, facts)])),
    here.flatMap((card) => listOpenLines(card, facts)),
  ].map((missing) => missing.filter((fact) => !skipped.has(getLawQuestionKey(fact))));

  const [reach = [], order = [], lines = []] = steps.map((missing) => byMostLaws(missing));
  const onList = [...reach, ...order];
  const open = onList.length > 0 ? onList : lines;
  const next = QUESTION_ORDER.flatMap((kind) => open.filter((fact) => fact.kind === kind))[0];

  // Every kind of work is on one list, whatever it changes, so it's shown once.
  const activities = [...onList, ...lines].flatMap((fact) =>
    fact.kind === "does" ? [fact.activity] : [],
  );

  return next?.kind === "does"
    ? toActivityQuestion([...new Set(activities)], facts)
    : (next ?? null);
}
