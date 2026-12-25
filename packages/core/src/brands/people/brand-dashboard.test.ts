import { randomUUID } from "node:crypto";
import { type Goal, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import {
  brandMemberFixture,
  openBrandAction,
  signBrandAction,
  signInAs,
  signInWithPasskey,
} from "../../_test-utils/brand-member";
import { connectTool } from "../../_test-utils/brand-tool";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { approveBrandAction } from "../approvals/brand-action-approval";
import { getPerson, listPeople as listNamed } from "../capabilities/reads/people";
import { runBrandCapability } from "../capabilities/run-capability";
import { stopSharingWithCompany } from "../following/company-sharing";
import { getBrandHome } from "../numbers/get-brand-home";
import { putAwayHomeCard } from "../numbers/put-away-card";
import { getBrandLanguages } from "../pages/get-brand-languages";
import { getBrandProblem } from "../problems/get-brand-problem";
import { listBrandProblems } from "../problems/list-brand-problems";
import { getBrandDashboard } from "../sites/get-dashboard";
import { openPeopleFile } from "./export-people";
import { getBrandPerson } from "./get-brand-person";
import { listBrandPeople } from "./list-brand-people";

type Company = Awaited<ReturnType<typeof brandSiteFixture>>;

async function subscribe(organizationId: string) {
  await db
    .insert(tables.subscriptions)
    .values({
      periodStart: new Date(),
      plan: "brand",
      referenceId: organizationId,
      status: "active",
    });
}

async function companyFixture({ subscribed = true }: { subscribed?: boolean } = {}) {
  const company = await brandSiteFixture();

  if (subscribed) {
    await subscribe(company.organization.id);
  }

  return company;
}

/** Someone who brought a problem to the company in their own words. */
async function askerFixture({
  agreed = true,
  company,
  problemId,
  words,
}: {
  agreed?: boolean;
  company: Company;
  problemId?: string;
  words: string;
}) {
  const user = await userFixture();
  const organizationId = company.organization.id;
  const brandProblemId = problemId ?? company.problem.id;

  const [goal] = await Promise.all([
    goalFixture({ brandProblemId, organizationId, title: "Get paid", userId: user.id }),
    db
      .insert(tables.onboardingDrafts)
      .values({
        brandProblemId,
        language: "en",
        organizationId,
        prompt: words,
        status: "understood",
        timeZone: "UTC",
        userId: user.id,
      })
      .returning()
      .then(foundRow),
    db
      .insert(tables.brandPeople)
      .values({ consentedAt: agreed ? new Date() : null, organizationId, userId: user.id })
      .returning()
      .then(foundRow),
  ]);

  return { goal, user };
}

function finish({
  goal,
  lessonId = randomUUID(),
  at,
}: {
  at?: Date;
  goal: Goal;
  lessonId?: string;
}) {
  return learningEventFixture({
    contentIds: { lessonId },
    endedAt: at,
    goalId: goal.id,
    userId: goal.userId,
  });
}

function unansweredProblem(organizationId: string, title: string) {
  return db
    .insert(tables.brandProblems)
    .values({
      answerable: false,
      identityKey: randomUUID(),
      language: "en",
      organizationId,
      summary: title,
      ticketCount: 1,
      title,
    })
    .returning()
    .then(foundRow);
}

/** Everyone in the company's file, as its owner downloads it once a passkey approved it. */
async function readFile(organizationId: string) {
  const owner = foundRow(
    await db.query.members.findFirst({
      where: { organizationId, role: "owner" },
      with: { user: true },
    }),
  );

  const key = await signInWithPasskey(owner.user);

  const requestId = await openBrandAction({
    action: { input: {}, kind: "exportPeople" },
    organizationId,
  });

  const approved = await approveBrandAction(await signBrandAction({ key, requestId }));
  const url = new URL("returnTo" in approved ? approved.returnTo : "");
  const opened = await openPeopleFile({ file: url.searchParams.get("file") ?? "", organizationId });
  return "people" in opened ? Array.fromAsync(opened.people) : [];
}

function readById(company: { organizationId: string }, ids: { person: string; problem: string }) {
  return Promise.all([
    getBrandProblem({ ...company, problemId: ids.problem }),
    getBrandPerson({ ...company, personId: ids.person }),
  ]);
}

describe("what a company reads about its learners", () => {
  it("leads with the problem most people have that no lesson answers", async () => {
    const company = await companyFixture();
    const organizationId = company.organization.id;
    const waiting = await unansweredProblem(organizationId, "Export my invoices");

    const [first] = await Promise.all([
      askerFixture({ company, problemId: waiting.id, words: "How do I export?" }),
      askerFixture({ company, words: "Nobody pays me" }),
      askerFixture({ agreed: false, company, words: "Late again" }),
      askerFixture({ company, words: "Three weeks late" }),
    ]);

    // Studied on zoonk.com and in another company: neither is this company's business.
    const elsewhere = await goalFixture({ userId: first.user.id });

    await Promise.all([
      finish({ goal: first.goal }),
      finish({ goal: first.goal }),
      finish({ at: new Date(Date.now() - MS_PER_WEEK), goal: first.goal }),
      finish({ at: new Date(Date.now() - 2 * MS_PER_WEEK), goal: elsewhere }),
    ]);

    await signInAs(company.owner);

    const home = await getBrandHome({ organizationId });

    expect(home).toMatchObject({
      status: "ready",
      topProblem: { id: waiting.id, people: 1, tickets: 1 },
    });

    expect("weeks" in home && home.weeks.map((week) => week.people)).toStrictEqual([
      0, 0, 0, 0, 0, 0, 1, 1,
    ]);

    await expect(listBrandProblems({ organizationId })).resolves.toMatchObject({
      answered: { problems: [{ id: company.problem.id, people: 3, tickets: 0 }] },
      waiting: { problems: [{ id: waiting.id }] },
    });
  });

  it("stays new while only its owner tries it, and never sells them their own team", async () => {
    const company = await companyFixture({ subscribed: false });
    const organizationId = company.organization.id;
    const waiting = await unansweredProblem(organizationId, "Export my invoices");

    await db
      .update(tables.brandProblems)
      .set({ ticketCount: 0 })
      .where(eq(tables.brandProblems.id, waiting.id));

    const trying = await askerFixture({ company, problemId: waiting.id, words: "Testing this" });

    await db
      .insert(tables.members)
      .values({ organizationId, role: "owner", userId: trying.user.id });

    await finish({ goal: trying.goal });
    await signInAs(trying.user);

    await expect(getBrandHome({ organizationId })).resolves.toMatchObject({
      isNew: true,
      topProblem: null,
    });

    await expect(listBrandPeople({ organizationId })).resolves.toMatchObject({ recentLearners: 0 });

    const { goal } = await askerFixture({ company, words: "Nobody pays me" });
    await finish({ goal });

    await expect(getBrandHome({ organizationId })).resolves.toMatchObject({ isNew: false });

    await expect(listBrandPeople({ organizationId })).resolves.toMatchObject({ recentLearners: 1 });
  });

  it("offers each person what the company doesn't do yet, until they put it away", async () => {
    const company = await companyFixture();
    const organizationId = company.organization.id;
    const { user: teammate } = await brandMemberFixture({ organizationId, role: "member" });

    const readCards = async () => {
      const home = await getBrandHome({ organizationId });
      return "cards" in home ? home.cards : null;
    };

    await signInAs(company.owner);

    // A second person is on the team already, so nobody is told to invite one.
    await expect(readCards()).resolves.toStrictEqual(["problems", "ai", "lessons", "jobs"]);

    await Promise.all([1, 2].map(() => putAwayHomeCard({ card: "ai", organizationId })));

    await db
      .update(tables.brandSites)
      .set({ jobsUrl: "https://papertrail.example/jobs" })
      .where(eq(tables.brandSites.organizationId, organizationId));

    await expect(readCards()).resolves.toStrictEqual(["problems", "lessons"]);

    await signInAs(teammate);

    await expect(readCards()).resolves.toStrictEqual(["problems", "ai", "lessons"]);
  });

  it("ends the last week on the reader's own day, not on tomorrow in UTC", async () => {
    freezeClock();
    vi.setSystemTime("2026-12-23T02:00:00Z");
    const company = await companyFixture();
    const { organizationId } = company.site;
    await signInAs(company.owner);

    const startsOn = async (timeZone?: string) => {
      const home = await getBrandHome({ organizationId, timeZone });
      return "weeks" in home && home.weeks.at(-1)?.startsOn;
    };

    await expect(startsOn("America/Sao_Paulo")).resolves.toBe("2026-12-16");
    await expect(startsOn("Asia/Tokyo")).resolves.toBe("2026-12-17");
  });

  it("names only people who agreed, and only to a company that pays", async () => {
    const company = await companyFixture();
    const organizationId = company.organization.id;

    const [ana, ben] = await Promise.all([
      askerFixture({ company, words: "Nobody pays me" }),
      askerFixture({ agreed: false, company, words: "Do not show this" }),
      askerFixture({ company, words: company.problem.title }),
    ]);

    await signInAs(company.owner);

    const read = () =>
      Promise.all([
        listBrandPeople({ organizationId }),
        getBrandProblem({ organizationId, problemId: company.problem.id }),
        getBrandPerson({ organizationId, personId: ana.user.id }),
        getBrandPerson({ organizationId, personId: ben.user.id }),
      ]);

    const [people, problem, agreed, silent] = await read();

    expect(people).toMatchObject({
      counts: { everyone: 2 },
      people: expect.arrayContaining([expect.objectContaining({ email: ana.user.email })]),
      unnamed: 1,
    });

    expect(problem).toMatchObject({
      problem: { people: 3 },
      words: [{ person: { id: ana.user.id }, words: "Nobody pays me" }],
    });

    expect(JSON.stringify(people)).not.toContain(ben.user.email);
    expect(agreed).toMatchObject({ person: { wants: "Nobody pays me" }, status: "ready" });
    expect(silent).toStrictEqual({ status: "notFound" });

    await db
      .delete(tables.subscriptions)
      .where(eq(tables.subscriptions.referenceId, organizationId));

    const unpaid = JSON.stringify(await read());

    expect(unpaid).toContain('"status":"counted"');
    expect(unpaid).not.toContain(ana.user.email);
    expect(unpaid).not.toContain("Nobody pays me");
  });

  it("shows a follower's name and email, and nothing of what they learn", async () => {
    const company = await companyFixture();
    const organizationId = company.organization.id;
    const { goal, user } = await askerFixture({ agreed: false, company, words: "My own secret" });
    const secrets = ["My own secret", goal.title, "ana_rides", "https://pictures.example/ana.png"];

    await Promise.all([
      finish({ goal, lessonId: company.answer.lessons[0]?.lesson.id }),
      db
        .update(tables.users)
        .set({ image: "https://pictures.example/ana.png", username: "ana_rides" })
        .where(eq(tables.users.id, user.id)),
      db
        .update(tables.brandPeople)
        .set({ followAgreedAt: new Date(), followedAt: new Date() })
        .where(matching.brandPeople({ organizationId, userId: user.id })),
    ]);

    await signInAs(company.owner);

    const [list, person, jobs] = await Promise.all([
      listBrandPeople({ organizationId }),
      getBrandPerson({ organizationId, personId: user.id }),
      listBrandPeople({ organizationId, view: "jobs" }),
    ]);

    expect(list).toMatchObject({
      people: [{ email: user.email, image: null, learning: null, lessons: 0, name: user.name }],
      unnamed: 0,
    });

    expect(person).toMatchObject({
      person: { email: user.email, followsOnly: true, learning: [], lessons: 0, wants: null },
    });

    expect(jobs).toMatchObject({ people: [] });

    const file = await readFile(organizationId);

    expect(file).toMatchObject([
      { email: user.email, follows: true, learning: null, lessons: 0, username: null },
    ]);

    const read = JSON.stringify([list, person, file]);

    expect(secrets.filter((secret) => read.includes(secret))).toStrictEqual([]);

    // Unfollowing takes the name back.
    await db
      .update(tables.brandPeople)
      .set({ followAgreedAt: null, followedAt: null })
      .where(matching.brandPeople({ organizationId, userId: user.id }));

    await expect(getBrandPerson({ organizationId, personId: user.id })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("never names a plan about one person's own case, which can come from their file", async () => {
    const company = await companyFixture();
    const organizationId = company.organization.id;
    const { goal, user } = await askerFixture({ company, words: "Look at my invoice" });

    const request = foundRow(
      await db.query.onboardingDrafts.findFirst({ where: { userId: user.id } }),
    );

    await db
      .update(tables.goals)
      .set({
        brandProblemId: null,
        displayName: "Collect the 940 from Rosa Lima",
        onboardingDraftId: request.id,
        title: "Collect the 940 from Rosa Lima",
      })
      .where(eq(tables.goals.id, goal.id));

    await signInAs(company.owner);

    const read = JSON.stringify(
      await Promise.all([
        listBrandPeople({ organizationId }),
        getBrandPerson({ organizationId, personId: user.id }),
        readFile(organizationId),
      ]),
    );

    expect(read).toContain('"learning":{"title":null}');
    expect(read).not.toContain("Rosa Lima");
  });

  it("counts a lesson finished twice once, and shows how far a plan is", async () => {
    const company = await companyFixture();
    const organizationId = company.organization.id;
    const { goal, user } = await askerFixture({ company, words: "Nobody pays me" });
    const lessonId = company.answer.lessons[0]?.lesson.id;

    await Promise.all([
      finish({ goal, lessonId }),
      finish({ goal, lessonId }),
      planFixture({
        goalId: goal.id,
        items: [
          { kind: "lesson", lessonId, status: "done" },
          { kind: "lesson" },
          { kind: "lesson", status: "skipped" },
        ],
      }),
    ]);

    await signInAs(company.owner);

    await expect(getBrandPerson({ organizationId, personId: user.id })).resolves.toMatchObject({
      person: { learning: [{ done: 1, total: 2 }], lessons: 1 },
    });
  });

  it("answers another company's ids like ids that don't exist", async () => {
    const [mine, theirs] = await Promise.all([companyFixture(), companyFixture()]);
    const stranger = await askerFixture({ company: theirs, words: "Secret of another company" });
    await signInAs(mine.owner);

    const inMine = { organizationId: mine.organization.id };
    const inTheirs = { organizationId: theirs.organization.id };

    const ids = { person: stranger.user.id, problem: theirs.problem.id };

    await expect(readById(inMine, ids)).resolves.toStrictEqual(
      await readById(inMine, { person: randomUUID(), problem: randomUUID() }),
    );

    const lists = JSON.stringify(
      await Promise.all([
        getBrandDashboard(inMine.organizationId),
        getBrandHome(inMine),
        listBrandProblems(inMine),
        getBrandLanguages(inMine.organizationId),
        listBrandPeople({ ...inMine, page: 2, view: "following" }),
        listBrandPeople(inMine),
      ]),
    );

    expect(lists).not.toContain(theirs.organization.id);
    expect(lists).not.toContain(theirs.problem.id);
    expect(lists).not.toContain(stranger.user.id);

    const refused = await Promise.all([
      getBrandDashboard(inTheirs.organizationId),
      getBrandHome(inTheirs),
      listBrandProblems(inTheirs),
      getBrandLanguages(inTheirs.organizationId),
      listBrandPeople(inTheirs),
      openPeopleFile({ ...inTheirs, file: randomUUID() }),
      readById(inTheirs, ids),
    ]);

    expect(new Set(refused.flat().map((answer) => answer.status))).toStrictEqual(
      new Set(["notFound"]),
    );
  });

  it("downloads everyone who agreed only for the admin whose passkey approved it", async () => {
    const company = await companyFixture();
    const organizationId = company.organization.id;

    const [ana, ben, { user: admin }, { user: other }] = await Promise.all([
      askerFixture({ company, words: "Nobody pays me" }),
      askerFixture({ agreed: false, company, words: "Not me" }),
      brandMemberFixture({ organizationId, role: "admin" }),
      brandMemberFixture({ organizationId, role: "admin" }),
    ]);

    const key = await signInWithPasskey(admin);

    const requestId = await openBrandAction({
      action: { input: {}, kind: "exportPeople" },
      organizationId,
    });

    await expect(openPeopleFile({ file: requestId, organizationId })).resolves.toStrictEqual({
      status: "notFound",
    });

    const approved = await approveBrandAction(await signBrandAction({ key, requestId }));
    const url = new URL("returnTo" in approved ? approved.returnTo : "");
    const file = url.searchParams.get("file") ?? "";
    const opened = await openPeopleFile({ file, organizationId });
    const people = "people" in opened ? await Array.fromAsync(opened.people) : [];

    expect(people.map((person) => person.email)).toStrictEqual([ana.user.email]);
    expect(people.map((person) => person.email)).not.toContain(ben.user.email);

    await signInAs(other);

    await expect(openPeopleFile({ file, organizationId })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("stops naming someone everywhere once they stop sharing, an approved download included", async () => {
    const company = await companyFixture();
    const organizationId = company.organization.id;
    const problemId = company.problem.id;

    const [ana, ben] = await Promise.all([
      askerFixture({ company, words: "Nobody pays me" }),
      askerFixture({ company, words: "Three weeks late" }),
    ]);

    const key = await signInWithPasskey(company.owner);

    const requestId = await openBrandAction({
      action: { input: {}, kind: "exportPeople" },
      organizationId,
    });

    const approved = await approveBrandAction(await signBrandAction({ key, requestId }));
    const url = new URL("returnTo" in approved ? approved.returnTo : "");
    const file = url.searchParams.get("file") ?? "";

    await signInAs(ana.user);
    await stopSharingWithCompany({ brandId: organizationId });
    await signInAs(company.owner);

    const personId = ana.user.id;

    const [people, person, problem, opened] = await Promise.all([
      listBrandPeople({ organizationId }),
      getBrandPerson({ organizationId, personId }),
      getBrandProblem({ organizationId, problemId }),
      openPeopleFile({ file, organizationId }),
    ]);

    const downloaded = "people" in opened ? await Array.fromAsync(opened.people) : [];

    await connectTool({ organizationId, user: company.owner });

    const [listed, told] = await Promise.all([
      runBrandCapability({ capability: listNamed, input: {} }),
      runBrandCapability({ capability: getPerson, input: { personId } }),
    ]);

    expect(person.status).toBe("notFound");
    expect(told.status).toBe("notFound");
    expect(downloaded.map(({ email }) => email)).toStrictEqual([ben.user.email]);
    expect(people).toMatchObject({ counts: { everyone: 1 }, unnamed: 1 });

    const shown = JSON.stringify([people, problem, listed]);

    expect(shown).toContain(ben.user.email);
    expect(shown).not.toContain(ana.user.email);
    expect(shown).not.toContain("Nobody pays me");
  });

  it("reads someone without a name by their email, wherever the company sees who they are", async () => {
    const company = await companyFixture();
    const organizationId = company.organization.id;
    const problemId = company.problem.id;
    const { user } = await askerFixture({ company, words: "Nobody pays me" });
    await db.update(tables.users).set({ name: "" }).where(eq(tables.users.id, user.id));
    await signInAs(company.owner);

    await expect(listBrandPeople({ organizationId })).resolves.toMatchObject({
      people: [{ email: user.email, name: user.email }],
    });

    await expect(getBrandPerson({ organizationId, personId: user.id })).resolves.toMatchObject({
      person: { name: user.email },
    });

    await expect(getBrandProblem({ organizationId, problemId })).resolves.toMatchObject({
      words: [{ person: { name: user.email } }],
    });
  });
});
