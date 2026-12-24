import { reviewPractice } from "@zoonk/ai/tasks/practice/review-practice";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { type TeamsWorld, makeTeamsWorld } from "../teams/_test-utils/teams-world";
import { askOwn } from "../teams/access/run-own-capability";
import { runTeamsCapability } from "../teams/access/run-teams-capability";
import { readShownAnswer } from "../teams/messages/read-practice-messages";
import { seeToday } from "../teams/today/see-today";
import { runOwn } from "./_utils/run-own";
import { seeWhatToShow } from "./asked-to-show";
import { endPractice } from "./end-practice";
import { reviewRun } from "./review-run";
import { seePractice } from "./see-practice";
import { showPractice, takePracticeBack } from "./show-practice";
import { answerShownPractice } from "./shown-to-me";

vi.mock("@zoonk/ai/tasks/practice/review-practice", () => ({ reviewPractice: vi.fn() }));

describe("after a practice", () => {
  let world: TeamsWorld;

  beforeAll(async () => {
    world = await makeTeamsWorld();
  });

  const today = async (persona: "marcus" | "nina" | "noah" | "priya") => {
    const seen = await world.as(persona, () =>
      askOwn(seeToday, { company: world.address, input: {} }),
    );

    if (seen.status !== "ready") {
      throw new Error(`Their own Today answered ${seen.status}`);
    }

    return seen.data;
  };

  const own = (persona: "marcus" | "nina" | "noah" | "priya", ask: Parameters<typeof runOwn>[0]) =>
    world.as(persona, () => runOwn(ask));

  it("asks for one to show until they show it, keeps the work done, and asks again once it's taken back", async () => {
    const { address: company, db, people, practice } = world;
    const { situationId } = practice;

    const { id: assignmentId } = await db.teamsAssignment.create({
      data: { givenById: people.leo.id, kind: "situation", showOne: true, situationId },
    });

    const work = await db.teamsWork.create({
      data: { assignmentId, kind: "situation", personId: people.nina.id, situationId },
    });

    const runId = practice.runOf("nina");
    await db.practiceRun.updateMany({ data: { workId: work.id }, where: { id: runId } });
    const before = await today("nina");

    // Short of the four lines that count, so the work itself is moved by hand.
    await own("nina", { capability: endPractice, company, sent: { runId } });
    const day = new Date();

    await db.teamsWork.updateMany({
      data: { doneOn: day, practicedOn: day },
      where: { id: work.id },
    });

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

  it("writes to whoever it was shown to, then to whoever showed it, and to nobody else", async () => {
    const { address: company, db, organizationId, people, practice } = world;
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

    const messages = await db.teamsMessage.findMany({
      orderBy: { createdAt: "asc" },
      where: { about: shownId },
    });

    expect(messages.map(({ kind, personId }) => [kind, personId])).toStrictEqual([
      ["shown", people.leo.id],
      ["shownAnswer", people.marcus.id],
    ]);

    const answer = messages.find(({ kind }) => kind === "shownAnswer");
    const person = await db.teamsPerson.findFirstOrThrow({ where: { id: people.marcus.id } });

    await expect(
      answer && readShownAnswer({ db, message: answer, now: new Date(), person }),
    ).resolves.toStrictEqual({
      from: "Leo Martins",
      path: `/practice/shown/${shownId}`,
      words: "Ask first.",
    });
  });

  it("comes back on Today days later with somebody new, and only once", async () => {
    const { db, people, practice } = world;
    const { situationId } = practice;
    const { userId } = people.noah;
    const longAgo = new Date(Date.now() - 6 * MS_PER_DAY);

    const ofNoah = { situationId, userId };
    await db.practiceRun.deleteMany({ where: ofNoah });
    const page = { isHard: false, language: "en", scene: {} };

    await db.practiceRun.create({
      data: {
        ...ofNoah,
        channel: "chat",
        createdAt: longAgo,
        endedAt: longAgo,
        ending: "theyLeft",
        page,
        result: { counts: true },
      },
    });

    const back = await today("noah");
    await db.practiceRun.create({ data: { ...ofNoah, channel: "chat", page } });
    const after = await today("noah");

    expect(back.comingBack).toStrictEqual([
      { situationId, title: expect.stringContaining("sofa") as string },
    ]);

    expect(after.comingBack).toStrictEqual([]);
  });

  it("opens the lesson of the course it was given with, for what to try", async () => {
    const { address: company, db, practice, refunds } = world;
    const runId = practice.runOf("priya");
    const workId = refunds.workOf("priya");
    await db.practiceRun.updateMany({ data: { workId }, where: { id: runId } });
    await own("priya", { capability: endPractice, company, sent: { runId } });

    vi.mocked(reviewPractice).mockResolvedValue({
      data: { lesson: 0, moment: 1, note: null, title: "Diane left", tryThis: "Ask first." },
    } as Awaited<ReturnType<typeof reviewPractice>>);

    await world.as("priya", () => reviewRun({ company, runId }));
    const seen = await own("priya", { capability: seePractice, company, sent: { runId } });
    const [lesson] = refunds.lessons;

    // Three lessons, and the last is a check.
    expect(vi.mocked(reviewPractice).mock.calls[0]?.[0].lessons).toHaveLength(2);

    expect(seen).toMatchObject({
      data: { end: { review: { lesson: { givenId: workId, lessonId: lesson?.id } } } },
    });
  });
});
