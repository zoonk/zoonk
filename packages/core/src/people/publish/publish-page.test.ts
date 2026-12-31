import { randomUUID } from "node:crypto";
import { checkPageWordRows } from "@zoonk/ai/tasks/people/check-page-words";
import { db, eq, tables } from "@zoonk/db";
import { certificateFixture } from "@zoonk/testing/fixtures/certificates";
import { personFixture } from "@zoonk/testing/fixtures/people";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { listOwed } from "../../_test-utils/follow-ups";
import { mockGuestSession, mockSession } from "../../_test-utils/mock-session";
import { OWN_JOB, hiddenJobFixture } from "../../_test-utils/own-job-fixture";
import { signInStaffWithPasskey, withApproval } from "../../_test-utils/staff-approval";
import { courseContentTagsSchema } from "../../cache/course-content-tags";
import { banUserForAdmin, unbanUserForAdmin } from "../../staff/user-account-writes";
import { reconcileStoreSubscription } from "../../subscriptions/reconcile-store-subscription";
import { updateCurrentUser } from "../../users/current-user";
import { addPageInterest } from "../profile/interests";
import { addPageRole } from "../profile/roles";
import { saveOwnPageDetails } from "../profile/save-details";
import { setPageVisibility } from "../profile/visibility";
import { getPublicPerson } from "../public/get-public-person";
import { LATE_CHECK_MS } from "../safety/waiting-changes";
import { deliverPageNotice } from "./page-notice";
import { publishOwnPage, unpublishOwnPage } from "./publish-page";

const ADULT = { birthYear: 1990, language: "en" } as const;

/** The check as it stands, with these words refused. */
function refuse(...refused: string[]) {
  vi.mocked(checkPageWordRows).mockImplementation(async ({ rows }) => ({
    refused: rows.map((row) => refused.includes(row)),
    runs: [],
    systemPrompt: "",
  }));
}

function checkedRows(): string[] {
  return vi.mocked(checkPageWordRows).mock.calls.flatMap(([{ rows }]) => [...rows]);
}

async function privatePerson() {
  const person = await personFixture({
    name: "Ana Souza",
    profile: { adultOn: null, language: null, publishedAt: null },
  });

  mockSession(person.id);
  return person;
}

function readProfile(userId: string) {
  return db.query.profiles.findFirst({ where: { userId } });
}

async function owesNotice(userId: string): Promise<boolean> {
  const owed = await listOwed(userId);
  return owed.some(({ kind }) => kind === "expirePersonPage");
}

async function forgetNotices(userId: string) {
  await db.delete(tables.followUps).where(eq(tables.followUps.userId, userId));
}

