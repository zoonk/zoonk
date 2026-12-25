import { db, eq, foundRow, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { companyWorld } from "../../_test-utils/company-world";
import { getCompanyJob } from "./get-company-job";
import { listCompanyJobs } from "./list-company-jobs";

type World = Awaited<ReturnType<typeof companyWorld>>;

/** Someone with two plans for the same job, who may not have let the company see what they learn. */
async function applicantFixture({
  consented,
  organizationId,
  openingId: brandOpeningId,
}: {
  consented: boolean;
  openingId: string;
  organizationId: string;
}) {
  const user = await userFixture();

  await Promise.all([
    goalFixture({ brandOpeningId, organizationId, userId: user.id }),
    goalFixture({ brandOpeningId, organizationId, userId: user.id }),
    db
      .insert(tables.brandPeople)
      .values({ consentedAt: consented ? new Date() : null, organizationId, userId: user.id }),
  ]);

  return user;
}

async function hiringWorld(world: World) {
  const { organizationId } = world;

  const { id: openingId } = foundRow(
    await db.query.brandOpenings.findFirst({ where: { organizationId } }),
  );

  const [agreed] = await Promise.all([
    applicantFixture({ consented: true, openingId, organizationId }),
    applicantFixture({ consented: false, openingId, organizationId }),
    db
      .insert(tables.brandOpenings)
      .values({
        applyUrl: "https://jobs.example/buyer",
        organizationId,
        slug: "a-buyer",
        status: "closed",
        title: "A buyer",
      })
      .returning()
      .then(foundRow),
  ]);

  return { agreed, openingId, organizationId };
}

describe("A company's own jobs", () => {
  it("names and counts once each person who let the company see it, open jobs first", async () => {
    const world = await companyWorld();
    const { agreed, openingId, organizationId } = await hiringWorld(world);
    await signInAs(world.owner);

    await expect(listCompanyJobs({ organizationId })).resolves.toMatchObject({
      jobs: [
        { id: openingId, isOpen: true, preparing: 1 },
        { isOpen: false, preparing: 0, title: "A buyer" },
      ],
    });

    await expect(getCompanyJob({ jobId: openingId, organizationId })).resolves.toMatchObject({
      people: [{ email: agreed.email, id: agreed.id }],
      preparing: 1,
    });

    await db
      .delete(tables.subscriptions)
      .where(eq(tables.subscriptions.referenceId, organizationId));

    await expect(getCompanyJob({ jobId: openingId, organizationId })).resolves.toMatchObject({
      people: [],
      preparing: 1,
      subscribed: false,
    });
  });

  it("shows another company nothing", async () => {
    const [world, other] = await Promise.all([companyWorld(), companyWorld()]);
    const { openingId, organizationId } = await hiringWorld(world);
    await signInAs(other.owner);

    await expect(listCompanyJobs({ organizationId })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(
      getCompanyJob({ jobId: openingId, organizationId: other.organizationId }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});
