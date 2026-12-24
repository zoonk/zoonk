import "server-only";
import { type TeamsAssignment, type TeamsCompany, type TeamsPerson, prisma } from "@zoonk/db";
import {
  type SeedTeamsCourse,
  type SeededTeamsCourse,
  writeSeedTeamsCourse,
} from "@zoonk/db/prisma/seed";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { getCourseTestKey } from "../../library/lessons/course-test/course-test-identity";
import { type SystemDb, systemDb } from "../access/system-db";
import { readRows } from "../path/_utils/month-rows";
import { giveRows, saveRows } from "../path/_utils/path-givings";
import { savePath } from "../path/make-path";
import { type PathThing } from "../path/path-contract";
import { openStay } from "../people/stays";
import { addDays } from "../work/_utils/days";
import { finishWork, startWork } from "../work/finish-work";
import { findReachedPeople, giveMissing } from "../work/give-missing";
import { keepText } from "../work/texts";
import { type WorkFacts } from "../work/work-facts";
import { writePlan } from "./write-plan";

/** Days before today, so a company looks the same whenever it's seeded. A negative one is ahead. */
type DaysAgo = number;

export type SeededPerson = Partial<Pick<TeamsPerson, "language" | "number" | "place" | "role">> & {
  /** Signs in with it, as every seeded account. */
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
  Partial<Pick<TeamsCompany, "city" | "color" | "size" | "work">> & {
    groups: readonly string[];
    name: string;
    /** `card` or a contract our team gave. */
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
    this.db = systemDb(prisma, organizationId);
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
    const groups = await this.db.teamsGroup.createManyAndReturn({
      data: groupNames.map((name) => ({ name })),
    });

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

    const user = await prisma.user.upsert({
      create: { email, emailVerified: true, name, username: email.split("@")[0] },
      update: {},
      where: { email },
    });

    const joined = this.day(firstDay);

    const person = await this.db.teamsPerson.create({
      data: {
        ...attrs,
        approvedAt: this.at(Math.max(firstDay, 0)),
        email,
        firstDay: joined,
        name,
        userId: user.id,
      },
    });

    this.#people.set(name, person);

    if (groupId) {
      await this.db.teamsGroupPerson.create({
        data: { groupId, joinedOn: joined, leads, personId: person.id },
      });
    }

    await prisma.$transaction((tx) =>
      openStay(tx, {
        now: this.at(Math.max(firstDay, 0)),
        organizationId: this.organizationId,
        personId: person.id,
      }),
    );
  }

  /** A course of the company's own, with its lessons, ready to give. */
  async addCourse(
    course: SeedTeamsCourse,
    {
      isDraft = false,
      ...training
    }: {
      /** Nobody read it yet, so nobody can be given it. */
      isDraft?: boolean;
      isOpen?: boolean;
      keeper: string;
      mark?: number;
      situationId?: string;
    },
  ): Promise<SeededTeamsCourse & { mark?: number; trainingId: string }> {
    const written = await writeSeedTeamsCourse(prisma, {
      course,
      organizationId: this.organizationId,
    });

    const { keeper, ...attrs } = training;
    const test = training.mark === undefined ? undefined : written.lessons.at(-1);

    if (test) {
      await prisma.lesson.update({
        data: {
          identityKey: getCourseTestKey({
            id: written.courseId,
            organizationId: this.organizationId,
          }),
        },
        where: { id: test.id },
      });

      // Its questions come after the lessons they're about, or they'd be out of date.
      await prisma.step.updateMany({
        data: { createdAt: new Date() },
        where: { lessonId: test.id },
      });
    }

    const { id: trainingId } = await this.db.teamsTraining.create({
      data: {
        ...attrs,
        askKeeperOn: isDraft ? null : this.day(-120),
        keeperId: this.person(keeper).id,
        state: isDraft ? "draft" : "ready",
        title: written.title,
      },
    });

    await this.db.teamsEdition.create({
      data: {
        courseId: written.courseId,
        language: written.language,
        readLessonIds: isDraft ? [] : written.lessons.map(({ id }) => id),
        readyAt: isDraft ? null : this.at(100),
        trainingId,
      },
    });

    return { ...written, mark: training.mark, trainingId };
  }

  /** Gives something as somebody did it that day, to everybody or to one team. */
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
    const assignment = await this.db.teamsAssignment.create({
      data: {
        ...attrs,
        createdAt: this.at(ago),
        dueOn: due === undefined ? null : this.day(due),
        forEveryone: !group && !to,
        givenById: this.person(by).id,
      },
    });

    const [team] = group ? await this.db.teamsGroup.findMany({ where: { name: group } }) : [];
    const target = team ? { groupId: team.id } : to && { personId: this.person(to).id };

    if (target) {
      await this.db.teamsAssignmentTarget.create({
        data: { assignmentId: assignment.id, ...target },
      });
    }

    const personIds = await findReachedPeople(this.db, assignment.id);

    await prisma.$transaction((tx) =>
      giveMissing(tx, { now: this.at(ago), organizationId: this.organizationId, personIds }),
    );

    return assignment.id;
  }

  /** A first month, given to whoever joined a team since. */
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
    /** Whoever is in it, and the day they came. */
    to: { ago: DaysAgo; name: string };
  }): Promise<void> {
    const team = await this.db.teamsGroup.findFirstOrThrow({ where: { name: group } });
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
    });

    await saveRows(this.db, { path, rows });

    await prisma.$transaction((tx) =>
      giveMissing(tx, {
        now: this.at(to.ago),
        organizationId: this.organizationId,
        personIds: [this.person(to.name).id],
      }),
    );
  }

  /** Something of somebody's first month, by its words. */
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
    const work = await this.db.teamsWork.findFirstOrThrow({
      where: { assignment: { words }, doneOn: null, personId: this.person(by).id },
    });

    await this.#finish({ facts, now: this.at(ago), workId: work.id });
  }

  async #findWork(name: string, assignmentId: string): Promise<string> {
    const work = await this.db.teamsWork.findFirstOrThrow({
      where: { assignmentId, doneOn: null, personId: this.person(name).id },
    });

    return work.id;
  }

  /** Somebody takes a course, as far as `lessons` says: all of it when it's left out. */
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

    await prisma.$transaction((tx) =>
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

    await this.db.teamsOwnPart.createMany({
      data: course.lessons.map(({ id: lessonId, minutes }, position) => ({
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
    });

    await this.#finish({ facts, now, workId });
  }

  async #keepLesson({ id, language }: { id: string; language: string }): Promise<string> {
    const lesson = await prisma.lesson.findUniqueOrThrow({
      include: { steps: { orderBy: { position: "asc" }, where: { retiredAt: null } } },
      where: { id },
    });

    return keepText(this.db, {
      kind: "lesson",
      language,
      title: lesson.title,
      words: JSON.stringify(lesson.steps.map(({ content }) => content)),
    });
  }

  /** Somebody presses Start on what has no lessons here, such as a language. */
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

    await prisma.$transaction((tx) =>
      startWork(tx, {
        language: null,
        now: this.at(ago),
        organizationId,
        plannedMinutes: null,
        workId,
      }),
    );
  }

  /** The month its plan is in now. Called last: nothing is given on a day before its plan started. */
  async openMonth(): Promise<void> {
    await writePlan({
      ...this.#plan,
      now: this.#now,
      organizationId: this.organizationId,
      people: this.#people.size,
    });
  }

  /** What the days since gave them, as every morning does: a next round, mostly. */
  async bringUpToDate(): Promise<void> {
    const personIds = [...this.#people.values()].map(({ id }) => id);

    await prisma.$transaction((tx) =>
      giveMissing(tx, { now: this.#now, organizationId: this.organizationId, personIds }),
    );
  }

  /** A part of something ends: a practice, a task, a day taught in person. */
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
    await prisma.$transaction((tx) =>
      finishWork(tx, { ...finish, organizationId: this.organizationId }),
    );
  }
}

/** Opens a company with its people in it, on a plan older than all of them, or null when it was seeded before. */
export async function writeCompany(
  { name, groups, pays, people, ...company }: SeededCompany,
  { now }: { now: Date },
): Promise<CompanyWriter | null> {
  const slug = `teams-seed-${company.address}`;

  if (await prisma.organization.findUnique({ where: { slug } })) {
    return null;
  }

  const { id: organizationId } = await prisma.organization.create({
    data: { kind: "teams", name, slug },
  });

  const writer = new CompanyWriter({
    country: company.country,
    now,
    organizationId,
    pays,
    timeZone: company.timeZone,
  });

  await writer.db.teamsCompany.create({ data: company });

  // It started before the first of them, so everybody has a plan to come in on.
  await prisma.subscription.create({
    data: {
      periodEnd: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)),
      periodStart: writer.day(Math.max(...people.map(({ firstDay }) => firstDay))),
      plan: "teams",
      provider: pays === "card" ? "stripe" : "zoonk",
      referenceId: organizationId,
      status: "active",
    },
  });

  await writer.addPeople(people, groups);

  return writer;
}
