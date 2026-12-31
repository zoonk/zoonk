import { randomUUID } from "node:crypto";
import {
  type Interest,
  type ProfileRole,
  type ProfileSkill,
  type Project,
  db,
  eq,
  foundRow,
  matching,
  tables,
} from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { certificateFixture } from "@zoonk/testing/fixtures/certificates";
import { personFixture } from "@zoonk/testing/fixtures/people";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { getPagePictureFolder } from "@zoonk/utils/page-pictures";
import { PUBLIC_IMAGE_HOSTS } from "@zoonk/utils/public-image-hosts";
import { describe, expect, it } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { companyWorld } from "../../_test-utils/company-world";
import { mockSession } from "../../_test-utils/mock-session";
import { nextCache } from "../../_test-utils/test-boundaries";
import { publishBrandChanges } from "../../brands/changes/publish-brand-changes";
import { followPerson, getPersonTie } from "../following/follow-person";
import { listFollowedPeople } from "../following/list-followed-people";
import { getOwnPage } from "../profile/get-own-page";
import { saveOwnPageDetails } from "../profile/save-details";
import { setPageVisibility } from "../profile/visibility";
import { publishOwnPage, unpublishOwnPage } from "../publish/publish-page";
import { withoutHidden } from "../safety/hidden-people";
import { getOwnShare } from "../share/get-own-share";
import { getPublicPerson, getPublicProject, getPublicSkill } from "./get-public-person";
import {
  listCompanyPeople,
  listOpeningPeople,
  listProductPeople,
  searchCompanyPeople,
  searchPeople,
} from "./list-people";
import { listSearchablePeople } from "./list-searchable-people";

const UPLOAD = `https://${PUBLIC_IMAGE_HOSTS[0]}/people/photo.webp`;

function addRole(attrs: Partial<ProfileRole> & Pick<ProfileRole, "userId">) {
  return db
    .insert(tables.profileRoles)
    .values({
      isCurrent: true,
      isShown: true,
      kind: "work",
      placeName: "Harbor Machines",
      title: "Application engineer",
      ...attrs,
    })
    .returning()
    .then(foundRow);
}

function addProject(attrs: Partial<Project> & Pick<Project, "userId">) {
  return db
    .insert(tables.projects)
    .values({ imageUrl: UPLOAD, isShown: true, position: 0, title: "A night shift", ...attrs })
    .returning()
    .then(foundRow);
}

function addSkill(attrs: Partial<ProfileSkill> & Pick<ProfileSkill, "userId">) {
  return db
    .insert(tables.profileSkills)
    .values({ isShown: true, position: 0, ...attrs })
    .returning()
    .then(foundRow);
}

function addInterest(attrs: Partial<Interest> & Pick<Interest, "userId">) {
  return db
    .insert(tables.interests)
    .values({ isShown: true, position: 0, title: "Harbor CAD", verb: "use", ...attrs })
    .returning()
    .then(foundRow);
}

/** Someone who works at a claimed company, makes things there and is named on its product. */
async function workerFixture({
  isConfirmed = true,
  profile,
}: { isConfirmed?: boolean; profile?: Parameters<typeof personFixture>[0] } = {}) {
  const [person, company] = await Promise.all([
    personFixture({ name: `Lena ${randomUUID()}`, ...profile }),
    brandSiteFixture({ name: `Harbor ${randomUUID()}` }),
  ]);

  const { id: userId } = person;

  const [role, opening] = await Promise.all([
    addRole({
      confirmedAt: isConfirmed ? new Date() : null,
      emailProvedAt: new Date(),
      organizationId: company.organization.id,
      userId,
    }),
    db
      .insert(tables.brandOpenings)
      .values({
        applyUrl: "https://harbor.example/apply",
        organizationId: company.organization.id,
        slug: `job-${randomUUID()}`,
        title: "Application Engineer",
      })
      .returning()
      .then(foundRow),
    addInterest({ onProductPage: true, productId: company.product.id, userId }),
  ]);

  return { ...company, opening, person, role };
}

type Worker = Awaited<ReturnType<typeof workerFixture>>;

