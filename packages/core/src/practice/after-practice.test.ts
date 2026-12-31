import { NO_MARKS } from "@zoonk/ai/tasks/practice/practice-marks";
import { reviewPractice } from "@zoonk/ai/tasks/practice/review-practice";
import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { ask, get } from "../teams/_test-utils/ask-teams";
import { type TeamsWorld, makeTeamsWorld } from "../teams/_test-utils/teams-world";
import { askOwn } from "../teams/access/run-own-capability";
import { runTeamsCapability } from "../teams/access/run-teams-capability";
import { seeCourse } from "../teams/lessons/see-course";
import { readShown, readShownAnswer } from "../teams/messages/read-practice-messages";
import { endStay } from "../teams/people/stays";
import { seeToday } from "../teams/today/see-today";
import { runOwn } from "./_utils/run-own";
import { seeWhatToShow } from "./asked-to-show";
import { endPractice } from "./end-practice";
import { reviewRun } from "./review-run";
import { seeTeamPractice } from "./see-team";
import { seeWhoToShow, showPractice, takePracticeBack } from "./show-practice";
import { answerShownPractice, listShownToMe, seeShownPractice } from "./shown-to-me";

vi.mock("@zoonk/ai/tasks/practice/review-practice", () => ({ reviewPractice: vi.fn() }));