describe("publishing one's own page", () => {
  beforeEach(() => {
    vi.mocked(checkPageWordRows).mockClear();
    refuse();
  });

  it("shows only what's switched on, once every word of it passed the check", async () => {
    const person = await privatePerson();
    const [shown, hidden] = [randomUUID(), randomUUID()];
    await addPageRole({ ...OWN_JOB, id: shown });
    await addPageRole({ ...OWN_JOB, id: hidden, title: "Night porter" });
    await setPageVisibility({ id: hidden, isShown: false, section: "roles" });

    expect(checkedRows()).toStrictEqual([]);
    await expect(getPublicPerson(person.username)).resolves.toBeNull();
    await expect(publishOwnPage(ADULT)).resolves.toMatchObject({ status: "saved" });

    expect(checkedRows()).toStrictEqual(
      expect.arrayContaining(["Ana Souza", person.username, OWN_JOB.title, OWN_JOB.placeName]),
    );

    expect(checkedRows()).not.toContain("Night porter");

    const page = await getPublicPerson(person.username);

    expect(page?.experience.flatMap(({ roles }) => roles.map(({ title }) => title))).toStrictEqual([
      OWN_JOB.title,
    ]);

    await expect(owesNotice(person.id)).resolves.toBe(true);
  });

  it("names the things whose words can't be public, and publishes nothing", async () => {
    const person = await privatePerson();
    const id = randomUUID();
    await addPageRole({ ...OWN_JOB, id, line: "Something hateful" });
    refuse("Something hateful");

    await expect(publishOwnPage(ADULT)).resolves.toStrictEqual({
      ids: [id],
      status: "refused",
      texts: ["Something hateful"],
    });

    await expect(getPublicPerson(person.username)).resolves.toBeNull();
    await expect(owesNotice(person.id)).resolves.toBe(false);
  });

  it("checks a word written while it was checking the others", async () => {
    const person = await privatePerson();
    refuse("Something hateful");

    vi.mocked(checkPageWordRows).mockImplementationOnce(async ({ rows }) => {
      await db
        .insert(tables.interests)
        .values({
          isShown: true,
          position: 0,
          title: "Something hateful",
          userId: person.id,
          verb: "read",
        });

      return { refused: rows.map(() => false), runs: [], systemPrompt: "" };
    });

    await expect(publishOwnPage(ADULT)).resolves.toMatchObject({ status: "refused" });
    await expect(getPublicPerson(person.username)).resolves.toBeNull();
  });

  it("keeps the day someone is an adult, and neither the year nor the month", async () => {
    vi.setSystemTime(new Date("2026-12-28T12:00:00Z"));
    const person = await privatePerson();

    await expect(publishOwnPage({ language: "en" })).resolves.toStrictEqual({
      needs: "birthYear",
      status: "incomplete",
    });

    await expect(publishOwnPage({ birthYear: 2008, language: "en" })).resolves.toStrictEqual({
      needs: "birthMonth",
      status: "incomplete",
    });

    await expect(publishOwnPage(ADULT)).resolves.toStrictEqual({
      needs: "birthMonth",
      status: "incomplete",
    });

    const answer = { birthMonth: 5, birthYear: 2008, language: "en" } as const;

    await expect(publishOwnPage(answer)).resolves.toMatchObject({ status: "saved" });

    const profile = await readProfile(person.id);

    expect(profile?.adultOn?.toISOString()).toBe("2026-12-28T00:00:00.000Z");
    expect(JSON.stringify(profile)).not.toContain("2008");

    vi.useRealTimers();
  });

  it("keeps a minor's page private, whatever they answer next", async () => {
    vi.setSystemTime(new Date("2026-12-28T12:00:00Z"));
    const person = await privatePerson();
    const adultOn = new Date("2029-01-01T00:00:00Z");

    await expect(publishOwnPage({ birthYear: 2010, language: "en" })).resolves.toStrictEqual({
      adultOn,
      status: "tooYoung",
    });

    await expect(publishOwnPage(ADULT)).resolves.toStrictEqual({ adultOn, status: "tooYoung" });
    await expect(getPublicPerson(person.username)).resolves.toBeNull();
    expect(checkPageWordRows).not.toHaveBeenCalled();

    vi.useRealTimers();
  });

  it("isn't there for a guest, someone signed out, a page with no username or name, or one taken down", async () => {
    const [guest, unaddressed, nameless, removed] = await Promise.all([
      userFixture(),
      userFixture(),
      personFixture({ name: "", profile: { publishedAt: null } }),
      personFixture({ profile: { removedAt: new Date(), removedReason: "spam" } }),
    ]);

    mockSession(null);

    await expect(publishOwnPage(ADULT)).resolves.toStrictEqual({ status: "unauthorized" });

    mockGuestSession(guest.id);

    await expect(publishOwnPage(ADULT)).resolves.toStrictEqual({ status: "accountNeeded" });

    mockSession(unaddressed.id);

    await expect(publishOwnPage(ADULT)).resolves.toStrictEqual({
      needs: "username",
      status: "incomplete",
    });

    mockSession(nameless.id);

    await expect(publishOwnPage(ADULT)).resolves.toStrictEqual({
      needs: "username",
      status: "incomplete",
    });

    mockSession(removed.id);

    await expect(publishOwnPage(ADULT)).resolves.toStrictEqual({ status: "removed" });
  });

  it("shows a passed test with the skill it was published with", async () => {
    const person = await privatePerson();
    const certificate = await certificateFixture({ testedAt: new Date(), userId: person.id });
    await setPageVisibility({ id: certificate.id, isShown: true, section: "skills" });

    await db
      .update(tables.profileSkills)
      .set({ showsTest: false })
      .where(eq(tables.profileSkills.id, certificate.id));

    await publishOwnPage(ADULT);
    const page = await getPublicPerson(person.username);

    expect(page?.skills[0]?.test).not.toBeNull();
  });

  it("answers Publish sent twice together the same way, with one check and one charge", async () => {
    const person = await privatePerson();

    const answers = await Promise.all([publishOwnPage(ADULT), publishOwnPage(ADULT)]);

    expect(answers.map(({ status }) => status)).toStrictEqual(["saved", "saved"]);
    expect(checkPageWordRows).toHaveBeenCalledOnce();

    await expect(
      db.query.usageRecords.findMany({ where: { kind: "assist", userId: person.id } }),
    ).resolves.toHaveLength(1);

    vi.mocked(checkPageWordRows).mockClear();

    await expect(publishOwnPage(ADULT)).resolves.toMatchObject({ change: { changed: false } });
    expect(checkPageWordRows).not.toHaveBeenCalled();
    await expect(getPublicPerson(person.username)).resolves.not.toBeNull();
  });
});

