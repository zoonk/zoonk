import { randomUUID } from "node:crypto";
import { db, eq, matching, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { signInAs } from "../_test-utils/brand-member";
import { connectTool } from "../_test-utils/brand-tool";
import { DEMO_COMPANY_ID } from "../brands/_utils/demo-company";
import { BRAND_CAPABILITIES } from "../brands/capabilities/registry";
import { runBrandCapability } from "../brands/capabilities/run-capability";
import { searchBrands } from "../brands/directory/list-brands";
import { goLive } from "../brands/pages/go-live";
import { listBrandsOwedWords } from "../brands/words/owed-words";
import { signInCli } from "./_test-utils/sign-in-cli";
import { DEMO_COMPANY } from "./_utils/demo-company";
import { writeDemoCompany } from "./write-demo-company";

async function reviewerFixture() {
  const user = await userFixture();
  vi.stubEnv("STORE_REVIEW_EMAIL", user.email);

  await db.update(tables.users).set({ storeReviewer: true }).where(eq(tables.users.id, user.id));
  return user;
}

async function writeAsStaff() {
  await signInCli();
  return writeDemoCompany({ apply: true });
}

async function ask(name: string, input: unknown = {}) {
  const capability = BRAND_CAPABILITIES.find((candidate) => candidate.name === name);
  return capability && runBrandCapability({ capability, input });
}

describe(writeDemoCompany, () => {
  it("gives the reviewer a company to try that nobody else can open, and starts only it over", async () => {
    const [reviewer, real] = await Promise.all([reviewerFixture(), brandSiteFixture()]);

    await expect(writeAsStaff()).resolves.toStrictEqual({ status: "written" });

    await connectTool({ organizationId: DEMO_COMPANY_ID, user: reviewer });

    await expect(ask("list_problems")).resolves.toMatchObject({
      data: {
        problems: [
          { hasLesson: false, people: 3 },
          { hasLesson: false, people: 2 },
          { hasLesson: true, people: 1 },
        ],
      },
    });

    const lesson = await db.query.lessons.findFirst({ where: { organizationId: DEMO_COMPANY_ID } });

    const read = await ask("get_lesson", { lessonId: lesson?.id });

    expect(JSON.stringify(read)).toContain("A part can come back for 30 days.");

    const proposed = await ask("propose_changes", {
      fixes: [{ changes: [{ id: lesson?.id, model: "Lesson", set: { title: "Sixty days" } }] }],
      requestKey: randomUUID(),
    });

    expect(proposed).toMatchObject({ data: { published: false }, status: "ok" });

    const found = await searchBrands({ language: "en", query: DEMO_COMPANY.name });

    expect(found.map(({ id }) => id)).not.toContain(DEMO_COMPANY_ID);

    await signInAs(reviewer);

    await expect(
      goLive({ organizationId: DEMO_COMPANY_ID, slug: DEMO_COMPANY.slug }),
    ).resolves.toStrictEqual({ status: "refused" });

    await expect(writeAsStaff()).resolves.toStrictEqual({ status: "written" });

    const [waiting, courses, page, owed, sweep] = await Promise.all([
      db.$count(
        tables.contentFixes,
        matching.contentFixes({ organizationId: DEMO_COMPANY_ID, status: "proposed" }),
      ),
      db.$count(tables.courses, eq(tables.courses.organizationId, DEMO_COMPANY_ID)),
      db.query.brandSites.findFirst({ where: { organizationId: real.organization.id } }),
      db.$count(tables.followUps, eq(tables.followUps.userId, reviewer.id)),
      listBrandsOwedWords(),
    ]);

    expect({ courses, owed, waiting }).toStrictEqual({ courses: 1, owed: 0, waiting: 0 });
    expect(sweep).not.toContain(DEMO_COMPANY_ID);
    expect(page).toStrictEqual(real.site);
  });
});