/** Every way somebody else could meet this person, by the username each answers with. */
async function findEverywhere({ opening, organization, person, product }: Worker) {
  const brandSlug = organization.slug;
  const word = person.name.split(" ")[1] ?? "";

  const [page, ...lists] = await Promise.all([
    getPublicPerson(person.username),
    listCompanyPeople({ brandSlug }),
    searchCompanyPeople({ brandSlug, query: word }),
    listOpeningPeople({ brandSlug, openingSlug: opening.slug }),
    listProductPeople({ brandSlug, productSlug: product.slug }),
    searchPeople({ limit: 10, query: word }),
    searchPeople({ limit: 10, query: person.username }),
  ]);

  return [page ? [page] : [], ...lists].map((people) => people.map(({ username }) => username));
}

describe("who's public", () => {
  it("is someone who published, everywhere they chose to be", async () => {
    const worker = await workerFixture();
    const found = await findEverywhere(worker);

    expect(found).toStrictEqual(found.map(() => [worker.person.username]));
  });

  it.each([
    ["never published", { publishedAt: null }],
    ["was taken down", { removedAt: new Date(), removedReason: "spam" as const }],
    ["never said their age", { adultOn: null }],
    ["is a minor", { adultOn: new Date("2028-01-01T00:00:00Z") }],
  ])("isn't someone who %s", async (_why, profile) => {
    const worker = await workerFixture({ profile: { name: `Lena ${randomUUID()}`, profile } });
    const found = await findEverywhere(worker);

    expect(found.flat()).toStrictEqual([]);

    mockSession((await userFixture()).id);

    await expect(followPerson(worker.person.username)).resolves.toStrictEqual({
      status: "notFound",
    });

    mockSession(worker.person.id);

    await expect(getOwnShare()).resolves.toStrictEqual({ status: "private" });
  });

  it("isn't a banned account", async () => {
    const worker = await workerFixture();

    await db
      .update(tables.users)
      .set({ banned: true })
      .where(eq(tables.users.id, worker.person.id));

    const found = await findEverywhere(worker);

    expect(found.flat()).toStrictEqual([]);
  });

  it("isn't given to search engines by someone who said no, or never published", async () => {
    const [listed, optedOut, unpublished] = await Promise.all([
      personFixture(),
      personFixture({ profile: { isSearchable: false } }),
      personFixture({ profile: { publishedAt: null } }),
    ]);

    const people = await listSearchablePeople({ limit: 50_000 });
    const names = new Set(people.map(({ username }) => username));

    expect(names.has(listed.username)).toBe(true);
    expect(names.has(optedOut.username)).toBe(false);
    expect(names.has(unpublished.username)).toBe(false);
  });

  it("isn't there for whoever they blocked, nor the other way around", async () => {
    const [{ person }, reader] = await Promise.all([workerFixture(), personFixture()]);

    mockSession(reader.id);
    await followPerson(person.username);

    await expect(listFollowedPeople()).resolves.toMatchObject({
      people: [{ username: person.username }],
    });

    await db.insert(tables.blocks).values({ blockedId: reader.id, userId: person.id });

    const page = await getPublicPerson(person.username);

    await expect(withoutHidden(page ? [page] : [])).resolves.toStrictEqual([]);
    await expect(listFollowedPeople()).resolves.toMatchObject({ people: [] });
    await expect(getPersonTie(person.username)).resolves.toStrictEqual({ status: "notFound" });
    await expect(followPerson(person.username)).resolves.toStrictEqual({ status: "notFound" });

    mockSession(person.id);

    await expect(getPersonTie(reader.username)).resolves.toStrictEqual({ status: "notFound" });
  });
});

