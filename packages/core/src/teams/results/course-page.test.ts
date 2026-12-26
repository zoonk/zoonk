import { eq, foundRow, matching, tables } from "@zoonk/db";
import { beforeEach, describe, expect, it } from "vitest";
import { seeTeamPractice } from "../../practice/see-team";
import { ask, get } from "../_test-utils/ask-teams";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { changeGroupPeople } from "../people/change-group-people";
import { seeTraining } from "../trainings/see-training";
import { listProgress } from "./list-progress";
import { seeMyTeam } from "./see-my-team";
import { seeProgress } from "./see-progress";
import { seeResults } from "./see-results";

const TOLD = new Date("2026-04-13T15:00:00Z");
const day = (date: number) => new Date(Date.UTC(2026, 3, date));

describe("a course's page", () => {
  let world: TeamsWorld;
  let trainingId: string;

  beforeEach(async () => {
    world = await makeTeamsWorld();
    ({ trainingId } = world.refunds);
  });

  const finish = async (persona: Persona, { on, words }: { on: number; words?: string }) => {
    await world.db
      .update(tables.teamsWorks)
      .set({ doneOn: day(on), startedOn: day(on), trainingVersion: 1 })
      .where(eq(tables.teamsWorks.id, world.refunds.workOf(persona)));

    if (words) {
      await world.db
        .insert(tables.teamsNotes)
        .values({
          createdAt: new Date(day(on).getTime() + 15 * 60 * 60 * 1000),
          fromId: world.people[persona].id,
          kind: "feedback",
          showsName: false,
          toId: world.people.writer.id,
          trainingId,
          words,
        });
    }
  };

  const readSaid = async (as: Persona) => {
    const { said } = await get(world, { as, capability: seeProgress, sent: { trainingId } });
    return said;
  };

  it("says what would make it better once five people finished, never alone and never by whom", async () => {
    await finish("nina", { on: 6, words: "More real calls" });
    await finish("noah", { on: 6 });
    await finish("priya", { on: 7, words: "A list to print" });
    await finish("marcus", { on: 7 });

    await expect(readSaid("maya")).resolves.toStrictEqual([]);

    await finish("writer", { on: 8 });
    await finish("leo", { on: 9, words: "Shorter" });

    await expect(readSaid("maya")).resolves.toStrictEqual(["A list to print", "More real calls"]);

    await expect(
      get(world, { as: "writer", capability: seeTraining, sent: { trainingId } }),
    ).resolves.toMatchObject({ said: ["A list to print", "More real calls"] });

    // Leo leads them all, and would know who writes like that.
    await expect(readSaid("leo")).resolves.toStrictEqual([]);
  });

  it("says what's hard for a team while five of the people it was said of are still in it", async () => {
    const { db, groupId, people } = world;
    const support = groupId("Support");
    const about = { groupId: support, week: day(13) };
    const topics = [{ step: "notYet", trainingId }];

    await db
      .update(tables.teamsWorks)
      .set({ startedOn: day(6) })
      .where(eq(tables.teamsWorks.trainingId, trainingId));

    await db.insert(tables.teamsTopics).values([
      { ...about, kind: "hardLessons", topics: ["Say no and still help"], trainingId },
      { ...about, kind: "hardLessons", topics: ["Say no and still help"] },
      { ...about, kind: "hardPractice", topics: [{ goal: "Ask", title: "The sofa" }] },
      { ...about, kind: "knows", topics },
    ]);

    const readHard = async () => {
      const [team, course, practice, results] = await Promise.all([
        get(world, { as: "leo", capability: seeMyTeam }),
        get(world, { as: "leo", capability: seeProgress, sent: { trainingId } }),
        get(world, { as: "leo", capability: seeTeamPractice }),
        get(world, { as: "maya", capability: seeResults }),
      ]);

      return [team.hard, course.hard, practice.hard.length, results.teams.length];
    };

    await expect(readHard()).resolves.toStrictEqual([
      "Say no and still help",
      ["Say no and still help"],
      1,
      1,
    ]);

    // Four go and four come, so the team is as big as before and only Nina's answers would be in it.
    const gone = [people.marcus, people.noah, people.priya, people.writer].map(({ id }) => id);
    const come = [people.carla, people.elena, people.maya, people.victor].map(({ id }) => id);
    const moved = { add: come, groupId: support, remove: gone };
    await get(world, { capability: changeGroupPeople, sent: { groups: [moved] } });

    await expect(readHard()).resolves.toStrictEqual([null, [], 0, 0]);
  });

  it("counts who knows what changed, and the days until everybody did", async () => {
    await finish("nina", { on: 6 });
    await finish("noah", { on: 6 });

    const news = foundRow(
      await world.db
        .insert(tables.teamsAssignments)
        .values({
          createdAt: TOLD,
          forEveryone: true,
          kind: "news",
          newsVersion: 2,
          trainingId,
          words: "Credit now lasts until day 180",
        })
        .returning(),
    );

    await world.db
      .insert(tables.teamsWorks)
      .values(
        (["nina", "noah"] as const).map((persona) => ({
          assignmentId: news.id,
          doneOn: persona === "nina" ? day(14) : null,
          kind: "news",
          personId: world.people[persona].id,
          trainingId,
        })),
      );

    const read = () => get(world, { capability: seeProgress, sent: { trainingId } });

    await expect(read()).resolves.toMatchObject({
      news: { days: null, done: 1, people: 2, words: "Credit now lasts until day 180" },
    });

    await expect(
      get(world, {
        capability: listProgress,
        sent: { about: "news", state: "notYet", trainingId },
      }),
    ).resolves.toMatchObject({ people: [{ name: "Noah Fischer" }] });

    await world.db
      .update(tables.teamsWorks)
      .set({ doneOn: day(17) })
      .where(matching.teamsWorks({ assignmentId: news.id, doneOn: { isNull: true } }));

    await expect(read()).resolves.toMatchObject({ news: { days: 4, done: 2, people: 2 } });

    await expect(
      ask(world, { as: "elena", capability: seeProgress, sent: { trainingId } }),
    ).resolves.toMatchObject({ data: { news: null } });
  });
});
