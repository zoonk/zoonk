import { eq, tables } from "@zoonk/db";
import { beforeAll, describe, expect, it } from "vitest";
import { ask, get } from "../_test-utils/ask-teams";
import { writeOurTrainings } from "../_test-utils/our-trainings";
import { signedInAs } from "../_test-utils/sign-in";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { changeCompanySettings } from "../company/change-company";
import { give } from "../giving/give";
import { bringVisit } from "../try/bring-visit";
import { addLaw } from "./add-law";
import { readRequired } from "./read-required";
import { seeLaw } from "./see-law";

const YORK = "us-harassment-new-york";
const ILLINOIS = "us-harassment-illinois";
const NORTHEAST = "us-harassment-connecticut-delaware-maine";
const OTHERS = "us-harassment-other-states";

type Place = Partial<
  Pick<typeof tables.teamsCompanies.$inferInsert, "city" | "country" | "region">
>;

async function makeCompanyIn(place: Place): Promise<TeamsWorld> {
  const world = await makeTeamsWorld();
  await world.db.update(tables.teamsCompanies).set({ city: null, region: null, ...place });
  return world;
}

/** What the public page picked, brought by whoever opened the company. */
async function bring(world: TeamsWorld, cardId: string) {
  const brought = await signedInAs(world.people.victor.userId, () =>
    bringVisit({
      company: world.address,
      visit: { need: "harassment training", tried: { cardId, kind: "law" } },
    }),
  );

  return brought.kind === "law" ? { ...brought, cardId: await readCard(world, brought) } : brought;
}

async function readCard(world: TeamsWorld, { trainingId }: { trainingId: string }) {
  const training = await world.db.query.teamsTrainings.findFirst({ where: { id: trainingId } });
  return training?.cardId ?? null;
}

async function setUp(world: TeamsWorld, cardId: string): Promise<string> {
  const { id } = await get(world, { capability: addLaw, sent: { cardId } });
  return id;
}

const say = (
  world: TeamsWorld,
  trainingId: string,
  said: Partial<typeof tables.teamsTrainings.$inferInsert>,
) =>
  world.db.update(tables.teamsTrainings).set(said).where(eq(tables.teamsTrainings.id, trainingId));

const moveTo = (world: TeamsWorld, place: Place) =>
  get(world, { capability: changeCompanySettings, sent: place });

describe("a law's course picked before the company's place was known", () => {
  beforeAll(() => writeOurTrainings(YORK, OTHERS));

  it.each<[Place, string]>([
    [{ country: "US", region: "NY" }, YORK],
    [{ city: "Albany", country: "US", region: "NY" }, YORK],
    [{ country: "US", region: "TX" }, OTHERS],
  ])("is the one for %o", async (place, cardId) => {
    const world = await makeCompanyIn(place);

    await expect(bring(world, OTHERS)).resolves.toMatchObject({ cardId, kind: "law" });
    await expect(bring(world, YORK)).resolves.toMatchObject({ cardId, kind: "law" });

    await expect(
      world.db.$count(tables.teamsTrainings, eq(tables.teamsTrainings.cardId, OTHERS)),
    ).resolves.toBe(cardId === OTHERS ? 1 : 0);
  });

  it("is the right one where it isn’t written yet, and never the wrong one where the right one isn’t ours", async () => {
    const england = await makeCompanyIn({ country: "GB", region: "ENG" });
    const unsaid = await makeCompanyIn({ country: "US", region: "IL" });
    const california = await makeCompanyIn({ country: "US", region: "CA" });

    await expect(bring(england, OTHERS)).resolves.toMatchObject({ kind: "law" });

    await expect(
      england.db.$count(tables.teamsTrainings, eq(tables.teamsTrainings.cardId, "gb-harassment")),
    ).resolves.toBe(1);

    // Chicago has dates and hours of its own, so its page asks which is theirs before it's on a list.
    await expect(bring(unsaid, OTHERS)).resolves.toStrictEqual({
      cardId: ILLINOIS,
      kind: "lawPage",
    });

    // Its law asks for a course we haven't written, and that page says so.
    await expect(bring(california, OTHERS)).resolves.toStrictEqual({
      cardId: "us-harassment-california",
      kind: "lawPage",
    });
  });

  it("waits for the state, and then its page leads to the right one", async () => {
    const world = await makeCompanyIn({ country: "US" });
    const see = () => get(world, { capability: seeLaw, sent: { cardId: OTHERS } });

    await expect(bring(world, OTHERS)).resolves.toStrictEqual({ cardId: OTHERS, kind: "lawPage" });
    await expect(see()).resolves.toMatchObject({ asksRegionOf: "US", notForHere: null });

    await moveTo(world, { region: "NY" });

    await expect(see()).resolves.toMatchObject({
      asksRegionOf: null,
      notForHere: { region: "NY", right: { cardId: YORK, trainingId: null } },
    });
  });
});

describe("a company that moves", () => {
  beforeAll(() => writeOurTrainings(YORK, NORTHEAST, OTHERS));

  it("has the course of its new place, with what it said, while nobody was given the old one", async () => {
    const world = await makeCompanyIn({ country: "US", region: "TX" });
    const trainingId = await setUp(world, OTHERS);

    await say(world, trainingId, { answererId: world.people.leo.id });

    await moveTo(world, { region: "NY" });

    await expect(
      world.db.query.teamsTrainings.findFirst({ where: { id: trainingId } }),
    ).resolves.toMatchObject({
      answererId: world.people.leo.id,
      cardId: YORK,
      state: "ready",
      title: "Sexual harassment at work, New\u00A0York",
    });

    await moveTo(world, { region: "ME" });

    await expect(readCard(world, { trainingId })).resolves.toBe(NORTHEAST);
  });

  it("keeps the one it gave, which says which one the law asks for now", async () => {
    const world = await makeCompanyIn({ country: "US", region: "TX" });
    const trainingId = await setUp(world, OTHERS);

    await say(world, trainingId, { state: "ready" });

    await get(world, {
      capability: give,
      sent: {
        by: null,
        to: { kind: "everyone" },
        what: { kind: "training", trainingId },
        whoeverJoins: true,
      },
    });

    await moveTo(world, { region: "NY" });

    await expect(readCard(world, { trainingId })).resolves.toBe(OTHERS);

    await expect(
      get(world, { capability: readRequired, sent: { trainingId } }),
    ).resolves.toMatchObject({
      isGiven: true,
      notForHere: { right: { cardId: YORK, trainingId: null } },
    });

    const right = await setUp(world, YORK);

    await expect(
      get(world, { capability: readRequired, sent: { trainingId } }),
    ).resolves.toMatchObject({ notForHere: { right: { cardId: YORK, trainingId: right } } });
  });

  it("leaves alone the course it added for people of its own in another state", async () => {
    const world = await makeCompanyIn({ country: "US", region: "TX" });

    const { id: trainingId } = await get(world, {
      capability: addLaw,
      sent: { cardId: YORK, place: "US-NY" },
    });

    await expect(
      get(world, { capability: readRequired, sent: { trainingId } }),
    ).resolves.toMatchObject({ notForHere: null });

    await moveTo(world, { region: "FL" });

    await expect(readCard(world, { trainingId })).resolves.toBe(YORK);

    await expect(
      ask(world, { capability: seeLaw, sent: { cardId: "not-a-law" } }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});
