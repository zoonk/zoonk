import { sortTeamNeed } from "@zoonk/ai/tasks/teams/sort-team-need";
import { tables } from "@zoonk/db";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ask, get } from "../_test-utils/ask-teams";
import { writeOurTrainings } from "../_test-utils/our-trainings";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { seeDayOne } from "../company/day-one";
import { addLaw } from "../required/add-law";
import { searchCompany } from "../search/search-company";
import { sortNeed } from "../trainings/sort-need";
import { searchLibrary } from "./search-library";

vi.mock("@zoonk/ai/tasks/teams/sort-team-need", () => ({ sortTeamNeed: vi.fn() }));

const NEED = "higiene na padaria";
const FOOD = "br-food";
const TITLE = "Manipulação de alimentos";
const RESPECT = "es-sexual-violence";
const HYGIENE = "eu-food";

async function makeBakery(): Promise<TeamsWorld> {
  const world = await makeTeamsWorld();
  await world.db.update(tables.teamsCompanies).set({ country: "BR", languages: ["pt"] });
  return world;
}

async function makeTapasBar(): Promise<TeamsWorld> {
  const world = await makeTeamsWorld();
  await world.db.update(tables.teamsCompanies).set({ country: "ES", languages: ["es"] });
  return world;
}

function addFood(world: TeamsWorld): Promise<string> {
  return get(world, { capability: addLaw, sent: { cardId: FOOD } }).then(({ id }) => id);
}

const search = async (world: TeamsWorld, as: "maya" | "writer", words = NEED) =>
  (await get(world, { as, capability: searchLibrary, sent: { words } })).laws;

const sort = (world: TeamsWorld, as: "maya" | "writer", words = NEED) =>
  world.as(as, () => sortNeed({ company: world.address, input: { hasDocuments: false, words } }));

describe("a course on a law, for whoever types what they need in their own words", () => {
  beforeAll(async () => {
    await writeOurTrainings(FOOD, RESPECT);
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

    // Its picture is the library's, which any other test may have drawn by now.
    expect(everything?.required).toMatchObject([
      { cardId: FOOD, id: null, taught: "here", title: TITLE },
    ]);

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

  it("answers to what people call it, where the place's own law calls it something else", async () => {
    const world = await makeTapasBar();

    await expect(search(world, "maya", "acoso")).resolves.toMatchObject([
      { cardId: RESPECT, taught: "here" },
    ]);

    await expect(sort(world, "maya", "acoso")).resolves.toMatchObject({
      data: { law: { cardId: RESPECT }, way: "law" },
    });

    expect(sortTeamNeed).not.toHaveBeenCalled();
  });

  it("says a law is there when we have no course on it, and never opens on that one by itself", async () => {
    const world = await makeTapasBar();

    vi.mocked(sortTeamNeed).mockResolvedValue({
      data: { chapters: [], language: null, law: null, title: "Higiene", way: "new" },
    } as unknown as Awaited<ReturnType<typeof sortTeamNeed>>);

    await expect(search(world, "maya", "higiene alimentaria")).resolves.toMatchObject([
      { cardId: HYGIENE, lessons: null, taught: "noCourse" },
    ]);

    const everything = await world.as("maya", () =>
      searchCompany({ company: world.address, search: "higiene alimentaria" }),
    );

    expect(everything?.required).toMatchObject([{ cardId: HYGIENE, taught: "noCourse" }]);

    await expect(sort(world, "maya", "higiene alimentaria")).resolves.toMatchObject({
      data: { law: null },
    });
  });

  it("is what the first day opens on, set up already or not", async () => {
    const world = await makeBakery();
    await world.db.delete(tables.teamsWorks);
    await world.db.delete(tables.teamsAssignments);
    await world.db.update(tables.teamsSituations).set({ state: "retired" });
    await world.db.update(tables.teamsTrainings).set({ state: "retired" });

    await world.db
      .insert(tables.teamsHistories)
      .values({ after: { need: NEED }, by: "person", what: "openCompany" });

    const see = () => ask(world, { capability: seeDayOne });

    await expect(see()).resolves.toMatchObject({
      data: { ready: { cardId: FOOD, kind: "law", title: TITLE, trainingId: null } },
    });

    const trainingId = await addFood(world);

    await expect(see()).resolves.toMatchObject({ data: { ready: { trainingId } } });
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
