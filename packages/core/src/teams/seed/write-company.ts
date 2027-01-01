import "server-only";
import {
  type TeamsAssignment,
  type TeamsCompany,
  type TeamsPerson,
  db,
  eq,
  foundRow,
  tables,
} from "@zoonk/db";
import { type SeedTeamsCourse, type SeededTeamsCourse, writeSeedTeamsCourse } from "@zoonk/db/seed";
import { addDays } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { getCourseTestKey } from "../../library/lessons/course-test/course-test-identity";
import { matching } from "../access/matching";
import { type SystemDb, systemDb } from "../access/system-db";
import { readRows } from "../path/_utils/month-rows";
import { giveRows, saveRows } from "../path/_utils/path-givings";
import { savePath } from "../path/make-path";
import { type PathThing } from "../path/path-contract";
import { type DrawnFace } from "../people/person-look-contract";
import { openStay } from "../people/stays";
import { toPlainWords } from "../trainings/points/plain-words";
import { findReachedPeople } from "../work/find-reached-people";
import { finishWork, startWork } from "../work/finish-work";
import { giveMissing } from "../work/give-missing";
import { keepText } from "../work/texts";
import { type WorkFacts } from "../work/work-facts";
import { writeDrawnLesson } from "./write-drawn-lesson";
import { AI_PRICE_MICROS, writeContract, writePlan } from "./write-plan";

type DaysAgo = number;

export type SeededPerson = Partial<Pick<TeamsPerson, "language" | "number" | "place" | "role">> & {
  /** About half have one, so a page shows faces and initials side by side, as at a real company. */
  drawnFace?: DrawnFace;
  email: string;
  firstDay: DaysAgo;
  group?: string;
  leads?: boolean;
  name: string;
};

export type SeededCompany = Pick<
  TeamsCompany,
  "address" | "country" | "languages" | "region" | "timeZone"
> &
  Partial<Pick<TeamsCompany, "city" | "color" | "work">> & {
    groups: readonly string[];
    name: string;
    pays: "card" | "contract";
    people: readonly SeededPerson[];
  };

export class CompanyWriter {
  readonly db: SystemDb;
  readonly organizationId: string;
  readonly #now: Date;
  readonly #people = new Map<string, TeamsPerson>();
  readonly #plan: { country: string; pays: SeededCompany["pays"] };
  readonly #timeZone: string;

  constructor({
    country,
    now,
    organizationId,
    pays,
    timeZone,
  }: Pick<SeededCompany, "country" | "pays" | "timeZone"> & { now: Date; organizationId: string }) {
    this.#plan = { country, pays };
    this.#timeZone = timeZone;
    this.organizationId = organizationId;
    this.db = systemDb(db, organizationId);
    this.#now = now;
  }