/** Holds the next check open until it's let go. */
function holdNextCheck() {
  const [started, released] = [Promise.withResolvers<null>(), Promise.withResolvers<null>()];

  vi.mocked(checkPageWordRows).mockImplementationOnce(async ({ rows }) => {
    started.resolve(null);
    await released.promise;
    return { refused: rows.map(() => false), runs: [], systemPrompt: "" };
  });

  return { release: () => released.resolve(null), started: started.promise };
}

describe("the owner's last choice", () => {
  beforeEach(() => {
    vi.mocked(checkPageWordRows).mockClear();
    refuse();
  });

  it("keeps the page private when a Publish from before ends late", async () => {
    const person = await privatePerson();
    const { release, started } = holdNextCheck();
    const late = publishOwnPage(ADULT);
    await started;
    vi.setSystemTime(Date.now() + LATE_CHECK_MS);

    await expect(publishOwnPage(ADULT)).resolves.toMatchObject({ change: { changed: true } });
    await expect(getPublicPerson(person.username)).resolves.not.toBeNull();

    await unpublishOwnPage();
    release();

    await expect(late).resolves.toMatchObject({ change: { page: { state: "private" } } });
    await expect(getPublicPerson(person.username)).resolves.toBeNull();

    vi.useRealTimers();
  });

  it("charges once for a Publish pressed again while its slow check runs", async () => {
    const person = await privatePerson();
    const { release, started } = holdNextCheck();
    const first = publishOwnPage(ADULT);
    await started;
    vi.setSystemTime(Date.now() + LATE_CHECK_MS);

    await expect(publishOwnPage(ADULT)).resolves.toMatchObject({ status: "saved" });

    release();
    vi.useRealTimers();

    await expect(first).resolves.toMatchObject({ status: "saved" });
    await expect(getPublicPerson(person.username)).resolves.not.toBeNull();

    await expect(
      db.query.usageRecords.findMany({ where: { kind: "assist", userId: person.id } }),
    ).resolves.toHaveLength(1);
  });

  it("keeps the page private when it's made private before its first check ends", async () => {
    const person = await privatePerson();
    const { release, started } = holdNextCheck();
    const late = publishOwnPage(ADULT);
    await started;
    await unpublishOwnPage();
    release();
    await late;

    await expect(getPublicPerson(person.username)).resolves.toBeNull();
  });

  it("keeps hidden what's switched off again before the words it would show are checked", async () => {
    const { id, person } = await hiddenJobFixture();
    const { release, started } = holdNextCheck();
    const late = setPageVisibility({ id, isShown: true, section: "roles" });
    await started;
    await setPageVisibility({ id, isShown: false, section: "roles" });
    release();
    await late;

    await expect(getPublicPerson(person.username)).resolves.toMatchObject({ experience: [] });
  });

  it("saves of an earlier edit only what a later one didn't decide", async () => {
    const person = await personFixture();
    mockSession(person.id);
    const { release, started } = holdNextCheck();
    const late = saveOwnPageDetails({ line: "I like boats", place: "Santos, Brazil" });
    await started;
    await saveOwnPageDetails({ place: "" });
    release();
    await late;

    await expect(getPublicPerson(person.username)).resolves.toMatchObject({
      line: "I like boats",
      place: null,
    });
  });
});

