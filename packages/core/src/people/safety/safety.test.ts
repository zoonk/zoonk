import { del, list } from "@vercel/blob";
import { db, eq, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { personFixture, projectFixture } from "@zoonk/testing/fixtures/people";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { getPagePictureFolder } from "@zoonk/utils/page-pictures";
import { PUBLIC_IMAGE_HOSTS } from "@zoonk/utils/public-image-hosts";
import { describe, expect, it, vi } from "vitest";
import { listOwed } from "../../_test-utils/follow-ups";
import { mockAdminSession, mockSession } from "../../_test-utils/mock-session";
import { signInStaffWithPasskey, withApproval } from "../../_test-utils/staff-approval";
import { followPerson, getPersonTie } from "../following/follow-person";
import { listFollowedPeople } from "../following/list-followed-people";
import { getOwnPage } from "../profile/get-own-page";
import { getPublicPerson } from "../public/get-public-person";
import { deliverPageNotice } from "../publish/page-notice";
import { blockPerson, listBlockedPeople, unblockPerson } from "./block";
import { withoutHidden } from "./hidden-people";
import { type ReportTarget, askForPageReview, reportPage } from "./report";
import {
  keepReportedPage,
  listOpenReports,
  restorePersonPage,
  takeDownPersonPage,
} from "./staff-reports";

const OFFENSIVE = { reason: "offensive", words: "" } as const;

function reportsAbout(personId: string) {
  return db.query.reports.findMany({ where: { personId } });
}

function report(
  target: ReportTarget,
  input: Parameters<typeof reportPage>[0]["input"] = OFFENSIVE,
) {
  return reportPage({ input, target });
}

describe(reportPage, () => {
  it("takes one from anyone, and one each from people who are signed in", async () => {
    const [person, reporter] = await Promise.all([personFixture(), userFixture()]);
    const target = { kind: "person", username: person.username } as const;

    mockSession(null);

    await expect(report(target)).resolves.toStrictEqual({ status: "reported" });

    mockSession(reporter.id);
    await Promise.all([report(target), report(target)]);
    await report(target, { reason: "spam", words: "Sells followers" });

    const reports = await reportsAbout(person.id);

    expect(reports).toHaveLength(2);

    expect(reports.find(({ reporterId }) => reporterId === reporter.id)).toMatchObject({
      reason: "spam",
      words: "Sells followers",
    });
  });

  it("answers the same for a private page, a hidden project and a page nobody has", async () => {
    const [person, hidden] = await Promise.all([
      personFixture(),
      personFixture({ profile: { publishedAt: null } }),
    ]);

    const project = await projectFixture({ isShown: false, userId: person.id });
    const { username } = person;
    mockSession(null);

    const answers = await Promise.all([
      report({ kind: "person", username: hidden.username }),
      report({ kind: "person", username: "nobody_here" }),
      report({ kind: "project", projectId: project.id, username }),
      report({ kind: "brand", slug: "nobody-here" }),
    ]);

    expect(answers).toStrictEqual(Array.from({ length: 4 }, () => ({ status: "notFound" })));
  });
});

describe(blockPerson, () => {
  it("names whom they blocked, with a photo only while others may see it", async () => {
    const [one, other] = await Promise.all([
      personFixture({ profile: { showsPhoto: true } }),
      personFixture(),
    ]);

    const photo = `https://${PUBLIC_IMAGE_HOSTS[0]}/people/photo.webp`;
    await db.update(tables.users).set({ image: photo }).where(eq(tables.users.id, one.id));
    mockSession(other.id);
    await blockPerson(one.username);

    await expect(listBlockedPeople()).resolves.toMatchObject({
      people: [{ name: one.name, photoUrl: photo, username: one.username }],
    });

    await db
      .update(tables.profiles)
      .set({ publishedAt: null })
      .where(eq(tables.profiles.userId, one.id));

    await expect(listBlockedPeople()).resolves.toMatchObject({
      people: [{ name: one.name, photoUrl: null, username: one.username }],
    });
  });

  it("hides the two from each other and ends their follows, until it's undone", async () => {
    const [one, other] = await Promise.all([personFixture(), personFixture()]);
    mockSession(one.id);
    await followPerson(other.username);
    mockSession(other.id);
    await followPerson(one.username);

    await expect(blockPerson(one.username)).resolves.toStrictEqual({ status: "ready" });
    await expect(blockPerson(one.username)).resolves.toStrictEqual({ status: "ready" });

    await expect(listBlockedPeople()).resolves.toMatchObject({
      people: [{ username: one.username }],
    });

    await expect(getPersonTie(one.username)).resolves.toStrictEqual({ status: "notFound" });

    mockSession(one.id);

    await expect(getPersonTie(other.username)).resolves.toStrictEqual({ status: "notFound" });
    await expect(followPerson(other.username)).resolves.toStrictEqual({ status: "notFound" });
    await expect(listFollowedPeople()).resolves.toMatchObject({ people: [] });
    await expect(withoutHidden([{ username: other.username }])).resolves.toStrictEqual([]);
    await expect(listBlockedPeople()).resolves.toMatchObject({ people: [] });

    await expect(unblockPerson(other.username)).resolves.toStrictEqual({ status: "ready" });
    await expect(getPersonTie(other.username)).resolves.toStrictEqual({ status: "notFound" });

    mockSession(other.id);
    await unblockPerson(one.username);

    await expect(getPersonTie(one.username)).resolves.toMatchObject({
      following: false,
      status: "ready",
    });
  });
});

function stored({ uploadedAt, url }: { uploadedAt: Date; url: string }) {
  return { downloadUrl: url, etag: "", pathname: url, size: 1, uploadedAt, url };
}

/** The notice the takedown owes, as the API delivers it. A picture its owner added since stays. */
async function expectOldPicturesDeleted({ personId, photo }: { personId: string; photo: string }) {
  vi.stubEnv("APP_CACHE_SECRET", "secret");
  vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_test");

  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(null, { status: 200 })),
  );

  vi.mocked(list).mockResolvedValue({
    blobs: [
      stored({ uploadedAt: new Date("2026-01-01"), url: photo }),
      stored({ uploadedAt: new Date("2099-01-01"), url: `${photo}?added-later` }),
    ],
    hasMore: false,
  });

  const owed = await listOwed(personId);

  await Promise.all(
    owed.map(({ input }) =>
      deliverPageNotice({ ...(input as { picturesBefore?: string }), userId: personId }),
    ),
  );

  expect(del).toHaveBeenCalledExactlyOnceWith([photo]);

  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
}