describe("what's public", () => {
  it("leaves out every hidden row, and what a shown one is tied to that isn't", async () => {
    const { id: userId, username } = await personFixture();

    const [hiddenRole, shownRole] = await Promise.all([
      addRole({ isShown: false, title: "A job they hid", userId }),
      addRole({ isCurrent: false, title: "Apprentice", userId }),
    ]);

    const [hiddenProject, shownProject] = await Promise.all([
      addProject({ isShown: false, roleId: shownRole.id, title: "Work they hid", userId }),
      addProject({ roleId: hiddenRole.id, title: "A night shift", userId }),
    ]);

    const [hiddenSkill, shownSkill] = await Promise.all([
      addSkill({ isShown: false, name: "A skill they hid", userId }),
      addSkill({ name: "Milling", userId }),
    ]);

    await db.insert(tables.profileSkillUses).values([
      { projectId: shownProject.id, skillId: hiddenSkill.id },
      { projectId: hiddenProject.id, skillId: shownSkill.id },
      { roleId: hiddenRole.id, skillId: shownSkill.id },
    ]);

    await Promise.all([
      addInterest({ isShown: false, title: "A thing they hid", userId }),
      certificateFixture({ title: "A course they never chose", userId }),
      db
        .insert(tables.profileLinks)
        .values({ isShown: false, position: 0, url: "https://hid.example", userId }),
    ]);

    const [person, project, skill, ...hidden] = await Promise.all([
      getPublicPerson(username),
      getPublicProject({ projectId: shownProject.id, username }),
      getPublicSkill({ skillId: shownSkill.id, username }),
      getPublicProject({ projectId: hiddenProject.id, username }),
      getPublicSkill({ skillId: hiddenSkill.id, username }),
    ]);

    expect(person).toMatchObject({
      experience: [{ roles: [{ projects: [], title: "Apprentice" }] }],
      interests: [],
      links: [],
      now: null,
      projects: [{ title: "A night shift" }],
      skills: [{ brands: [], name: "Milling", pictures: [] }],
    });

    expect(project?.skills).toStrictEqual([]);
    expect(skill).toMatchObject({ projects: [], roles: [] });
    expect(hidden).toStrictEqual([null, null]);

    expect(JSON.stringify([person, project, skill])).not.toMatch(
      /they hid|hid\.example|never chose/u,
    );
  });

  it("keeps every job at one company together, even after they left and came back", async () => {
    const { id: userId, username } = await personFixture();

    const at = (placeName: string, startedYear: number, endedYear: number | null) =>
      addRole({ endedYear, isCurrent: endedYear === null, placeName, startedYear, userId });

    await Promise.all([
      at("Harbor Machines", 2010, 2012),
      at("Harbor Machines", 2012, 2014),
      at("Tide Works", 2015, 2019),
      at("Harbor Machines", 2020, null),
    ]);

    const person = await getPublicPerson(username);

    expect(
      person?.experience.map(({ name, roles }) => [name, roles.map((role) => role.started?.year)]),
    ).toStrictEqual([
      ["Harbor Machines", [2020, 2012, 2010]],
      ["Tide Works", [2015]],
    ]);
  });

  it("shows a photo, a contact and a test only once each was chosen", async () => {
    const { id: userId, username } = await personFixture({
      profile: { contact: "lena@harbor.example", showsPhoto: false },
    });

    const testedAt = new Date("2026-11-20T10:00:00Z");
    const certificate = await certificateFixture({ testedAt, userId });
    const google = "https://lh3.googleusercontent.com/a/photo";
    const photo = `https://${PUBLIC_IMAGE_HOSTS[0]}/${getPagePictureFolder(userId)}photo.webp`;

    await Promise.all([
      addSkill({ certificateId: certificate.id, id: certificate.id, userId }),
      db.update(tables.users).set({ image: photo }).where(eq(tables.users.id, userId)),
    ]);

    await expect(getPublicPerson(username)).resolves.toMatchObject({
      contact: null,
      photoUrl: null,
      skills: [{ test: null }],
    });

    await Promise.all([
      db
        .update(tables.profiles)
        .set({ showsBelt: false, showsPhoto: true })
        .where(eq(tables.profiles.userId, userId)),
      db
        .update(tables.profileSkills)
        .set({ showsTest: true })
        .where(eq(tables.profileSkills.id, certificate.id)),
      db
        .insert(tables.subscriptions)
        .values({ plan: "plus", provider: "zoonk", referenceId: userId, status: "active", userId }),
    ]);

    await expect(getPublicPerson(username)).resolves.toMatchObject({
      addresses: { site: { label: `${username.replaceAll("_", "-")}.zoonk.me` } },
      contact: "mailto:lena@harbor.example",
      photoUrl: photo,
      skills: [{ test: { testedOn: "2026-11-20" } }],
    });

    await db.update(tables.users).set({ image: google }).where(eq(tables.users.id, userId));

    await expect(getPublicPerson(username)).resolves.toMatchObject({ photoUrl: null });
  });

  it("gives a subscriber the check wherever they're met, and takes it when they stop", async () => {
    const { organization, person } = await workerFixture();
    const { id: userId, username } = person;

    const readChecks = async () => {
      const [page, [listed], [found]] = await Promise.all([
        getPublicPerson(username),
        listCompanyPeople({ brandSlug: organization.slug }),
        searchPeople({ limit: 1, query: username }),
      ]);

      return [page, listed, found].map((read) => read?.isVerified);
    };

    await subscriptionFixture({ referenceId: organization.id });

    await expect(readChecks()).resolves.toStrictEqual([false, false, false]);

    const { id } = await subscriptionFixture({ referenceId: userId });

    await expect(readChecks()).resolves.toStrictEqual([true, true, true]);

    await db
      .update(tables.subscriptions)
      .set({ status: "canceled" })
      .where(eq(tables.subscriptions.id, id));

    await expect(readChecks()).resolves.toStrictEqual([false, false, false]);
  });

  it("links a job without proof and keeps it off a claimed company's list until proved", async () => {
    const { organization, person, role } = await workerFixture({ isConfirmed: false });
    const { slug } = organization;
    const proved = { brand: { slug } };

    // An email proves they work there, and only the team says as what.
    await expect(getPublicPerson(person.username)).resolves.toMatchObject({
      experience: [{ ...proved, roles: [{ isConfirmed: false }] }],
      now: proved,
    });

    await expect(listCompanyPeople({ brandSlug: slug })).resolves.toMatchObject([{ now: null }]);

    await db
      .update(tables.profileRoles)
      .set({ emailProvedAt: null })
      .where(eq(tables.profileRoles.id, role.id));

    await expect(getPublicPerson(person.username)).resolves.toMatchObject({
      experience: [proved],
      now: proved,
    });

    await expect(listCompanyPeople({ brandSlug: slug })).resolves.toStrictEqual([]);

    await db
      .insert(tables.brandLookups)
      .values({
        finishedAt: new Date(),
        key: randomUUID(),
        organizationId: organization.id,
        runId: randomUUID(),
      });

    await db
      .update(tables.brandSites)
      .set({ claimedAt: null })
      .where(matching.brandSites({ organizationId: organization.id }));

    await expect(listCompanyPeople({ brandSlug: slug })).resolves.toMatchObject([
      { now: { title: role.title }, username: person.username },
    ]);

    await expect(
      searchCompanyPeople({ brandSlug: slug, query: role.title }),
    ).resolves.toMatchObject([{ username: person.username }]);

    await db
      .update(tables.brandSites)
      .set({ claimedAt: new Date() })
      .where(matching.brandSites({ organizationId: organization.id }));

    await expect(listCompanyPeople({ brandSlug: slug })).resolves.toStrictEqual([]);

    await db
      .update(tables.brandSites)
      .set({ removedAt: new Date() })
      .where(matching.brandSites({ organizationId: organization.id }));

    await expect(getPublicPerson(person.username)).resolves.toMatchObject({
      experience: [{ brand: null, name: role.placeName, roles: [{ isConfirmed: false }] }],
    });
  });
});