describe("after a practice", () => {
  let world: TeamsWorld;

  beforeAll(async () => {
    world = await makeTeamsWorld();
  });

  const today = async (persona: "leo" | "marcus" | "nina" | "noah" | "priya") => {
    const seen = await world.as(persona, () =>
      askOwn(seeToday, { company: world.address, input: {} }),
    );

    if (seen.status !== "ready") {
      throw new Error(`Their own Today answered ${seen.status}`);
    }

    return seen.data;
  };

  const own = (
    persona: "leo" | "marcus" | "nina" | "noah" | "priya",
    asked: Parameters<typeof runOwn>[0],
  ) => world.as(persona, () => runOwn(asked));

  const askToShowOne = async () => {
    const { db: client, people, practice } = world;

    const { id } = foundRow(
      await client
        .insert(tables.teamsAssignments)
        .values({
          givenById: people.leo.id,
          kind: "situation",
          showOne: true,
          situationId: practice.situationId,
        })
        .returning(),
    );

    return id;
  };

  it("asks for one to show until they show it, keeps the work done, and asks again once it's taken back", async () => {
    const { address: company, db: client, people, practice } = world;
    const { situationId } = practice;

    const assignmentId = await askToShowOne();

    const work = foundRow(
      await client
        .insert(tables.teamsWorks)
        .values({ assignmentId, kind: "situation", personId: people.nina.id, situationId })
        .returning(),
    );

    const runId = practice.runOf("nina");

    await client
      .update(tables.practiceRuns)
      .set({ workId: work.id })
      .where(eq(tables.practiceRuns.id, runId));

    const before = await today("nina");

    // Short of the four lines that count, so the work itself is moved by hand.
    await own("nina", { capability: endPractice, company, sent: { runId } });
    const day = new Date();

    await client
      .update(tables.teamsWorks)
      .set({ doneOn: day, practicedOn: day })
      .where(eq(tables.teamsWorks.id, work.id));

    const asked = await today("nina");

    const picked = await own("nina", {
      capability: seeWhatToShow,
      company,
      sent: { workId: work.id },
    });

    const shown = await own("nina", {
      capability: showPractice,
      company,
      sent: { runId, toId: people.leo.id },
    });

    const after = await today("nina");
    const shownId = "data" in shown ? (shown.data as { shownId: string }).shownId : "";
    await own("nina", { capability: takePracticeBack, company, sent: { shownId } });
    const again = await today("nina");

    expect(before.toShow).toStrictEqual([]);

    expect(asked.toShow).toStrictEqual([
      expect.objectContaining({ runId, runs: 1, to: "Leo Martins", workId: work.id }),
    ]);

    expect(picked).toMatchObject({ data: { runs: [{ runId }], to: "Leo Martins" } });
    expect(after.toShow).toStrictEqual([]);
    expect(again.toShow).toHaveLength(1);
  });

  it("doesn't ask a lead to show one to themselves when they gave it to their whole team", async () => {
    const { db: client, people, practice } = world;
    const { situationId } = practice;

    const assignmentId = await askToShowOne();

    const day = new Date();

    const works = await client
      .insert(tables.teamsWorks)
      .values(
        [people.leo.id, people.nina.id].map((personId) => ({
          assignmentId,
          doneOn: day,
          kind: "situation",
          personId,
          practicedOn: day,
          situationId,
        })),
      )
      .returning();

    const [lead, member] = [await today("leo"), await today("nina")];

    expect(lead.toShow).toStrictEqual([]);

    expect(member.toShow).toContainEqual(
      expect.objectContaining({
        to: "Leo Martins",
        workId: works.find(({ personId }) => personId === people.nina.id)?.id,
      }),
    );
  });

  it("writes to whoever it was shown to, then to whoever showed it, and to nobody else", async () => {
    const { address: company, db: client, organizationId, people, practice } = world;
    const runId = practice.runOf("marcus");
    await own("marcus", { capability: endPractice, company, sent: { runId } });

    const shown = await own("marcus", {
      capability: showPractice,
      company,
      sent: { runId, toId: people.leo.id },
    });

    const shownId = "data" in shown ? (shown.data as { shownId: string }).shownId : "";

    await world.as("leo", () =>
      runTeamsCapability({
        capability: answerShownPractice,
        company: organizationId,
        sent: { answer: "Ask first.", line: 1, shownId },
      }),
    );

    const messages = await client.query.teamsMessages.findMany({
      orderBy: { createdAt: "asc" },
      where: { about: shownId },
    });

    expect(messages.map(({ kind, personId }) => [kind, personId])).toStrictEqual([
      ["shown", people.leo.id],
      ["shownAnswer", people.marcus.id],
    ]);

    const answer = messages.find(({ kind }) => kind === "shownAnswer");

    const person = foundRow(
      await client.query.teamsPeople.findFirst({ where: { id: people.marcus.id } }),
    );

    await expect(
      answer && readShownAnswer({ db: client, message: answer, now: new Date(), person, tx: db }),
    ).resolves.toStrictEqual({
      from: "Leo Martins",
      path: `/practice/shown/${shownId}`,
      words: "Ask first.",
    });
  });

  it("opens for whoever they may show it to, who leads nobody, and offers nobody who left", async () => {
    const { address: company, db: client, people, practice } = world;
    const runId = practice.runOf("priya");
    const toId = people.noah.id;

    await client
      .update(tables.teamsPeople)
      .set({ buddyId: toId })
      .where(eq(tables.teamsPeople.id, people.priya.id));

    await own("priya", { capability: endPractice, company, sent: { runId } });

    const findPeople = () => get(world, { as: "priya", capability: seeWhoToShow, sent: { runId } });

    const offered = await findPeople();
    const show = { as: "priya", capability: showPractice, sent: { runId, toId } } as const;
    const { shownId } = await get(world, show);

    const [listed, opened] = [
      await get(world, { as: "noah", capability: listShownToMe }),
      await get(world, { as: "noah", capability: seeShownPractice, sent: { shownId } }),
    ];

    const message = foundRow(
      await client.query.teamsMessages.findFirst({ where: { about: shownId } }),
    );

    const person = foundRow(await client.query.teamsPeople.findFirst({ where: { id: toId } }));
    const facts = await readShown({ db: client, message, now: new Date(), person, tx: db });

    await client
      .update(tables.teamsPeople)
      .set({ leftOn: new Date() })
      .where(eq(tables.teamsPeople.id, toId));

    const offeredLater = await findPeople();
    const shownLater = await ask(world, show);

    await client
      .update(tables.teamsPeople)
      .set({ leftOn: null })
      .where(eq(tables.teamsPeople.id, toId));

    expect(offered.people.map(({ id }) => id)).toContain(toId);

    expect(listed.shown).toContainEqual(
      expect.objectContaining({ by: "Priya Raman", id: shownId }),
    );

    expect(opened).toMatchObject({ by: "Priya Raman", id: shownId });
    expect(facts).toStrictEqual({ from: "Priya Raman", path: `/practice/to-me/${shownId}` });
    expect(offeredLater.people.map(({ id }) => id)).not.toContain(toId);
    expect(shownLater).toStrictEqual({ status: "notFound" });
  });

  it("counts who was given a practice once, whatever the year, and nobody who left", async () => {
    const team = await makeTeamsWorld();
    const { db: client, organizationId, people, practice } = team;
    const { situationId } = practice;

    const { id: assignmentId } = foundRow(
      await client
        .insert(tables.teamsAssignments)
        .values({ everyMonths: 12, kind: "situation", situationId })
        .returning(),
    );

    const lastYear = new Date("2025-04-01");
    const round = { assignmentId, kind: "situation" as const, situationId };
    const done = { ...round, doneOn: lastYear, practicedOn: lastYear, startedOn: lastYear };

    await client.insert(tables.teamsWorks).values([
      { ...done, personId: people.noah.id },
      { ...done, personId: people.nina.id },
      { ...done, personId: people.priya.id },
      { ...round, personId: people.priya.id, round: 2 },
    ]);

    await db.transaction((tx) =>
      endStay(tx, { now: new Date(), organizationId, personId: people.noah.id }),
    );

    const { situations } = await get(team, { as: "leo", capability: seeTeamPractice });

    expect(situations).toStrictEqual([
      expect.objectContaining({ done: 1, given: 2, id: situationId }),
    ]);
  });

  it("comes back on Today days later with somebody new, and only once", async () => {
    const { db: client, people, practice } = world;
    const { situationId } = practice;
    const { userId } = people.noah;
    const longAgo = new Date(Date.now() - 6 * MS_PER_DAY);

    const ofNoah = { situationId, userId } satisfies Filter<"practiceRuns">;
    await client.delete(tables.practiceRuns).where(matching.practiceRuns(ofNoah));
    const page = { isHard: false, language: "en", scene: {} };

    await client
      .insert(tables.practiceRuns)
      .values({
        ...ofNoah,
        channel: "chat",
        createdAt: longAgo,
        endedAt: longAgo,
        ending: "theyLeft",
        page,
        result: { counts: true },
      });

    const back = await today("noah");
    await client.insert(tables.practiceRuns).values({ ...ofNoah, channel: "chat", page });
    const after = await today("noah");

    expect(back.comingBack).toStrictEqual([
      { picture: null, situationId, title: expect.stringContaining("sofa") as string },
    ]);

    expect(after.comingBack).toStrictEqual([]);
  });

  it("leaves only the lessons about what they missed, and the company never hears which", async () => {
    const { address: company, db: client, practice, refunds } = world;
    const { situationId } = practice;
    const [first, second, check] = refunds.lessons.map(({ id }) => id);

    await client
      .update(tables.teamsTrainings)
      .set({ mark: null, situationId })
      .where(eq(tables.teamsTrainings.id, refunds.trainingId));

    const seeRefunds = async (persona: "marcus" | "priya") => {
      const seen = await own(persona, {
        capability: seeCourse,
        company,
        sent: { givenId: refunds.workOf(persona) },
      });

      return seen.status === "ready" ? seeCourse.output.parse(seen.data) : null;
    };

    const practiceAs = async (persona: "marcus" | "priya", missed: number[]) => {
      const workId = refunds.workOf(persona);
      const runId = practice.runOf(persona);

      vi.mocked(reviewPractice).mockResolvedValueOnce({
        data: { lessons: missed, moment: 1, note: null, title: "Diane left", tryThis: "Ask." },
      } as Awaited<ReturnType<typeof reviewPractice>>);

      await client
        .update(tables.practiceRuns)
        .set({ endedAt: null, ending: null, result: null, workId })
        .where(eq(tables.practiceRuns.id, runId));

      await client
        .insert(tables.practiceLines)
        .values(
          [2, 3, 4].map((position) => ({
            marks: { ...NO_MARKS, asked: true },
            mood: 4,
            position,
            runId,
            side: "person",
            userId: world.people[persona].userId,
            words: "And then?",
          })),
        );

      await own(persona, { capability: endPractice, company, sent: { runId } });
      const before = await seeRefunds(persona);
      await world.as(persona, () => reviewRun({ company, runId }));

      return { after: await seeRefunds(persona), before };
    };

    const priya = await practiceAs("priya", [1]);
    await practiceAs("marcus", [0, 1]);
    const known = (course: typeof priya.after) => course?.lessons.map(({ isKnown }) => isKnown);

    expect(priya.before).toMatchObject({ practice: { isDone: true }, waitsFor: [] });
    expect(known(priya.before)).toStrictEqual([false, false, false]);
    expect(known(priya.after)).toStrictEqual([true, false, true]);
    expect(priya.after?.lessons.map(({ id }) => id)).toStrictEqual([first, second, check]);

    const works = await client.query.teamsWorks.findMany({
      columns: { createdAt: false, id: false, personId: false, updatedAt: false },
      where: { id: { in: [refunds.workOf("priya"), refunds.workOf("marcus")] } },
    });

    // A colleague's practice keeps no words, so on its own it finishes nothing but its part.
    const leo = refunds.workOf("leo");

    const together = practice.colleagueRunOf("leo");

    await client
      .update(tables.practiceRuns)
      .set({ endedAt: null, ending: null, workId: leo })
      .where(eq(tables.practiceRuns.id, together));

    await own("leo", { capability: endPractice, company, sent: { runId: together } });

    await expect(client.query.teamsWorks.findFirst({ where: { id: leo } })).resolves.toMatchObject({
      doneOn: null,
      practicedOn: expect.any(Date) as Date,
    });

    expect(works[0]).toMatchObject({
      doneOn: expect.any(Date) as Date,
      startedOn: expect.any(Date) as Date,
    });

    expect(works[0]?.plannedMinutes).toBeGreaterThan(0);
    expect(works[1]).toStrictEqual(works[0]);
  });
});