  at(ago: DaysAgo): Date {
    return addDays(this.#now, -ago);
  }

  day(ago: DaysAgo): Date {
    return getDateInTimeZone({ date: this.at(ago), timeZone: this.#timeZone });
  }

  person(name: string): TeamsPerson {
    const person = this.#people.get(name);

    if (!person) {
      throw new Error(`Nobody called ${name} works at this seeded company`);
    }

    return person;
  }

  async addPeople(people: readonly SeededPerson[], groupNames: readonly string[]): Promise<void> {
    const groups =
      groupNames.length > 0
        ? await this.db
            .insert(tables.teamsGroups)
            .values(groupNames.map((name) => ({ name })))
            .returning()
        : [];

    await people.reduce<Promise<void>>(async (earlier, seeded) => {
      await earlier;
      await this.#addPerson(seeded, new Map(groups.map(({ id, name }) => [name, id])));
    }, Promise.resolve());
  }

  async #addPerson(
    { email, firstDay, group, leads = false, name, ...attrs }: SeededPerson,
    groupIds: ReadonlyMap<string, string>,
  ): Promise<void> {
    const groupId = group && groupIds.get(group);

    await db
      .insert(tables.users)
      .values({ email, emailVerified: true, name, username: email.split("@")[0] })
      .onConflictDoNothing();

    const user = foundRow(await db.query.users.findFirst({ where: { email } }));

    const joined = this.day(firstDay);

    const person = foundRow(
      await this.db
        .insert(tables.teamsPeople)
        .values({
          ...attrs,
          approvedAt: this.at(Math.max(firstDay, 0)),
          email,
          firstDay: joined,
          name,
          userId: user.id,
        })
        .returning(),
    );

    this.#people.set(name, person);

    if (groupId) {
      await this.db
        .insert(tables.teamsGroupPeople)
        .values({ groupId, joinedOn: joined, leads, personId: person.id });
    }

    await db.transaction((tx) =>
      openStay(tx, {
        now: this.at(Math.max(firstDay, 0)),
        organizationId: this.organizationId,
        personId: person.id,
      }),
    );
  }

  async addCourse(
    course: SeedTeamsCourse,
    {
      isDraft = false,
      ...training
    }: { isDraft?: boolean; isOpen?: boolean; keeper: string; mark?: number; situationId?: string },
  ): Promise<SeededTeamsCourse & { mark?: number; trainingId: string }> {
    const written = await writeSeedTeamsCourse(db, { course, organizationId: this.organizationId });

    for (const { id: lessonId, key } of written.lessons.filter(({ isDrawn }) => isDrawn)) {
      // oxlint-disable-next-line no-await-in-loop -- Two of them can bring the same picture.
      await writeDrawnLesson({ key, lessonId });
    }

    const { keeper, ...attrs } = training;
    const test = training.mark === undefined ? undefined : written.lessons.at(-1);

    if (test) {
      await db
        .update(tables.lessons)
        .set({
          identityKey: getCourseTestKey({
            id: written.courseId,
            organizationId: this.organizationId,
          }),
        })
        .where(eq(tables.lessons.id, test.id));

      await db
        .update(tables.steps)
        .set({ createdAt: new Date() })
        .where(eq(tables.steps.lessonId, test.id));
    }

    const { id: trainingId } = foundRow(
      await this.db
        .insert(tables.teamsTrainings)
        .values({
          ...attrs,
          askKeeperOn: isDraft ? null : this.day(-120),
          iconId: written.iconId,
          keeperId: this.person(keeper).id,
          state: isDraft ? "draft" : "ready",
          title: written.title,
        })
        .returning(),
    );

    await this.db
      .insert(tables.teamsEditions)
      .values({
        courseId: written.courseId,
        language: written.language,
        readLessonIds: isDraft ? [] : written.lessons.map(({ id }) => id),
        readyAt: isDraft ? null : this.at(100),
        trainingId,
      });

    return { ...written, mark: training.mark, trainingId };
  }

  async give({
    ago,
    by,
    due,
    group,
    to,
    ...attrs
  }: Partial<TeamsAssignment> &
    Pick<TeamsAssignment, "kind"> & {
      ago: DaysAgo;
      by: string;
      due?: DaysAgo;
      group?: string;
      to?: string;
    }): Promise<string> {
    const assignment = foundRow(
      await this.db
        .insert(tables.teamsAssignments)
        .values({
          ...attrs,
          createdAt: this.at(ago),
          dueOn: due === undefined ? null : this.day(due),
          forEveryone: !group && !to,
          givenById: this.person(by).id,
        })
        .returning(),
    );

    const [team] = group
      ? await this.db.query.teamsGroups.findMany({ where: { name: group } })
      : [];

    const target = team ? { groupId: team.id } : to && { personId: this.person(to).id };

    if (target) {
      await this.db
        .insert(tables.teamsAssignmentTargets)
        .values({ assignmentId: assignment.id, ...target });
    }

    const personIds = await findReachedPeople(this.db, assignment.id);

    await db.transaction((tx) =>
      giveMissing(tx, { now: this.at(ago), organizationId: this.organizationId, personIds }),
    );

    return assignment.id;
  }

  async giveMonth({
    ago,
    by,
    group,
    things,
    title,
    to,
  }: {
    ago: DaysAgo;
    by: string;
    group: string;
    things: readonly PathThing[];
    title: string;
    to: { ago: DaysAgo; name: string };
  }): Promise<void> {
    const team = foundRow(await this.db.query.teamsGroups.findFirst({ where: { name: group } }));
    const path = await savePath(this.db, { things, title });

    const giving = {
      createdAt: this.at(ago),
      forEveryone: false,
      from: null,
      givenById: this.person(by).id,
      groupIds: [team.id],
      personIds: [],
      whoeverJoins: true,
    };

    const rows = await giveRows(this.db, {
      givings: [giving],
      pathId: path.id,
      rows: readRows(path),
      today: this.day(ago),
    });

    await saveRows(this.db, { path, rows });

    await db.transaction((tx) =>
      giveMissing(tx, {
        now: this.at(to.ago),
        organizationId: this.organizationId,
        personIds: [this.person(to.name).id],
      }),
    );
  }

  async endOfMonth({
    ago,
    by,
    facts,
    words,
  }: {
    ago: DaysAgo;
    by: string;
    facts: WorkFacts;
    words: string;
  }): Promise<void> {
    const work = foundRow(
      await this.db.query.teamsWorks.findFirst({
        where: { assignment: { words }, doneOn: { isNull: true }, personId: this.person(by).id },
      }),
    );

    await this.#finish({ facts, now: this.at(ago), workId: work.id });
  }

  async #findWork(name: string, assignmentId: string): Promise<string> {
    const work = foundRow(
      await this.db.query.teamsWorks.findFirst({
        where: { assignmentId, doneOn: { isNull: true }, personId: this.person(name).id },
      }),
    );

    return work.id;
  }

  async take({
    ago,
    assignmentId,
    by: name,
    course,
    facts,
    lessons = course.lessons.length,
  }: {
    ago: DaysAgo;
    assignmentId: string;
    by: string;
    course: SeededTeamsCourse & { mark?: number; trainingId: string };
    facts?: WorkFacts;
    lessons?: number;
  }): Promise<void> {
    const workId = await this.#findWork(name, assignmentId);
    const { userId } = this.person(name);
    const now = this.at(ago);

    await db.transaction((tx) =>
      startWork(tx, {
        language: course.language,
        now,
        organizationId: this.organizationId,
        plannedMinutes: course.lessons.reduce((sum, { minutes }) => sum + minutes, 0),
        workId,
      }),
    );

    const textHashes = await Promise.all(
      course.lessons.map(({ id }) => this.#keepLesson({ id, language: course.language })),
    );

    await this.db
      .insert(tables.teamsOwnParts)
      .values(
        course.lessons.map(({ id: lessonId, minutes }, position) => ({
          doneAt: position < lessons ? now : null,
          isCheck: course.mark !== undefined && position === course.lessons.length - 1,
          language: course.language,
          lastSeenAt: position <= lessons ? now : null,
          lessonId,
          lessonVersion: 1,
          position,
          seconds: position < lessons ? minutes * 60 : 0,
          textHash: position < lessons ? textHashes[position] : null,
          trainingId: course.trainingId,
          userId: userId ?? "",
          workId,
        })),
      );

    await this.#finish({ facts, now, workId });
  }

  async #keepLesson({ id, language }: { id: string; language: string }): Promise<string> {
    const lesson = foundRow(
      await db.query.lessons.findFirst({
        where: { id },
        with: { steps: { orderBy: { position: "asc" }, where: { retiredAt: { isNull: true } } } },
      }),
    );

    return keepText(this.db, {
      kind: "lesson",
      language,
      title: lesson.title,
      words: [
        lesson.title,
        ...lesson.steps.map(({ content }, index) => `${index + 1}.\n${toPlainWords(content)}`),
      ].join("\n\n"),
    });
  }

  async start({
    ago,
    assignmentId,
    by,
  }: {
    ago: DaysAgo;
    assignmentId: string;
    by: string;
  }): Promise<void> {
    const workId = await this.#findWork(by, assignmentId);
    const { organizationId } = this;

    await db.transaction((tx) =>
      startWork(tx, {
        language: null,
        now: this.at(ago),
        organizationId,
        plannedMinutes: null,
        workId,
      }),
    );
  }

  /** Called last: nothing is given on a day before its plan started. */
  async openMonth(): Promise<void> {
    await this.#letItBeKnown();

    await writePlan({
      ...this.#plan,
      now: this.#now,
      organizationId: this.organizationId,
      people: this.#people.size,
      timeZone: this.#timeZone,
    });
  }

  /** They were told on the days it says they were given each thing, so nobody is written to now. */
  async #letItBeKnown(): Promise<void> {
    await this.db.delete(tables.teamsMessages).where(matching.teamsMessages({ kind: "given" }));

    await this.db
      .update(tables.teamsWorks)
      .set({ toldAt: this.#now })
      .where(matching.teamsWorks({ toldAt: { isNull: true } }));
  }

  async bringUpToDate(): Promise<void> {
    const personIds = [...this.#people.values()].map(({ id }) => id);

    await db.transaction((tx) =>
      giveMissing(tx, { now: this.#now, organizationId: this.organizationId, personIds }),
    );
  }

  async end({
    ago,
    assignmentId,
    by,
    facts,
  }: {
    ago: DaysAgo;
    assignmentId: string;
    by: string;
    facts: WorkFacts;
  }): Promise<void> {
    await this.#finish({
      facts,
      now: this.at(ago),
      workId: await this.#findWork(by, assignmentId),
    });
  }

  async #finish(finish: { facts?: WorkFacts; now: Date; workId: string }): Promise<void> {
    await db.transaction((tx) =>
      finishWork(tx, { ...finish, organizationId: this.organizationId }),
    );
  }
}

export async function writeCompany(
  { name, groups, pays, people, ...company }: SeededCompany,
  { now }: { now: Date },
): Promise<CompanyWriter | null> {
  const slug = `teams-seed-${company.address}`;

  if (await db.query.organizations.findFirst({ where: { slug } })) {
    return null;
  }

  const { id: organizationId } = foundRow(
    await db.insert(tables.organizations).values({ kind: "teams", name, slug }).returning(),
  );

  const writer = new CompanyWriter({
    country: company.country,
    now,
    organizationId,
    pays,
    timeZone: company.timeZone,
  });

  await writer.db.insert(tables.teamsCompanies).values(company);

  const startsOn = writer.day(Math.max(...people.map(({ firstDay }) => firstDay)));

  await (pays === "contract"
    ? writeContract({ now, organizationId, startsOn, timeZone: company.timeZone })
    : db
        .insert(tables.subscriptions)
        .values({
          aiPriceMicros: AI_PRICE_MICROS,
          periodEnd: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)),
          periodStart: startsOn,
          plan: "teams",
          provider: "stripe",
          referenceId: organizationId,
          status: "active",
        }));

  await writer.addPeople(people, groups);

  return writer;
}