describe("what's new from someone", () => {
  it("is what they added since the reader followed, and never something hidden", async () => {
    const [person, reader] = await Promise.all([personFixture(), userFixture()]);
    const { id: userId, username } = person;
    await addProject({ createdAt: new Date("2026-11-01T00:00:00Z"), title: "Old work", userId });
    mockSession(reader.id);
    await followPerson(username);

    await expect(listFollowedPeople()).resolves.toMatchObject({
      people: [{ isNew: false, news: { title: "Old work" }, username }],
    });

    const later = new Date(Date.now() + 60_000);

    await Promise.all([
      addProject({ createdAt: later, title: "New work", userId }),
      addProject({
        createdAt: new Date(later.getTime() + 1),
        isShown: false,
        title: "Hid",
        userId,
      }),
    ]);

    await expect(listFollowedPeople()).resolves.toMatchObject({
      people: [{ isNew: true, news: { kind: "project", title: "New work" } }],
    });
  });
});

/** Whether what a read is kept under is dropped by a write, so the next read asks again. */
async function hears({
  read,
  write,
}: {
  read: () => Promise<unknown>;
  write: () => Promise<unknown>;
}) {
  nextCache.cacheTag.mockClear();
  await read();
  const kept = new Set(nextCache.cacheTag.mock.calls.flat());
  nextCache.revalidateTag.mockClear();
  await write();
  return nextCache.revalidateTag.mock.calls.some(([tag]) => kept.has(tag));
}

