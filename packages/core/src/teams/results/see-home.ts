import { type TeamsTraining, asc, db as database, foundRow } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { findLawCard } from "../../requirements/requirements";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { type TeamsActor, holdsNeed } from "../access/teams-actor";
import { hasLivePlan } from "../has-live-plan";
import { findWordsGaps, wordsGapSchema } from "../languages/words-gap";
import { countWaitingForPlan } from "../money/_utils/teams-bill-settings";
import { hereOn } from "../people/_utils/is-away";
import { readToday } from "../people/_utils/read-today";
import { shownPersonSchema } from "../people/person-look-contract";
import { type FindPicture, PICTURED_TRAINING, readPictures } from "../pictures/read-pictures";
import { practicePersonSchema, readPracticePerson } from "../pictures/read-practice-person";
import { readWaitingProposals } from "../proposals/see-proposals";
import { listLate, listMissingNeeds } from "../required/company-part";
import { listBlankCourses } from "../trainings/list-blank-courses";
import { notExcusedOn } from "../work/_utils/not-excused";
import { findTaughtInPerson } from "../work/find-taught-in-person";
import { readSignatures } from "./_utils/read-signatures";
import { findWhoseDay } from "./_utils/whose-day";
import { countStates } from "./_utils/work-state";

const CLASS_WITHIN_DAYS = 21;
const MOST_PROPOSALS = 100;
const MOST_JOINING = 100;

/** A decision about one course, which its picture says first. */
const aboutSchema = z.object({
  id: uuidSchema(),
  picture: lessonIconSchema.nullable(),
  title: z.string(),
});

const decisionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("join"),
    people: z.array(
      z.object({
        /** The one they logged in with. They typed the name. */
        email: z.string(),
        group: z.string().nullable(),
        id: uuidSchema(),
        name: z.string(),
      }),
    ),
  }),
  /** Whoever takes a course and reads a language that what the company wrote about it isn't in. */
  aboutSchema.extend({ gap: wordsGapSchema, kind: z.literal("otherLanguage") }),
  /** People somebody said yes to, who get in once the company has a plan. */
  z.object({ count: z.int(), kind: z.literal("plan") }),
  z.object({
    /** Null: whoever wrote it left their name off. */
    from: shownPersonSchema.nullable(),
    id: uuidSchema(),
    /** They say something in it is wrong. Otherwise they ask. */
    isWrong: z.boolean(),
    kind: z.literal("note"),
    title: z.string().nullable(),
    words: z.string(),
  }),
  z.object({
    from: shownPersonSchema,
    id: uuidSchema(),
    kind: z.literal("shown"),
    title: z.string().nullable(),
    who: practicePersonSchema.nullable(),
  }),
  /** Somebody at the company has to teach it. */
  aboutSchema.extend({ dueOn: z.date(), kind: z.literal("class"), toGo: z.int() }),
  /** Whoever took it and has only a name to sign, on a screen or on the sheet somebody prints. */
  z.object({
    count: z.int(),
    kind: z.literal("signatures"),
    trainings: z.array(z.object({ id: uuidSchema(), title: z.string() })),
  }),
  aboutSchema.extend({ kind: z.literal("yourPart"), left: z.int() }),
  aboutSchema.extend({ keeper: z.string().nullable(), kind: z.literal("stillRight") }),
  aboutSchema.extend({ kind: z.literal("draft"), since: z.date() }),
  z.object({
    id: uuidSchema(),
    kind: z.literal("proposal"),
    since: z.date(),
    title: z.string().nullable(),
    via: z.string().nullable(),
    what: z.enum(["course", "give", "lessons", "path", "reminder", "situation"]),
  }),
]);

export type Decision = z.output<typeof decisionSchema>;

type DecisionOf<Kind extends Decision["kind"]> = Extract<Decision, { kind: Kind }>;

async function readJoining(db: PeopleDb): Promise<DecisionOf<"join">[]> {
  const waiting = await db.query.teamsPeople.findMany({
    limit: MOST_JOINING,
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { approvedAt: { isNull: true }, leftOn: { isNull: true } },
    with: {
      groups: {
        limit: 1,
        orderBy: (row) => [asc(row.groupId), asc(row.personId)],
        with: { group: { columns: { name: true } } },
      },
    },
  });

  const people = waiting.map(({ email, groups, id, name }) => ({
    email,
    group: groups[0]?.group.name ?? null,
    id,
    name,
  }));

  return people.length > 0 ? [{ kind: "join", people }] : [];
}

async function readWaitingForPlan(
  organizationId: string,
  now: Date,
): Promise<DecisionOf<"plan">[]> {
  const count = await countWaitingForPlan(database, organizationId);
  return count > 0 && !(await hasLivePlan(organizationId, { now }))
    ? [{ count, kind: "plan" }]
    : [];
}

