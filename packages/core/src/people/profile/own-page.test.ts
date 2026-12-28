import { randomUUID } from "node:crypto";
import { type Filter, db, eq, matching, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { certificateFixture } from "@zoonk/testing/fixtures/certificates";
import { memoryFactFixture } from "@zoonk/testing/fixtures/memory";
import { personFixture } from "@zoonk/testing/fixtures/people";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockGuestSession, mockSession } from "../../_test-utils/mock-session";
import { getPublicPerson } from "../public/get-public-person";
import { checkPageWords } from "../safety/check-page";
import { getInterestSuggestions } from "./get-interest-suggestions";
import { getOwnPage } from "./get-own-page";
import { type RoleInput } from "./inputs";
import { addPageInterest, savePageInterest } from "./interests";
import { addPageLink } from "./links";
import { orderPageRows } from "./order";
import { addPageProject } from "./projects";
import { removePageRow } from "./remove";
import { addPageRole, savePageRole } from "./roles";
import { saveOwnPageDetails } from "./save-details";
import { addPageSkill, savePageSkill } from "./skills";
import { setPageVisibility } from "./visibility";
import { type OwnPageWriteResult } from "./write-result";

/** What checks words is a model, which these tests don't run. */
vi.mock("../safety/check-page", () => ({ checkPageWords: vi.fn() }));

const JOB: RoleInput = {
  ended: null,
  isCurrent: true,
  kind: "work",
  line: null,
  organizationId: null,
  placeName: "Real Hospital Português",
  started: { month: 3, year: 2022 },
  title: "Nursing technician",
};

const PROJECT = { about: null, line: null, roleId: null, skillIds: [], url: null };

function changeOf(result: OwnPageWriteResult) {
  if (result.status !== "saved") {
    throw new Error(`Not saved: ${result.status}`);
  }

  return result.change;
}

async function ownPage() {
  const result = await getOwnPage();

  if (result.status !== "ready") {
    throw new Error(`No page: ${result.status}`);
  }

  return result.page;
}

function findRole(where: Filter<"profileRoles">) {
  return db.query.profileRoles.findFirst({ where });
}