describe("what staff do about a page", () => {
  it("takes it down with its pictures, tells its owner why, and puts it back when they ask", async () => {
    const person = await personFixture({ profile: { showsPhoto: true } });
    const photo = `https://${PUBLIC_IMAGE_HOSTS[0]}/${getPagePictureFolder(person.id)}photo.webp`;
    await db.update(tables.users).set({ image: photo }).where(eq(tables.users.id, person.id));
    const project = await projectFixture({ imageUrl: photo, userId: person.id });

    mockSession(null);
    await report({ kind: "project", projectId: project.id, username: person.username });

    const { key, user: staff } = await signInStaffWithPasskey();
    const personId = person.id;

    await expect(takeDownPersonPage({ personId, reason: "impersonation" })).resolves.toMatchObject({
      status: "approvalNeeded",
    });

    await expect(getPublicPerson(person.username)).resolves.not.toBeNull();

    await withApproval(key, (approval) =>
      takeDownPersonPage({ approval, personId, reason: "impersonation" }),
    );

    await expect(getPublicPerson(person.username)).resolves.toBeNull();

    await expect(
      db.query.reports.findFirst({ where: { projectId: project.id } }),
    ).resolves.toMatchObject({ outcome: "removed", resolvedById: staff.id });

    mockSession(personId);

    await expect(getOwnPage()).resolves.toMatchObject({
      page: {
        isReviewAsked: false,
        photoUrl: null,
        removedReason: "impersonation",
        state: "removed",
      },
    });

    await expect(askForPageReview("It's really me")).resolves.toStrictEqual({ status: "reported" });

    await askForPageReview("It's really me");

    await expect(getOwnPage()).resolves.toMatchObject({ page: { isReviewAsked: true } });

    mockAdminSession(staff.id);
    const open = await listOpenReports();

    const mine =
      open.status === "ready" && open.people.find(({ person: { id } }) => id === personId);

    expect(mine).toMatchObject({ reports: [{ byOwner: true, words: "It's really me" }] });

    await withApproval(key, (approval) => restorePersonPage({ approval, personId }));

    await expectOldPicturesDeleted({ personId, photo });

    await expect(getPublicPerson(person.username)).resolves.not.toBeNull();
  });

  it("lists every reported page, however many reports another one has", async () => {
    const [noisy, reported] = await Promise.all([personFixture(), personFixture()]);

    await db
      .insert(tables.reports)
      .values(
        Array.from({ length: 301 }, () => ({
          createdAt: new Date(0),
          personId: noisy.id,
          reason: "spam" as const,
        })),
      );

    mockSession(null);
    await report({ kind: "person", username: reported.username });
    await signInStaffWithPasskey();
    const open = await listOpenReports();
    await db.delete(tables.reports).where(eq(tables.reports.personId, noisy.id));

    expect(open.status === "ready" && open.people.map(({ person }) => person.id)).toStrictEqual(
      expect.arrayContaining([noisy.id, reported.id]),
    );
  });

  it("closes the reports of a page they keep, and leaves it up", async () => {
    const [person, company] = await Promise.all([personFixture(), brandSiteFixture()]);
    mockSession(null);
    await report({ kind: "person", username: person.username });
    await report({ kind: "brand", slug: company.organization.slug });

    await signInStaffWithPasskey();
    await keepReportedPage({ personId: person.id });
    await keepReportedPage({ organizationId: company.organization.id });

    const reports = await db.query.reports.findMany({
      where: { OR: [{ personId: person.id }, { organizationId: company.organization.id }] },
    });

    expect(reports.map(({ outcome }) => outcome)).toStrictEqual(["kept", "kept"]);
    await expect(getPublicPerson(person.username)).resolves.not.toBeNull();
  });

  it("is only for staff, and only a page that was taken down can be asked about", async () => {
    const [person, other] = await Promise.all([personFixture(), userFixture()]);
    mockSession(other.id);
    const personId = person.id;

    const refused = await Promise.all([
      listOpenReports(),
      keepReportedPage({ personId }),
      takeDownPersonPage({ personId, reason: "spam" }),
      restorePersonPage({ personId }),
    ]);

    expect(refused.map(({ status }) => status)).toStrictEqual(
      Array.from({ length: 4 }, () => "forbidden"),
    );

    mockSession(personId);

    await expect(askForPageReview("")).resolves.toStrictEqual({ status: "notFound" });
  });
});