/** To this person alone, whoever else runs the company. */
async function readShown(db: PeopleDb, now: Date): Promise<DecisionOf<"shown">[]> {
  const shown = await db.query.teamsShownPractices.findMany({
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { answeredAt: { isNull: true }, until: { gt: now } },
    with: { person: { columns: { id: true, name: true } }, situation: true },
  });

  const lookOf = await db.findLooks(shown.map(({ personId }) => personId));

  return shown.map(({ id, person, situation }) => ({
    from: { id: person.id, look: lookOf(person.id), name: person.name },
    id,
    kind: "shown",
    title: situation?.title ?? null,
    who: situation && readPracticePerson(situation),
  }));
}

/** What a colleague asked about a course, or said is wrong in it. A lesson that helped waits for nobody. */
async function readNotes(db: PeopleDb, personId: string): Promise<DecisionOf<"note">[]> {
  const notes = await db.query.teamsNotes.findMany({
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { answeredAt: { isNull: true }, toId: personId },
  });

  const waiting = notes.filter(({ kind }) => kind !== "feedback");

  const fromIds = waiting.flatMap(({ fromId }) => fromId ?? []);

  const [titles, names, lookOf] = await Promise.all([
    db.query.teamsTrainings.findMany({
      columns: { id: true, title: true },
      where: { id: { in: waiting.flatMap(({ trainingId }) => trainingId ?? []) } },
    }),
    db.names.findMany({ where: { id: { in: fromIds } } }),
    db.findLooks(fromIds),
  ]);

  const findPerson = (id: string | null) => {
    const person = names.find((one) => one.id === id);
    return person ? { id: person.id, look: lookOf(person.id), name: person.name } : null;
  };

  return waiting.map(({ fromId, id, kind, trainingId, words }) => ({
    from: findPerson(fromId),
    id,
    isWrong: kind === "wrong",
    kind: "note",
    title: titles.find((training) => training.id === trainingId)?.title ?? null,
    words,
  }));
}

/** One that only they still have waits for nobody else: it's with what was given to them. */
async function readClasses(
  { db, personId: mine }: { db: PeopleDb; personId: string },
  today: Date,
): Promise<DecisionOf<"class">[]> {
  const works = await db.query.teamsWorks.findMany({
    columns: { doneOn: true, dueOn: true, personId: true, startedOn: true },
    // oxlint-disable-next-line zoonk/ordered-sort, sort-keys -- A related table's column can't be in a list.
    orderBy: { dueOn: "asc", training: { title: "asc" }, id: "asc" },
    where: {
      doneOn: { isNull: true },
      dueOn: { lt: new Date(today.getTime() + CLASS_WITHIN_DAYS * MS_PER_DAY) },
      person: { leftOn: { isNull: true }, ...hereOn(today) },
      training: { cardId: { isNotNull: true } },
      ...notExcusedOn(today),
    },
    with: { training: { columns: { ...PICTURED_TRAINING, id: true, title: true } } },
  });

  const [pictureOf, inPerson] = await Promise.all([
    readPictures(works.map(({ training }) => training)),
    findTaughtInPerson(db, { trainingIds: works.flatMap(({ training }) => training?.id ?? []) }),
  ]);

  return [...Map.groupBy(works, ({ training }) => training?.id ?? "").values()].flatMap((them) => {
    const [first] = them;
    const { dueOn, people } = findWhoseDay(them, today);

    return first?.training &&
      first.dueOn &&
      inPerson.has(first.training.id) &&
      them.some(({ personId }) => personId !== mine)
      ? [
          {
            dueOn: dueOn ?? first.dueOn,
            id: first.training.id,
            kind: "class" as const,
            picture: pictureOf(first.training),
            title: first.training.title,
            toGo: countStates(people).people,
          },
        ]
      : [];
  });
}

async function readOtherLanguages(db: PeopleDb, now: Date): Promise<DecisionOf<"otherLanguage">[]> {
  const { languages } = foundRow(await db.query.teamsCompanies.findFirst());
  const gaps = await findWordsGaps(db, { main: languages[0] ?? DEFAULT_LOCALE, now });

  const trainings = await db.query.teamsTrainings.findMany({
    columns: { ...PICTURED_TRAINING, id: true, title: true },
    orderBy: (row) => [asc(row.title), asc(row.id)],
    where: { id: { in: [...gaps.keys()] } },
  });

  const pictureOf = await readPictures(trainings);

  return trainings.flatMap((training) => {
    const { id, title } = training;
    const gap = gaps.get(id);
    const readers = gap?.readers.filter(({ state }) => state === "missing") ?? [];

    return gap && readers.length > 0
      ? [
          {
            gap: { ...gap, readers },
            id,
            kind: "otherLanguage" as const,
            picture: pictureOf(training),
            title,
          },
        ]
      : [];
  });
}

