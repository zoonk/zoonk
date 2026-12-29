import { del } from "@vercel/blob";
import { type CvReading, readCv } from "@zoonk/ai/tasks/people/read-cv";
import { db, foundRow, matching, tables } from "@zoonk/db";
import { certificateFixture } from "@zoonk/testing/fixtures/certificates";
import { personFixture } from "@zoonk/testing/fixtures/people";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { getSourceUploadPathname } from "@zoonk/utils/user-blobs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockUploadedFile } from "../../_test-utils/blob-uploads";
import { mockGuestSession, mockSession } from "../../_test-utils/mock-session";
import { PDF_CONTENT_TYPE } from "../../library/sources/source-limits";
import { getOwnPage } from "../profile/get-own-page";
import { getPublicPerson } from "../public/get-public-person";
import { admitCvImport, endCvReading, holdCvReading, importCv } from "./import-cv";
import { openCv } from "./open-cv";

/** What a file says is read by the parser's own tests; here each CV is what the model returns. */
vi.mock("./open-cv", () => ({ openCv: vi.fn() }));

const JOB = {
  endedMonth: null,
  endedYear: null,
  isCurrent: true,
  kind: "work",
  line: "Nights in intensive care",
  placeName: "Real Hospital Português",
  startedMonth: 2,
  startedYear: 2024,
  title: "Nursing technician",
} satisfies CvReading["roles"][number];

const READING: CvReading = {
  links: ["https://www.linkedin.com/in/ana-souza?trk=cv"],
  projects: [
    { line: null, placeName: JOB.placeName, title: "Ward guide", url: "https://ward.example" },
  ],
  roles: [JOB],
  skills: ["Triage", "Human Biology"],
};

function mockReading(data: CvReading) {
  vi.mocked(openCv).mockResolvedValue("The CV's words");

  vi.mocked(readCv).mockResolvedValue({ data } as Awaited<ReturnType<typeof readCv>>);
}

function cvOf(userId: string) {
  const pathname = getSourceUploadPathname({ fileName: "cv.pdf", userId });
  mockUploadedFile({ bytes: new Uint8Array([1]), contentType: PDF_CONTENT_TYPE, pathname });
  return { pathname, userId };
}

const onStep = async () => {};

async function ownPage(userId: string) {
  mockSession(userId);
  const result = await getOwnPage();

  if (result.status !== "ready") {
    throw new Error(`No page: ${result.status}`);
  }

  return result.page;
}

