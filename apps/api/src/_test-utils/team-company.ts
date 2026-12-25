import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";

/** A company in Teams that `owner` opened, whose AI may ask for things. */
export async function teamCompanyFixture(owner: {
  email: string;
  id: string;
}): Promise<{ address: string; organizationId: string }> {
  const address = `team-${randomUUID()}`;

  const { id: organizationId } = await organizationFixture({
    kind: "teams",
    name: address,
    slug: `teams-${randomUUID()}`,
  });

  await prisma.teamsCompany.create({
    data: {
      address,
      aiProposes: true,
      country: "US",
      languages: ["en"],
      organizationId,
      timeZone: "UTC",
    },
  });

  const day = new Date("2026-01-05");

  const { id: personId } = await prisma.teamsPerson.create({
    data: {
      approvedAt: day,
      email: owner.email,
      id: randomUUID(),
      name: "Dana",
      organizationId,
      role: "owns",
      userId: owner.id,
    },
  });

  await prisma.teamsStay.create({ data: { fromDay: day, organizationId, personId } });
  return { address, organizationId };
}