type HomeTraining = Pick<
  TeamsTraining,
  "askKeeperOn" | "cardId" | "createdAt" | "iconId" | "id" | "keeperId" | "state" | "title"
> &
  Parameters<typeof listLate>[1] & {
    editions: readonly { courseId: string }[];
    keeper: { name: string } | null;
  };

type CourseDecision = DecisionOf<"draft" | "stillRight" | "yourPart">;

function toCourseDecision(
  training: HomeTraining,
  { blank, pictureOf, today }: { blank: ReadonlySet<string>; pictureOf: FindPicture; today: Date },
): CourseDecision[] {
  const { askKeeperOn, cardId, createdAt: since, editions, id, keeper, state, title } = training;
  const card = cardId && editions.length === 0 ? findLawCard(cardId) : null;
  const about = { id, picture: pictureOf(training), title };

  if (state === "draft") {
    if (editions.some(({ courseId }) => blank.has(courseId))) {
      return [];
    }

    return card
      ? [{ ...about, kind: "yourPart", left: listMissingNeeds(card, training).length }]
      : [{ ...about, kind: "draft", since }];
  }

  const late = card ? listLate(card, training).length : 0;

  if (late > 0) {
    return [{ ...about, kind: "yourPart", left: late }];
  }

  return askKeeperOn && askKeeperOn <= today
    ? [{ ...about, keeper: keeper?.name ?? null, kind: "stillRight" }]
    : [];
}

/** Whoever keeps a course right is asked about it, and whoever writes has what isn't ready too. */
function isTheirs(
  { kind }: CourseDecision,
  { keeperId, personId, role }: Pick<TeamsActor, "personId" | "role"> & { keeperId: string | null },
): boolean {
  if (holdsNeed({ leads: [], role }, "runs")) {
    return true;
  }

  return kind === "stillRight"
    ? keeperId === personId
    : kind === "draft" && holdsNeed({ leads: [], role }, "writes");
}

async function readCourses(
  { actor, db }: { actor: TeamsActor; db: PeopleDb },
  today: Date,
): Promise<CourseDecision[]> {
  const trainings = await db.query.teamsTrainings.findMany({
    orderBy: (row) => [asc(row.title), asc(row.id)],
    where: {
      OR: [
        { state: "draft" },
        { OR: [{ askKeeperOn: { lte: today } }, { cardId: { isNotNull: true } }], state: "ready" },
      ],
    },
    with: {
      editions: { columns: { courseId: true, id: true } },
      keeper: { columns: { id: true, name: true } },
    },
  });

  const [blank, pictureOf] = await Promise.all([
    listBlankCourses(trainings.flatMap(({ editions }) => editions.map((one) => one.courseId))),
    readPictures(trainings),
  ]);

  return trainings.flatMap((training) =>
    toCourseDecision(training, { blank, pictureOf, today }).filter((decision) =>
      isTheirs(decision, { ...actor, keeperId: training.keeperId }),
    ),
  );
}

async function readProposals(
  db: PeopleDb,
  organizationId: string,
): Promise<DecisionOf<"proposal">[]> {
  const waiting = await readWaitingProposals(db, { organizationId, take: MOST_PROPOSALS });

  return waiting.map(({ at: since, id, kind: what, title, via }) => ({
    id,
    kind: "proposal",
    since,
    title,
    via,
    what,
  }));
}

async function readFor<Read>(isAsked: boolean, read: () => Promise<Read[]>): Promise<Read[]> {
  return isAsked ? read() : [];
}

/** All that waits for whoever is asking, by what they are there. What was given to them is `seeToday`'s. */
export const seeHome = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeHome",
  needs: "works",
  output: z.object({ decisions: z.array(decisionSchema), today: z.date() }),
  reach: "people",
  run: async ({ actor, db, now }) => {
    const { organizationId, personId } = actor;
    const { today } = await readToday(db, now);
    const leads = holdsNeed(actor, "leads");
    const runs = holdsNeed(actor, "runs");

    const found = await Promise.all([
      readFor(leads, () => readJoining(db)),
      readFor(runs, () => readWaitingForPlan(organizationId, now)),
      readFor(runs, () => readOtherLanguages(db, now)),
      readNotes(db, personId),
      readShown(db, now),
      readFor(runs, () => readClasses({ db, personId }, today)),
      readFor(runs, async () => {
        const signatures = await readSignatures(db, { now, organizationId });
        return signatures.count > 0 ? [{ ...signatures, kind: "signatures" as const }] : [];
      }),
      readCourses({ actor, db }, today),
      readFor(holdsNeed(actor, "writes"), () => readProposals(db, organizationId)),
    ]);

    return { decisions: found.flat(), today };
  },
  tool: false,
});