async function isInSitemap(username: string) {
  const people = await readSitemap();
  return people.some((person) => person.username === username);
}

function readSitemap() {
  return listSearchablePeople({ limit: 50_000 });
}

describe("a list of people", () => {
  it("in the sitemap hears of whoever joins, leaves or says no to search engines", async () => {
    const person = await personFixture({ profile: { publishedAt: null } });
    mockSession(person.id);

    const writes = [
      () => publishOwnPage({ language: "en" }),
      () => saveOwnPageDetails({ isSearchable: false }),
      () => unpublishOwnPage(),
    ];

    for (const write of writes) {
      // oxlint-disable-next-line no-await-in-loop -- Each starts from what the last one left.
      await expect(hears({ read: readSitemap, write })).resolves.toBe(true);
    }
  });

  it("on a product hears of the first person who asks to be on it", async () => {
    const person = await personFixture();
    const { organization, product } = await brandSiteFixture();

    const { id } = await addInterest({
      onProductPage: false,
      productId: product.id,
      userId: person.id,
    });

    mockSession(person.id);

    const read = () =>
      listProductPeople({ brandSlug: organization.slug, productSlug: product.slug });

    await expect(
      hears({
        read,
        write: () =>
          setPageVisibility({ id, isOnProductPage: true, isShown: true, section: "interests" }),
      }),
    ).resolves.toBe(true);

    await expect(read()).resolves.toMatchObject([{ username: person.username }]);
  });
});

describe("a page that names a company's product", () => {
  it("hears of the product's new name", async () => {
    const { organizationId, owner, product } = await companyWorld();
    const person = await personFixture();
    await addInterest({ productId: product.id, userId: person.id });
    await signInAs(owner);

    const changes = [
      { id: product.id, model: "Product" as const, set: { name: "Papertrail Billing" } },
    ];

    await expect(
      hears({
        read: () => getPublicPerson(person.username),
        write: () => publishBrandChanges({ input: { fixes: [{ changes }] }, organizationId }),
      }),
    ).resolves.toBe(true);

    await expect(getPublicPerson(person.username)).resolves.toMatchObject({
      interests: [{ product: { name: "Papertrail Billing" } }],
    });
  });
});

describe("where someone's page opens", () => {
  it("is one address for Share, the sitemap and their editor", async () => {
    const person = await personFixture();
    const username = `_${person.username}`;
    const hostname = `me.${randomUUID()}.com`;
    await db.update(tables.users).set({ username }).where(eq(tables.users.id, person.id));
    await subscriptionFixture({ referenceId: person.id });
    mockSession(person.id);

    await expect(getOwnShare()).resolves.toMatchObject({
      share: { address: { label: `zoonk.com/@${username}` } },
    });

    await expect(isInSitemap(username)).resolves.toBe(true);

    await expect(getOwnPage()).resolves.toMatchObject({
      page: { addresses: { siteState: "needsAnotherUsername" } },
    });

    await db
      .insert(tables.siteDomains)
      .values({
        challenge: randomUUID(),
        hostname,
        provedAt: new Date(),
        userId: person.id,
        verifiedAt: new Date(),
      });

    await expect(getOwnShare()).resolves.toMatchObject({ share: { address: { label: hostname } } });
    await expect(isInSitemap(username)).resolves.toBe(false);

    await expect(getOwnPage()).resolves.toMatchObject({
      page: { addresses: { site: { label: hostname }, siteState: "ready" } },
    });
  });
});
