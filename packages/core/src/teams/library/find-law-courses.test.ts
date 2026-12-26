import { sortTeamNeed } from "@zoonk/ai/tasks/teams/sort-team-need";
import { tables } from "@zoonk/db";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ask, get } from "../_test-utils/ask-teams";
import { writeOurTrainings } from "../_test-utils/our-trainings";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { seeDayOne } from "../company/day-one";
import { setUpLaws } from "../required/set-up-laws";
import { searchCompany } from "../search/search-company";
import { sortNeed } from "../trainings/sort-need";
import { searchLibrary } from "./search-library";

vi.mock("@zoonk/ai/tasks/teams/sort-team-need", () => ({ sortTeamNeed: vi.fn() }));

const NEED = "higiene na padaria";
const FOOD = "br-food";
const TITLE = "Manipulação de alimentos";

async function makeBakery(): Promise<TeamsWorld> {
  const world = await makeTeamsWorld();
  await world.db.update(tables.teamsCompanies).set({ country: "BR", languages: ["pt"] });
  return world;
}

function addFood(world: TeamsWorld): Promise<string | undefined> {
  return get(world, { capability: setUpLaws, sent: { cardIds: [FOOD] } }).then(
    ({ trainings }) => trainings[0]?.id,
  );
}

const search = async (world: TeamsWorld, as: "maya" | "writer", words = NEED) =>
  (await get(world, { as, capability: searchLibrary, sent: { words } })).laws;

const sort = (world: TeamsWorld, as: "maya" | "writer", words = NEED) =>
  world.as(as, () => sortNeed({ company: world.address, input: { hasDocuments: false, words } }));

describe("a course on a law, for whoever types what they need in their own words", () => {
  beforeAll(async () => {
    await writeOurTrainings(FOOD);
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("is found in Courses, in the box and in the search, and no model is asked", async () => {
    const world = await makeBakery();
    const found = { cardId: FOOD, title: TITLE, trainingId: null };

    await expect(search(world, "maya")).resolves.toMatchObject([found]);

    await expect(sort(world, "maya")).resolves.toMatchObject({
      data: { law: found, way: "law" },
      status: "ready",
    });

    const everything = await world.as("maya", () =>
      searchCompany({ company: world.address, search: "higiene" }),
    );

    expect(everything?.required).toStrictEqual([{ cardId: FOOD, id: null, title: TITLE }]);
    expect(sortTeamNeed).not.toHaveBeenCalled();
  });

  it("is one page away once it's on the list, and nobody hears of one they can't add", async () => {
    const world = await makeBakery();

    await expect(search(world, "writer")).resolves.toStrictEqual([]);

    const trainingId = await addFood(world);

    await expect(search(world, "writer")).resolves.toMatchObject([{ trainingId }]);

    await expect(sort(world, "writer")).resolves.toMatchObject({
      data: { law: { trainingId }, way: "law" },
    });

    const everything = await world.as("maya", () =>
      searchCompany({ company: world.address, search: "higiene" }),
    );

    expect(everything?.required).toMatchObject([{ id: trainingId }]);
  });

  it("is what the first day opens on, set up already or not", async () => {
    const world = await makeBakery();
    await world.db.delete(tables.teamsWorks);
    await world.db.delete(tables.teamsAssignments);

    await world.db
      .insert(tables.teamsHistories)
      .values({ after: { need: NEED }, by: "person", what: "openCompany" });

    const see = () => ask(world, { capability: seeDayOne });

    await expect(see()).resolves.toMatchObject({
      data: { law: { cardId: FOOD, title: TITLE, trainingId: null } },
    });

    const trainingId = await addFood(world);

    await expect(see()).resolves.toMatchObject({ data: { law: { trainingId } } });
  });

  it("leaves the company's own way of doing it to whoever reads the whole sentence", async () => {
    const world = await makeBakery();

    vi.mocked(sortTeamNeed).mockResolvedValue({
      data: {
        chapters: [],
        conversation: null,
        language: null,
        law: null,
        lessons: [],
        title: "Limpar a cozinha",
        way: "own",
      },
    } as unknown as Awaited<ReturnType<typeof sortTeamNeed>>);

    await expect(
      sort(world, "maya", "o nosso procedimento de higiene na padaria"),
    ).resolves.toMatchObject({ data: { way: "own" } });

    expect(sortTeamNeed).toHaveBeenCalledOnce();
  });
});