describe("a page others read", () => {
  beforeEach(() => {
    vi.mocked(checkPageWordRows).mockClear();
    refuse();
  });

  it("refuses a later edit that can't be public, and keeps what was there", async () => {
    const person = await personFixture({ profile: { line: "I like boats" } });
    mockSession(person.id);
    refuse("Something hateful");

    await expect(saveOwnPageDetails({ line: "Something hateful" })).resolves.toStrictEqual({
      ids: ["line"],
      status: "refused",
      texts: ["Something hateful"],
    });

    await expect(getPublicPerson(person.username)).resolves.toMatchObject({ line: "I like boats" });
    await expect(owesNotice(person.id)).resolves.toBe(false);
  });

  it("goes private at once, and stays so when an edit that was being checked comes back", async () => {
    const person = await personFixture();
    mockSession(person.id);

    vi.mocked(checkPageWordRows).mockImplementationOnce(async ({ rows }) => {
      await unpublishOwnPage();
      return { refused: rows.map(() => false), runs: [], systemPrompt: "" };
    });

    await saveOwnPageDetails({ line: "Written before it was hidden" });

    await expect(getPublicPerson(person.username)).resolves.toBeNull();
    await expect(readProfile(person.id)).resolves.toMatchObject({ publishedAt: null });
    await expect(owesNotice(person.id)).resolves.toBe(true);
  });

  it("owes the other apps a notice for each thing taken back, and none for a private page", async () => {
    const [person, stranger] = await Promise.all([
      personFixture(),
      personFixture({ profile: { publishedAt: null } }),
    ]);

    const id = randomUUID();
    const interest = { id, line: null, productId: null, title: "Swimming", verb: "do" } as const;
    mockSession(person.id);
    await addPageInterest(interest);
    await forgetNotices(person.id);

    await setPageVisibility({ id, isShown: false, section: "interests" });

    await expect(owesNotice(person.id)).resolves.toBe(true);

    mockSession(stranger.id);
    await addPageInterest({ ...interest, id: randomUUID() });

    await expect(owesNotice(stranger.id)).resolves.toBe(false);
  });

  it("closes when its owner is banned, and opens again after", async () => {
    const person = await personFixture();
    const { key } = await signInStaffWithPasskey();
    const { id: userId } = person;

    await withApproval(key, (approval) =>
      banUserForAdmin({ approval, expiresAt: null, reason: null, userId }),
    );

    await expect(getPublicPerson(person.username)).resolves.toBeNull();
    await expect(owesNotice(userId)).resolves.toBe(true);

    await forgetNotices(userId);

    await withApproval(key, (approval) => unbanUserForAdmin({ approval, userId }));

    await expect(getPublicPerson(person.username)).resolves.not.toBeNull();
    await expect(owesNotice(userId)).resolves.toBe(true);
  });

  it("is told to every app when a subscription starts or ends, which moves its address", async () => {
    const person = await personFixture();
    const now = Date.now();

    const plus = {
      billingInterval: "month",
      cancelAt: null,
      cancelAtPeriodEnd: false,
      canceledAt: null,
      endedAt: null,
      periodEnd: new Date(now + MS_PER_DAY),
      periodStart: new Date(now),
      plan: "plus",
      provider: "apple",
      providerEnvironment: "Production",
      providerEventId: null,
      providerProductId: "plus",
      providerSignedAt: new Date(now),
      providerSubscriptionId: randomUUID(),
      providerTransactionId: null,
      referenceId: person.id,
      status: "active",
    } as const;

    await reconcileStoreSubscription(plus);

    await expect(owesNotice(person.id)).resolves.toBe(true);

    await forgetNotices(person.id);

    await reconcileStoreSubscription({
      ...plus,
      endedAt: new Date(now + 1),
      providerSignedAt: new Date(now + 1),
      status: "canceled",
    });

    await expect(owesNotice(person.id)).resolves.toBe(true);
  });

  it("loses its own address when the subscription ends, and nothing else", async () => {
    const person = await personFixture();
    const subscription = await subscriptionFixture({ referenceId: person.id, status: "active" });

    const paid = await getPublicPerson(person.username);

    expect(paid?.addresses.site).not.toBeNull();

    await db
      .update(tables.subscriptions)
      .set({ status: "canceled" })
      .where(eq(tables.subscriptions.id, subscription.id));

    const lapsed = await getPublicPerson(person.username);

    expect(lapsed).toMatchObject({ addresses: { site: null }, contact: null, name: person.name });
  });

  it("refuses a new name that can't be public", async () => {
    const person = await personFixture();
    mockSession(person.id);
    refuse("Something hateful");

    await expect(updateCurrentUser({ input: { name: "Something hateful" } })).rejects.toThrow(
      "This name can't be on a public page",
    );
  });

  it("tells Main and people's own addresses, and fails until each answers", async () => {
    const person = await personFixture();
    vi.stubEnv("APP_CACHE_SECRET", "secret");
    vi.stubEnv("PEOPLE_APP_URL", "https://people.example");

    await db
      .update(tables.users)
      .set({ username: `${person.username}_new` })
      .where(eq(tables.users.id, person.id));

    const sent: { host: string; tags: string[] }[] = [];

    const post = vi.fn(async (url: URL, init: { body: string }) => {
      const { tags } = JSON.parse(init.body) as { tags: string[] };
      sent.push({ host: url.host, tags });
      return new Response(null, { status: url.host === "people.example" ? 503 : 200 });
    });

    vi.stubGlobal("fetch", post);

    await expect(deliverPageNotice({ userId: person.id })).rejects.toThrow(
      "People cache notification",
    );

    post.mockImplementation(async () => new Response(null, { status: 200 }));

    await expect(deliverPageNotice({ userId: person.id })).resolves.toBeUndefined();

    const tags = sent.find(({ host }) => host === "people.example")?.tags ?? [];

    expect(courseContentTagsSchema.safeParse({ tags }).success).toBe(true);

    expect(tags.toSorted()).toStrictEqual(
      [
        "people",
        `person:${person.id}`,
        `person-name:${person.username}`,
        `person-name:${person.username}_new`,
      ].toSorted(),
    );

    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
});