describe("one's own page", () => {
  beforeEach(() => {
    vi.mocked(checkPageWords).mockReset().mockResolvedValue({ status: "passed" });
  });

  it("is empty and private before the first edit, and lists what they learned, off", async () => {
    const user = await userFixture({ name: "Ana Souza" });
    const certificate = await certificateFixture({ title: "Human biology", userId: user.id });
    mockSession(user.id);

    const page = await ownPage();

    expect(page).toMatchObject({
      experience: [],
      name: "Ana Souza",
      skills: [{ id: certificate.id, isShown: false, isTyped: false, name: "Human biology" }],
      state: "private",
    });

    await expect(
      db.query.profiles.findFirst({ where: { userId: user.id } }),
    ).resolves.toBeUndefined();
  });

  it("isn't there for someone signed out or a guest, who can't write one either", async () => {
    const guest = await userFixture();
    const link = { id: randomUUID(), url: "https://ana.example" };

    mockSession(null);

    await expect(getOwnPage()).resolves.toStrictEqual({ status: "unauthorized" });
    await expect(addPageLink(link)).resolves.toStrictEqual({ status: "unauthorized" });

    mockGuestSession(guest.id);

    await expect(getOwnPage()).resolves.toStrictEqual({ status: "accountNeeded" });
    await expect(addPageLink(link)).resolves.toStrictEqual({ status: "accountNeeded" });
  });

  it("adds a thing once, however often it's sent", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const id = randomUUID();

    const [first, second] = await Promise.all([
      addPageRole({ ...JOB, id }),
      addPageRole({ ...JOB, id }),
    ]);

    expect(changeOf(first).changed).not.toBe(changeOf(second).changed);

    const linked = changeOf(
      await addPageLink({ id: randomUUID(), url: "https://www.linkedin.com/in/ana/?trk=x" }),
    );

    const again = changeOf(
      await addPageLink({ id: randomUUID(), url: "https://linkedin.com/in/ana" }),
    );

    expect(again).toMatchObject({ changed: false, id: linked.id });

    expect(again.page).toMatchObject({
      experience: [{ roles: [{ id }] }],
      links: [{ network: "linkedin" }],
    });
  });

  it("never touches or names anything of somebody else's", async () => {
    const [owner, other] = await Promise.all([userFixture(), userFixture()]);
    const [roleId, projectId, skillId] = [randomUUID(), randomUUID(), randomUUID()];
    const theirCertificate = await certificateFixture({ userId: owner.id });

    mockSession(owner.id);
    await addPageRole({ ...JOB, id: roleId });
    await addPageProject({ ...PROJECT, id: projectId, title: "A ward guide" });
    await addPageSkill({ id: skillId, name: "Triage", projectIds: [], roleIds: [] });

    mockSession(other.id);

    const own = changeOf(
      await addPageSkill({ id: randomUUID(), name: "Triage", projectIds: [], roleIds: [] }),
    );

    const refused = await Promise.all([
      addPageRole({ ...JOB, id: roleId }),
      savePageRole({ id: roleId, input: { ...JOB, title: "Taken" } }),
      setPageVisibility({ id: roleId, isShown: false, section: "roles" }),
      setPageVisibility({ id: theirCertificate.id, isShown: true, section: "skills" }),
      addPageProject({ ...PROJECT, id: randomUUID(), roleId, title: "Mine" }),
      addPageProject({ ...PROJECT, id: randomUUID(), skillIds: [skillId], title: "Mine" }),
      savePageSkill({ id: own.id ?? "", input: { projectIds: [projectId], roleIds: [] } }),
      savePageSkill({ id: own.id ?? "", input: { projectIds: [], roleIds: [roleId] } }),
      orderPageRows({ ids: [skillId], section: "skills" }),
    ]);

    expect(new Set(refused.map(({ status }) => status))).toStrictEqual(new Set(["notFound"]));

    const mine = await certificateFixture({ userId: other.id });

    await expect(
      addPageProject({ ...PROJECT, id: projectId, skillIds: [mine.id], title: "Theirs" }),
    ).resolves.toStrictEqual({ status: "notFound" });

    // A refused write leaves nothing it had started.
    await expect(
      db.query.profileSkills.findFirst({ where: { id: mine.id } }),
    ).resolves.toBeUndefined();

    const removed = changeOf(await removePageRow({ id: roleId, section: "roles" }));

    expect(removed.changed).toBe(false);

    await expect(findRole({ id: roleId })).resolves.toMatchObject({
      isShown: true,
      title: JOB.title,
    });
  });

  it("drops a proof with the words it was about, and nothing else", async () => {
    const [user, { organization, owner }, { organization: next }] = await Promise.all([
      userFixture(),
      brandSiteFixture(),
      brandSiteFixture(),
    ]);

    mockSession(user.id);
    const id = randomUUID();
    const job = { ...JOB, organizationId: organization.id };
    await addPageRole({ ...job, id });

    const proof = { confirmedAt: new Date(), confirmedById: owner.id, emailProvedAt: new Date() };

    const prove = () =>
      db.update(tables.profileRoles).set(proof).where(eq(tables.profileRoles.id, id));

    await prove();
    await savePageRole({ id, input: { ...job, line: "Nights, mostly." } });

    await expect(findRole({ id })).resolves.toMatchObject(proof);

    await savePageRole({ id, input: { ...job, title: "Head nurse" } });

    await expect(findRole({ id })).resolves.toMatchObject({
      confirmedAt: null,
      confirmedById: null,
      emailProvedAt: proof.emailProvedAt,
    });

    await prove();
    await savePageRole({ id, input: { ...job, organizationId: next.id, title: "Head nurse" } });

    await expect(findRole({ id })).resolves.toMatchObject({
      confirmedAt: null,
      emailProvedAt: null,
      organizationId: next.id,
    });
  });

  it("ties work and skills together, and lets go of them when either is removed", async () => {
    const user = await userFixture();
    const certificate = await certificateFixture({ title: "Human biology", userId: user.id });
    mockSession(user.id);
    const [roleId, projectId] = [randomUUID(), randomUUID()];

    await addPageRole({ ...JOB, id: roleId });

    const { page } = changeOf(
      await addPageProject({
        ...PROJECT,
        id: projectId,
        roleId,
        skillIds: [certificate.id],
        title: "A ward guide",
      }),
    );

    // Tying what they learned to their work doesn't show it.

    expect(page.skills).toMatchObject([
      { id: certificate.id, isShown: false, projectIds: [projectId] },
    ]);

    const removed = changeOf(await removePageRow({ id: roleId, section: "roles" }));

    expect(removed.page.projects).toMatchObject([{ id: projectId, roleId: null }]);

    const off = changeOf(await removePageRow({ id: certificate.id, section: "skills" }));

    expect(off.page.projects).toMatchObject([{ skillIds: [] }]);
    expect(off.page.skills).toMatchObject([{ id: certificate.id, isShown: false }]);
  });

  it("keeps the order they gave, with the rest after", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const ids = [randomUUID(), randomUUID(), randomUUID()] as const;

    for (const [index, id] of ids.entries()) {
      // oxlint-disable-next-line no-await-in-loop -- Each is added after the last.
      await addPageProject({ ...PROJECT, id, title: `Project ${index}` });
    }

    const { page } = changeOf(await orderPageRows({ ids: [ids[2], ids[0]], section: "projects" }));

    expect(page.projects.map(({ id }) => id)).toStrictEqual([ids[2], ids[0], ids[1]]);
  });

  it("puts a passed test in the place of the words they had typed for it", async () => {
    const user = await userFixture();
    const testedAt = new Date("2026-11-20T10:00:00Z");
    const certificate = await certificateFixture({ testedAt, title: "SQL", userId: user.id });
    mockSession(user.id);
    const [typedId, projectId] = [randomUUID(), randomUUID()];

    await addPageProject({ ...PROJECT, id: projectId, title: "A report" });
    await addPageSkill({ id: typedId, name: "sql", projectIds: [projectId], roleIds: [] });
    await addPageSkill({ id: randomUUID(), name: "Charts", projectIds: [], roleIds: [] });

    const { page } = changeOf(
      await setPageVisibility({
        id: certificate.id,
        isShown: true,
        replacesId: typedId,
        section: "skills",
      }),
    );

    expect(page.skills).toMatchObject([
      { id: certificate.id, isTestShown: true, name: "SQL", projectIds: [projectId] },
      { name: "Charts" },
    ]);
  });
});