describe(importCv, () => {
  beforeEach(() => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_test");
    mockReading(READING);
  });

  it("fills a private page, tied together, and adds nothing the second time", async () => {
    const user = await userFixture();
    await certificateFixture({ title: "Human biology", userId: user.id });

    await expect(importCv({ cv: cvOf(user.id), onStep })).resolves.toStrictEqual({
      added: { links: 1, projects: 1, roles: 1, skills: 1 },
      status: "filled",
    });

    const page = await ownPage(user.id);
    const role = page.experience[0]?.roles[0];

    expect(page).toMatchObject({
      experience: [{ name: JOB.placeName, roles: [{ isShown: true, title: JOB.title }] }],
      links: [{ isShown: true, network: "linkedin" }],
      projects: [{ isShown: true, roleId: role?.id, title: "Ward guide" }],
      state: "private",
    });

    expect(page.skills.map(({ isTyped, name }) => [name, isTyped])).toStrictEqual([
      ["Triage", true],
      ["Human biology", false],
    ]);

    await expect(importCv({ cv: cvOf(user.id), onStep })).resolves.toMatchObject({
      added: { links: 0, projects: 0, roles: 0, skills: 0 },
    });
  });

  it("publishes nothing on a page others read, and changes nothing that's there", async () => {
    const person = await personFixture();

    const kept = await db
      .insert(tables.profileRoles)
      .values({
        isCurrent: true,
        isShown: true,
        kind: "work",
        line: "My own words",
        placeName: JOB.placeName.toUpperCase(),
        title: JOB.title,
        userId: person.id,
      })
      .returning()
      .then(foundRow);

    mockReading({ ...READING, roles: [JOB, { ...JOB, title: "Intern" }] });
    const before = await getPublicPerson(person.username);
    await importCv({ cv: cvOf(person.id), onStep });

    await expect(getPublicPerson(person.username)).resolves.toStrictEqual(before);

    const roles = await db.query.profileRoles.findMany({ where: { userId: person.id } });

    expect(roles.find(({ id }) => id === kept.id)).toStrictEqual(kept);

    expect(roles.filter(({ id }) => id !== kept.id)).toMatchObject([
      { isShown: false, title: "Intern" },
    ]);
  });

  it("ties a project to the job its owner had already added", async () => {
    const user = await userFixture();

    const job = await db
      .insert(tables.profileRoles)
      .values({
        isCurrent: true,
        isShown: true,
        kind: "work",
        placeName: JOB.placeName.toUpperCase(),
        title: JOB.title,
        userId: user.id,
      })
      .returning()
      .then(foundRow);

    await importCv({ cv: cvOf(user.id), onStep });

    await expect(ownPage(user.id)).resolves.toMatchObject({
      projects: [{ roleId: job.id, title: "Ward guide" }],
    });
  });

  it("adds nothing the second time from a CV with words too long for a page", async () => {
    const user = await userFixture();
    const long = "Coordinator of intensive care for adults ".repeat(4).trim();

    mockReading({
      ...READING,
      projects: READING.projects.map((project) => ({ ...project, placeName: long, title: long })),
      roles: [{ ...JOB, placeName: long, title: long }],
    });

    await importCv({ cv: cvOf(user.id), onStep });

    await expect(importCv({ cv: cvOf(user.id), onStep })).resolves.toMatchObject({
      added: { projects: 0, roles: 0 },
    });

    const page = await ownPage(user.id);

    expect(page.projects).toMatchObject([{ roleId: page.experience[0]?.roles[0]?.id }]);
  });

  it("keeps the same job at the same place twice when somebody went back to it", async () => {
    const user = await userFixture();

    mockReading({
      ...READING,
      projects: [],
      roles: [2015, 2020].map((startedYear) => ({
        ...JOB,
        endedYear: startedYear + 1,
        isCurrent: false,
        startedYear,
      })),
    });

    await expect(importCv({ cv: cvOf(user.id), onStep })).resolves.toMatchObject({
      added: { roles: 2 },
    });

    await expect(importCv({ cv: cvOf(user.id), onStep })).resolves.toMatchObject({
      added: { roles: 0 },
    });
  });

  it("keeps two projects of one name made at two places, and two links that look alike", async () => {
    const user = await userFixture();
    const places = [JOB.placeName, "Clínica Aurora"];

    mockReading({
      links: ["https://code.example/ana/foo-bar", "https://code.example/ana/foobar"],
      projects: places.map((placeName) => ({
        line: null,
        placeName,
        title: "Patient portal",
        url: null,
      })),
      roles: places.map((placeName) => ({ ...JOB, placeName })),
      skills: [],
    });

    await expect(importCv({ cv: cvOf(user.id), onStep })).resolves.toMatchObject({
      added: { links: 2, projects: 2 },
    });

    await expect(importCv({ cv: cvOf(user.id), onStep })).resolves.toMatchObject({
      added: { links: 0, projects: 0 },
    });
  });

  it("sends the current city only for current jobs and keeps the guesses private", async () => {
    const person = await personFixture({ profile: { place: "Lisboa, PT" } });
    const names = ["Apple", "Mayo Clinic", "Embraer", "Netflix", "Unicamp", "Shopify"];

    mockReading({
      ...READING,
      roles: names.map((placeName, index) => ({
        ...JOB,
        isCurrent: index !== 1,
        kind: placeName === "Unicamp" ? ("school" as const) : ("work" as const),
        placeName,
      })),
    });

    await importCv({ cv: cvOf(person.id), onStep });

    const owed = await db.query.followUps.findMany({
      where: { kind: "findRoleBrands", userId: person.id },
    });

    const jobs = (await ownPage(person.id)).experience.flatMap(({ roles }) => roles);

    const roles = await db.query.profileRoles.findMany({ where: { userId: person.id } });

    const keyOf = (name: string) =>
      foundRow(roles.find((role) => role.placeName === name)).lookupKey;

    expect(owed.map(({ input }) => input)).toStrictEqual(
      expect.arrayContaining([
        { city: null, country: null, keys: [keyOf("Mayo Clinic"), keyOf("Unicamp")] },
        {
          city: "Lisboa",
          country: "PT",
          keys: ["Apple", "Embraer", "Netflix", "Shopify"].map((name) => keyOf(name)),
        },
      ]),
    );

    expect(jobs).toHaveLength(names.length);

    expect(jobs.every((role) => role.isFindingBrand && !role.isShown && !role.organizationId)).toBe(
      true,
    );
  });

  it("tells a file it couldn't read from one with nothing to add", async () => {
    const user = await userFixture();
    vi.mocked(openCv).mockResolvedValueOnce(null);

    await expect(importCv({ cv: cvOf(user.id), onStep })).resolves.toStrictEqual({
      status: "unreadable",
    });

    mockReading({ links: [], projects: [], roles: [], skills: [] });

    await expect(importCv({ cv: cvOf(user.id), onStep })).resolves.toStrictEqual({
      status: "nothing",
    });
  });
});

describe("a CV being read", () => {
  beforeEach(() => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_test");
    vi.mocked(del).mockClear();
  });

  it("shows on its owner's page until the run ends, which deletes the file", async () => {
    const user = await userFixture();
    const cv = cvOf(user.id);
    await holdCvReading({ runId: "run-1", userId: user.id });

    await expect(ownPage(user.id)).resolves.toMatchObject({ cvGenerationId: "run-1" });

    await endCvReading({ cv, runId: "run-1" });

    await expect(ownPage(user.id)).resolves.toMatchObject({ cvGenerationId: null });

    expect(del).toHaveBeenCalledWith(expect.stringContaining(cv.pathname), expect.anything());
  });

  it("is only ever one's own upload", async () => {
    const [user, other] = await Promise.all([userFixture(), userFixture()]);
    const { pathname } = cvOf(other.id);

    mockSession(user.id);

    await expect(admitCvImport(pathname)).resolves.toStrictEqual({ status: "notFound" });

    mockSession(null);

    await expect(admitCvImport(pathname)).resolves.toStrictEqual({ status: "unauthorized" });

    mockGuestSession(other.id);

    await expect(admitCvImport(pathname)).resolves.toStrictEqual({ status: "accountNeeded" });
  });

  it("charges once for the same CV sent twice, and again for another under its name", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const { pathname } = cvOf(user.id);

    const countCharges = () =>
      db.$count(tables.usageRecords, matching.usageRecords({ kind: "assist", userId: user.id }));

    const answers = await Promise.all([admitCvImport(pathname), admitCvImport(pathname)]);

    expect(answers.map(({ status }) => status)).toStrictEqual(["ready", "ready"]);
    await expect(countCharges()).resolves.toBe(1);

    vi.setSystemTime(Date.now() + MS_PER_SECOND);
    mockUploadedFile({ bytes: new Uint8Array([2]), contentType: PDF_CONTENT_TYPE, pathname });
    vi.useRealTimers();
    await admitCvImport(pathname);

    await expect(countCharges()).resolves.toBe(2);
  });
});
