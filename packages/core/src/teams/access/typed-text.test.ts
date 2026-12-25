import { randomUUID } from "node:crypto";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { get } from "../_test-utils/ask-teams";
import { signedInAs } from "../_test-utils/sign-in";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { getMyCompanies } from "../company/my-companies";
import { openCompany } from "../company/open-company";
import { joinWithLink } from "../joining/ask-to-join";
import { getPeopleList, readPeopleFrom } from "../joining/import-people";
import { makeJoinLink } from "../joining/join-links";
import { seeToday } from "../today/see-today";
import { runOwnCapability } from "./run-own-capability";

const TYPED = "Zoë\u0000 Ávila";
const KEPT = "Zoë Ávila";

async function pasteList({ address: company, as }: TeamsWorld) {
  return as("maya", async () => {
    const list = { fileName: null, text: `${TYPED}, zoe@finch.example` };
    const read = await readPeopleFrom({ company, list });
    const listId = read.status === "ready" ? read.data.id : "";
    return getPeopleList({ company, listId });
  });
}

async function joinByLink(world: TeamsWorld): Promise<string | undefined> {
  const { path } = await get(world, { capability: makeJoinLink, sent: { maxPeople: 5 } });
  const { id: userId } = await userFixture();
  const token = path.slice("/j/".length);
  await signedInAs(userId, () => joinWithLink({ locale: "en", name: TYPED, token }));
  const person = await world.db.query.teamsPeople.findFirst({ where: { userId } });
  return person?.name;
}

/** A null character a paste or a file brings: PostgreSQL would refuse everything saved beside it. */
describe("a null character in what somebody sends", () => {
  it("is gone from a pasted list, a joining name and a new company, whose other words stay", async () => {
    const world = await makeTeamsWorld();

    await expect(pasteList(world)).resolves.toMatchObject({ data: { added: [{ name: KEPT }] } });
    await expect(joinByLink(world)).resolves.toBe(KEPT);

    const { id: userId } = await userFixture();
    const company = `Finch\u0000 ${randomUUID()}`;

    const opened = await signedInAs(userId, () =>
      openCompany({
        city: "New York",
        color: "#1f6f54",
        country: "US",
        domain: null,
        languages: ["en"],
        name: company,
        need: "to calm\u0000 angry customers",
        pageId: null,
        personName: TYPED,
        region: "NY",
        size: 12,
        timeZone: "America/New_York",
        work: ["retail"],
      }),
    );

    expect(opened).toMatchObject({ status: "opened" });

    await expect(signedInAs(userId, () => getMyCompanies())).resolves.toMatchObject({
      companies: [{ name: company.replace("\u0000", ""), personName: KEPT }],
    });
  });

  it("finds no company by a made-up address with one", async () => {
    const world = await makeTeamsWorld();
    const company = `${world.address}\u0000`;

    await expect(
      world.as("nina", () => runOwnCapability({ capability: seeToday, company, sent: {} })),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});