/** A job on somebody's public page, switched off. */
async function hiddenRoleFixture() {
  const person = await personFixture();
  mockSession(person.id);
  const id = randomUUID();
  await addPageRole({ ...JOB, id });
  await setPageVisibility({ id, isShown: false, section: "roles" });
  return { id, person };
}

describe("a public page", () => {
  beforeEach(() => {
    vi.mocked(checkPageWords).mockReset().mockResolvedValue({ status: "passed" });
  });

  it("checks only the words that would show, and saves nothing it refuses", async () => {
    const { id, person } = await hiddenRoleFixture();
    vi.mocked(checkPageWords).mockClear();

    await savePageRole({ id, input: { ...JOB, title: "Hidden words" } });

    expect(checkPageWords).not.toHaveBeenCalled();

    vi.mocked(checkPageWords).mockResolvedValue({
      ids: [id],
      status: "refused",
      texts: ["Hidden words"],
    });

    await expect(setPageVisibility({ id, isShown: true, section: "roles" })).resolves.toStrictEqual(
      { ids: [id], status: "refused", texts: ["Hidden words"] },
    );

    expect(checkPageWords).toHaveBeenCalledExactlyOnceWith({
      userId: person.id,
      words: [
        { id, text: "Hidden words" },
        { id, text: JOB.placeName },
      ],
    });

    await expect(saveOwnPageDetails({ line: "Bad words" })).resolves.toMatchObject({
      status: "refused",
    });

    await expect(getPublicPerson(person.username)).resolves.toMatchObject({
      experience: [],
      line: null,
    });
  });

  it("shows a skill learned here with no check, since its name is ours", async () => {
    const person = await personFixture();
    mockSession(person.id);
    const { id } = await certificateFixture({ testedAt: new Date(), userId: person.id });

    await expect(
      setPageVisibility({ id, isShown: true, section: "skills" }),
    ).resolves.toMatchObject({ status: "saved" });

    expect(checkPageWords).not.toHaveBeenCalled();
  });

  it("keeps a hidden city for its owner alone, and checks it before it shows", async () => {
    const person = await personFixture({ profile: { place: "Santos, Brazil" } });
    mockSession(person.id);

    await saveOwnPageDetails({ showsPlace: false });

    await expect(getPublicPerson(person.username)).resolves.toMatchObject({ place: null });
    await expect(ownPage()).resolves.toMatchObject({ place: "Santos, Brazil", showsPlace: false });

    await saveOwnPageDetails({ place: "Recife, Brazil" });

    expect(checkPageWords).not.toHaveBeenCalled();

    await saveOwnPageDetails({ showsPlace: true });

    expect(checkPageWords).toHaveBeenCalledExactlyOnceWith({
      userId: person.id,
      words: [{ id: "place", text: "Recife, Brazil" }],
    });

    await expect(getPublicPerson(person.username)).resolves.toMatchObject({
      place: "Recife, Brazil",
    });
  });

  it("never brings back what they hid while its words were being checked", async () => {
    const person = await personFixture();
    mockSession(person.id);
    const id = randomUUID();
    await addPageRole({ ...JOB, id });

    vi.mocked(checkPageWords).mockImplementationOnce(async () => {
      await setPageVisibility({ id, isShown: false, section: "roles" });
      return { status: "passed" };
    });

    await savePageRole({ id, input: { ...JOB, title: "Head nurse" } });

    await expect(findRole({ id })).resolves.toMatchObject({ isShown: false, title: "Head nurse" });
  });

  it("checks words that changed while they were hidden before they show", async () => {
    const { id, person } = await hiddenRoleFixture();

    vi.mocked(checkPageWords)
      .mockImplementationOnce(async () => {
        await savePageRole({ id, input: { ...JOB, title: "Slipped in" } });
        return { status: "passed" };
      })
      .mockResolvedValueOnce({ ids: [id], status: "refused", texts: ["Bad words"] });

    await expect(setPageVisibility({ id, isShown: true, section: "roles" })).resolves.toMatchObject(
      { status: "refused" },
    );

    expect(checkPageWords).toHaveBeenLastCalledWith({
      userId: person.id,
      words: [{ id, text: "Slipped in" }],
    });

    await expect(findRole({ id })).resolves.toMatchObject({ isShown: false });
  });
});

function told(userId: string, attrs: Partial<Parameters<typeof memoryFactFixture>[0]> = {}) {
  return memoryFactFixture({
    category: "context",
    profileAnswer: { favorites: ["Torto Arado"], picks: ["fiction"] },
    sourceRef: { id: "read", kind: "profile" },
    statement: "Likes reading fiction, such as Torto Arado",
    userId,
    ...attrs,
  });
}

describe("interests from memory", () => {
  it("offers their own words, and nothing sensitive, gone or said with memory off", async () => {
    const user = await userFixture();
    mockSession(user.id);

    await Promise.all([
      told(user.id),
      told(user.id, {
        profileAnswer: { favorites: ["A private thing"], picks: [] },
        sensitive: true,
      }),
      told(user.id, {
        deletedAt: new Date(),
        profileAnswer: { favorites: ["A forgotten thing"], picks: [] },
        status: "deleted",
      }),
      told(user.id, {
        profileAnswer: { favorites: ["Canva"], picks: [] },
        sourceRef: { id: "tools", kind: "profile" },
      }),
      memoryFactFixture({ statement: "Is moving to Recife", userId: user.id }),
    ]);

    const result = await getInterestSuggestions();
    const offered = "suggestions" in result ? result.suggestions : [];

    expect(offered.toSorted((one, other) => one.title.localeCompare(other.title))).toStrictEqual([
      { isOnPage: false, title: "Canva", verb: "use" },
      { isOnPage: false, title: "Torto Arado", verb: "read" },
    ]);

    await db.insert(tables.userLearningProfiles).values({ memoryEnabled: false, userId: user.id });

    await expect(getInterestSuggestions()).resolves.toStrictEqual({
      status: "ready",
      suggestions: [],
    });
  });

  it("copies the words, so neither the page nor the memory follows the other", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const fact = await told(user.id);
    const id = randomUUID();
    const words = { line: null, productId: null, title: "Torto Arado", verb: "read" as const };

    await addPageInterest({ ...words, id });

    await expect(getInterestSuggestions()).resolves.toMatchObject({
      suggestions: [{ isOnPage: true }],
    });

    await savePageInterest({ id, input: { ...words, title: "Torto Arado, again" } });
    await setPageVisibility({ id, isShown: false, section: "interests" });
    await removePageRow({ id, section: "interests" });

    await expect(db.query.memoryFacts.findFirst({ where: { id: fact.id } })).resolves.toStrictEqual(
      fact,
    );

    await addPageInterest({ ...words, id });
    await db.delete(tables.memoryFacts).where(matching.memoryFacts({ userId: user.id }));

    await expect(ownPage()).resolves.toMatchObject({ interests: [{ id, isShown: true }] });
  });
});
