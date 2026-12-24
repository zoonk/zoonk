import { randomUUID } from "node:crypto";
import { type Organization, type User, getListedCourseWhere, prisma } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { brandSiteFixture, companyCourseFixture } from "@zoonk/testing/fixtures/brands";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { sourceChangeNoticeFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { revalidateTag } from "next/cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { customerFixture } from "../../_test-utils/brand-tool";
import { companyAcademy } from "../../_test-utils/company-academy";
import { setAiPrice } from "../../_test-utils/company-learner";
import { companyEvent, createFakeStripe } from "../../_test-utils/fake-stripe";
import { mockSession } from "../../_test-utils/mock-session";
import { signInStaffWithPasskey } from "../../_test-utils/staff-approval";
import { getCourseCacheTag } from "../../cache/tags";
import { searchCatalog } from "../../catalog/search-catalog";
import { getPlayableLibraryLesson } from "../../lesson-player/get-playable-library-lesson";
import { prepareFlaggedContent } from "../../library/review-flags/flagged-content";
import { getSource } from "../../library/sources/get-source";
import { getAcademy } from "../academy/get-academy";
import { openBillingPortal, subscribeCompany } from "../billing/billing-actions";
import { chargeHold } from "../billing/charges";
import { getCompanyBill, listCompanyInvoices } from "../billing/get-company-bill";
import {
  handleCompanyEvent,
  listBilledCompanies,
  reconcileCompanyBill,
} from "../billing/handle-company-event";
import { placeHolds } from "../billing/holds";
import { publishBrandChanges } from "../changes/publish-brand-changes";
import { listBrands } from "../directory/list-brands";
import { listDueDocuments } from "../documents/document-reading";
import { listSharedCompanies, stopSharingWithCompany } from "../following/company-sharing";
import { unfollowBrand } from "../following/follow-brand";
import { getBrandPerson } from "../people/get-brand-person";
import { listBrandPeople } from "../people/list-brand-people";
import { academyCourseFixture } from "../problems/_test-utils/academy-course";
import { getMyCompanies } from "../sites/companies";
import { findBrandSubscription } from "../sites/subscription";
import { settleClaimDispute } from "./claim-disputes";
import { listUndoableDisputes, sweepHandovers, undoHandover } from "./handovers";
import { listBrandPages } from "./manage";

const stripe = vi.hoisted(() => ({ client: {} as Record<string, unknown> }));

// Stripe is an external service; the ledger it's checked against is real.
vi.mock("../billing/ask-billing", () => import("../../_test-utils/ask-billing-here"));

vi.mock("@zoonk/auth/stripe/client", () => ({
  stripeClient: new Proxy({}, { get: (_, key: string) => stripe.client[key] }),
}));

vi.mock("../../staff/staff-write-approval", () => ({
  approveStaffWrite: vi.fn(async () => ({ status: "ready", userId: null })),
}));

let fake: ReturnType<typeof createFakeStripe>;

const actorOf = (organization: Organization, user: User) =>
  ({
    clientId: "dashboard",
    organizationId: organization.id,
    role: "owner",
    seesTeam: true,
    slug: organization.slug,
    userId: user.id,
  }) as const;

/** `owner` opens a checkout, as from the dashboard, and gives the customer it's for. */
async function openCheckout(organization: Organization, owner: User): Promise<string> {
  await subscribeCompany.bind({})?.run(actorOf(organization, owner));

  const { stripeCustomerId } = await prisma.organization.findUniqueOrThrow({
    where: { id: organization.id },
  });

  return stripeCustomerId ?? "";
}

async function pay({ customer, organizationId }: { customer: string; organizationId: string }) {
  const plan = fake.addSubscription({ customer, organizationId, startsAt: new Date() });
  await handleCompanyEvent(companyEvent("checkout.session", plan.id));
  return plan.id;
}

/** A company with a running plan, 38 cents of usage and one piece of work still running. */
async function paidCompany() {
  const [{ organization, owner }, winner] = await Promise.all([brandSiteFixture(), userFixture()]);
  const organizationId = organization.id;
  const customer = await openCheckout(organization, owner);

  const plan = fake.addSubscription({
    customer,
    organizationId,
    startsAt: new Date(Date.now() - 10 * MS_PER_DAY),
  });

  await handleCompanyEvent(companyEvent("checkout.session", plan.id));

  const holdId = await prisma.$transaction(async (tx) => {
    const held = await placeHolds(tx, {
      asks: [{ id: randomUUID(), micros: 500_000, work: "lesson" }],
      now: new Date(),
      organizationId,
    });

    return held.status === "held" ? (held.ids[0] ?? "") : "";
  });

  await addUsage(holdId, 389_999);
  return { customer, holdId, organization, organizationId, owner, planId: plan.id, winner };
}

function addUsage(holdId: string, micros: number) {
  return prisma.$transaction((tx) =>
    chargeHold(tx, { holdId, kind: "ai", micros, occurredAt: new Date(), sourceKey: randomUUID() }),
  );
}

async function givePage(organizationId: string, winner: User) {
  const dispute = await prisma.brandClaimDispute.create({
    data: { organizationId, proof: "dns", userId: winner.id },
  });

  await expect(
    settleClaimDispute({ disputeId: dispute.id, outcome: "granted" }),
  ).resolves.toStrictEqual({ status: "settled" });

  const { hiddenId } = await prisma.brandHandover.findUniqueOrThrow({
    where: { disputeId: dispute.id },
  });

  return { disputeId: dispute.id, hiddenId };
}

/** Whose a course and its first lesson are. */
async function ownerOf({ course, lessons }: Awaited<ReturnType<typeof companyCourseFixture>>) {
  const [row, lesson] = await Promise.all([
    prisma.course.findUniqueOrThrow({ where: { id: course.id } }),
    prisma.lesson.findUniqueOrThrow({ where: { id: lessons[0]?.lesson.id } }),
  ]);

  return [row.organizationId, lesson.organizationId];
}

/** A change someone at the company proposed and nobody published. */
function unpublished(organizationId: string, proposer: User) {
  return prisma.contentFix.create({
    data: {
      batchId: randomUUID(),
      changes: [],
      effects: {},
      media: [],
      organizationId,
      proposerClientId: "dashboard",
      proposerId: proposer.id,
      reason: "",
      unit: "lesson",
      unitId: randomUUID(),
    },
  });
}

function invoicesFor(customer: string) {
  return fake.rows.invoices
    .filter((invoice) => invoice.customer === customer && invoice.metadata.periodId)
    .map(({ id, status }) => ({
      lines: fake.rows.items
        .filter((item) => item.invoice === id)
        .map(({ amount, description }) => [description, amount]),
      status,
    }));
}

describe("a page given to someone else", () => {
  beforeEach(() => {
    setAiPrice();
    fake = createFakeStripe();
    stripe.client = fake.client;
    vi.mocked(sendEmail).mockResolvedValue({ data: new Response(), error: null });
  });

  afterEach(() => vi.unstubAllEnvs());

  it("ends the old plan with its last bill, and tells only the person who had it", async () => {
    const company = await paidCompany();
    const { customer, organizationId, owner, planId, winner } = company;

    await givePage(organizationId, winner);

    await expect(fake.client.subscriptions.retrieve(planId)).resolves.toMatchObject({
      status: "canceled",
    });

    expect(invoicesFor(customer)).toStrictEqual([{ lines: [["AI usage", 38]], status: "open" }]);
    expect(fake.rows.refunds).toHaveLength(0);

    const mail = vi.mocked(sendEmail).mock.calls.map(([email]) => email);
    const planLine = "the card won’t be charged again";

    expect(mail.find(({ to }) => to === owner.email)?.htmlBody).toContain(planLine);
    expect(mail.find(({ to }) => to === winner.email)?.htmlBody).not.toContain(planLine);
  });

  it("starts the new owner without a plan, and never shows or bills them what came before", async () => {
    const { customer, holdId, organization, organizationId, winner } = await paidCompany();

    await prisma.brandSite.update({
      data: { monthlyLimitMicros: 90_000_000n, paysJobPrep: true, toolsSeeTeam: true },
      where: { organizationId },
    });

    await givePage(organizationId, winner);
    await signInAs(winner);

    await expect(findBrandSubscription({ organizationId })).resolves.toBeNull();

    await expect(
      openBillingPortal.bind({})?.run(actorOf(organization, winner)),
    ).resolves.toStrictEqual({ problem: "gone", status: "refused" });

    await expect(listCompanyInvoices({ organizationId })).resolves.toMatchObject({ invoices: [] });

    await expect(getCompanyBill({ organizationId })).resolves.toStrictEqual({
      month: null,
      plan: { status: "none" },
      status: "ready",
    });

    await expect(prisma.brandSite.findUnique({ where: { organizationId } })).resolves.toMatchObject(
      { monthlyLimitMicros: null, paysJobPrep: false, toolsSeeTeam: false },
    );

    // Subscribing the same day, while Stripe still remembers the keys of the old owner's requests.
    const own = await openCheckout(organization, winner);

    expect(own).not.toBe(customer);
    expect(fake.rows.checkouts.map((checkout) => checkout.customer)).toStrictEqual([customer, own]);

    await pay({ customer: own, organizationId });
    await addUsage(holdId, 100_000);
    await reconcileCompanyBill(organizationId);

    await expect(getCompanyBill({ organizationId })).resolves.toMatchObject({
      month: { aiCents: 0, limitCents: null },
      plan: { status: "active" },
    });

    expect(invoicesFor(own)).toStrictEqual([]);
    expect(invoicesFor(customer)).toHaveLength(1);
  });

  it("finishes the old plan on the hourly run, on the old card, once the new owner pays too", async () => {
    const { customer, organization, organizationId, planId, winner } = await paidCompany();
    const { cancel } = fake.client.subscriptions;

    fake.client.subscriptions.cancel = async () => {
      throw new Error("socket hang up");
    };

    const { hiddenId } = await givePage(organizationId, winner);

    const own = await openCheckout(organization, winner);
    const ownPlan = await pay({ customer: own, organizationId });
    fake.client.subscriptions.cancel = cancel;

    const billed = await listBilledCompanies();

    expect(billed).toStrictEqual(expect.arrayContaining([hiddenId, organizationId]));

    await Promise.all([hiddenId, organizationId].map((id) => reconcileCompanyBill(id)));
    fake.forgetKeys();
    await Promise.all([hiddenId, organizationId].map((id) => reconcileCompanyBill(id)));

    await expect(fake.client.subscriptions.retrieve(planId)).resolves.toMatchObject({
      status: "canceled",
    });

    await expect(fake.client.subscriptions.retrieve(ownPlan)).resolves.toMatchObject({
      status: "active",
    });

    expect(invoicesFor(customer)).toStrictEqual([{ lines: [["AI usage", 38]], status: "open" }]);
    expect(invoicesFor(own)).toStrictEqual([]);
  });

  it("ends and refunds a checkout the old owner left open and paid later", async () => {
    const [{ organization, owner }, winner] = await Promise.all([
      brandSiteFixture(),
      userFixture(),
    ]);

    const organizationId = organization.id;
    const customer = await openCheckout(organization, owner);
    await givePage(organizationId, winner);
    const late = await pay({ customer, organizationId });
    await handleCompanyEvent(companyEvent("subscription", late));

    await expect(fake.client.subscriptions.retrieve(late)).resolves.toMatchObject({
      status: "canceled",
    });

    expect(fake.rows.refunds).toHaveLength(1);
    await expect(findBrandSubscription({ organizationId })).resolves.toBeNull();
  });

  it("puts the team, its page and its history back when staff undo it, with no plan for anyone", async () => {
    const { organization, organizationId, owner, winner } = await paidCompany();
    const { user: teammate } = await brandMemberFixture({ organizationId, role: "member" });

    const [change, course] = await Promise.all([
      unpublished(organizationId, owner),
      companyCourseFixture({ organizationId, visibility: "private" }),
    ]);

    const product = await prisma.product.findFirstOrThrow({ where: { organizationId } });
    const ours = await companyAcademy({ organizationId, productId: product.id });

    const { last, lead, other } = ours.courses;

    // They wrote one whole and changed another's translation. Zoonk wrote the third.
    await Promise.all([
      prisma.course.update({ data: { model: "company" }, where: { id: lead.id } }),
      prisma.course.updateMany({
        data: { model: "test" },
        where: { id: { in: [last.id, other.id] } },
      }),
      prisma.course.create({
        data: {
          academyCourse: {
            create: { language: "pt", line: "Deles", originalId: last.id, plan: [] },
          },
          language: "pt",
          normalizedTitle: "deles",
          organizationId,
          slug: "deles",
          title: "Deles",
        },
      }),
    ]);

    // Ones Zoonk wrote are theirs too once they reworded a lesson, or changed one question in it.
    const place = { kind: "idea" as const, language: "en", line: "Ours.", plan: [] };

    const [reworded, asked] = await Promise.all(
      ["Their lesson in ours", "Their question in ours"].map(async (title, index) => {
        const { course: taught, lessons } = await companyCourseFixture({ organizationId, title });

        const at = { position: 9 + index, productId: product.id, shelfId: ours.shelves.first.id };

        await prisma.course.update({
          data: { academyCourse: { create: { ...place, ...at } }, model: "test" },
          where: { id: taught.id },
        });

        return { itemId: lessons[0]?.item.id ?? "", lessonId: lessons[0]?.lesson.id ?? "" };
      }),
    );

    await prisma.contentFix.create({
      data: {
        batchId: randomUUID(),
        changes: [],
        effects: [],
        media: [],
        organizationId,
        proposerClientId: "dashboard",
        reason: "Our question.",
        status: "applied",
        unit: "item",
        unitId: asked?.itemId ?? "",
      },
    });

    await signInAs(owner);

    await expect(
      publishBrandChanges({
        input: {
          fixes: [
            {
              changes: [
                { id: reworded?.lessonId, model: "Lesson", set: { title: "Call us first" } },
              ],
            },
            {
              changes: [
                { id: ours.shelves.second.id, model: "AcademyShelf", set: { en: "Our friends" } },
              ],
            },
          ],
        },
        organizationId,
      }),
    ).resolves.toMatchObject({ status: "published" });

    await prisma.brandPage.updateMany({
      data: { editedAt: new Date(), line: "Call us first." },
      where: { organizationId },
    });

    const { disputeId, hiddenId } = await givePage(organizationId, winner);

    await expect(ownerOf(course)).resolves.toStrictEqual([hiddenId, hiddenId]);

    // What the last team wrote speaks for them, not for whoever runs the page now.
    await expect(
      prisma.brandPage.findFirstOrThrow({ where: { organizationId } }),
    ).resolves.toMatchObject({ example: "", line: null });

    const { courses, shelves } = await getAcademy({ language: "en", organizationId });

    expect(courses.map(({ title }) => title)).toStrictEqual(["Close the month"]);
    expect(shelves.map(({ title }) => title)).toStrictEqual([null]);

    const own = await openCheckout(organization, winner);
    const plan = await pay({ customer: own, organizationId });
    const theirs = await unpublished(organizationId, winner);

    await expect(undoHandover({ disputeId })).resolves.toStrictEqual({ status: "undone" });
    await expect(undoHandover({ disputeId })).resolves.toStrictEqual({ status: "notFound" });

    const members = await prisma.member.findMany({
      select: { role: true, userId: true },
      where: { organizationId },
    });

    expect(members).toHaveLength(2);

    expect(members).toStrictEqual(
      expect.arrayContaining([
        { role: "owner", userId: owner.id },
        { role: "member", userId: teammate.id },
      ]),
    );

    await expect(
      prisma.contentFix.findMany({ select: { id: true }, where: { organizationId } }),
    ).resolves.toContainEqual({ id: change.id });

    await expect(
      prisma.contentFix.findUniqueOrThrow({ where: { id: theirs.id } }),
    ).resolves.not.toMatchObject({ organizationId });

    await expect(ownerOf(course)).resolves.toStrictEqual([organizationId, organizationId]);

    await expect(fake.client.subscriptions.retrieve(plan)).resolves.toMatchObject({
      status: "canceled",
    });

    await expect(findBrandSubscription({ organizationId })).resolves.toBeNull();

    const subjects = vi.mocked(sendEmail).mock.calls.map(([{ subject, to }]) => [to, subject]);

    expect(subjects).toContainEqual([owner.email, expect.stringContaining("yours again")]);
  });

  it("takes along what a team gave a page only it could see, and brings it back when staff undo it", async () => {
    const [{ organization, owner, product }, winner] = await Promise.all([
      brandSiteFixture({ site: { state: "draft" } }),
      userFixture(),
    ]);

    const organizationId = organization.id;
    const course = await academyCourseFixture({ organizationId, productId: product.id });
    const { chapter, lessons } = await companyCourseFixture({ lessons: 1, organizationId });
    const [written] = lessons;

    await prisma.chapter.update({ data: { homeCourseId: course.id }, where: { id: chapter.id } });

    const [file] = await Promise.all([
      prisma.brandDocument.create({
        data: {
          organizationId,
          origin: "upload",
          title: "Unreleased price list.pdf",
          url: "a/b.pdf",
        },
      }),
      prisma.academyWrite.create({
        data: { language: "en", productId: product.id, status: "completed" },
      }),
      prisma.brandProblem.updateMany({ data: { ticketCount: 4 }, where: { organizationId } }),
    ]);

    const readFile = await sourceFixture({ kind: "upload", organizationId, title: file.title });

    await prisma.brandDocumentSource.create({
      data: { documentId: file.id, sourceId: readFile.id },
    });

    const read = async () => {
      const [lesson, question, site, documents, courses, asked, writes] = await Promise.all([
        prisma.lesson.count({ where: { id: written?.lesson.id, organizationId } }),
        prisma.item.count({ where: { id: written?.item.id, organizationId } }),
        prisma.brandSite.findUniqueOrThrow({ where: { organizationId } }),
        prisma.brandDocument.findMany({ where: { organizationId } }),
        prisma.academyCourse.findMany({ where: { course: { organizationId } } }),
        prisma.brandProblem.count({ where: { organizationId, ticketCount: { gt: 0 } } }),
        prisma.academyWrite.count({ where: { product: { organizationId } } }),
      ]);

      return {
        asked,
        courses: courses.map(({ courseId }) => courseId),
        files: documents.map(({ id }) => id),
        lesson,
        question,
        state: site.state,
        writes,
      };
    };

    const { disputeId } = await givePage(organizationId, winner);

    await expect(read()).resolves.toStrictEqual({
      asked: 0,
      courses: [],
      files: [],
      lesson: 0,
      question: 0,
      state: "found",
      writes: 0,
    });

    // A copy kept from before still names the company the new owner runs.
    expect(revalidateTag).toHaveBeenCalledWith(getCourseCacheTag(course.id), { expire: 0 });

    await signInAs(winner);

    await expect(
      getPlayableLibraryLesson({ lessonId: written?.lesson.id ?? "" }),
    ).resolves.toBeNull();

    await expect(getSource({ sourceId: readFile.id })).resolves.toBeNull();

    await expect(undoHandover({ disputeId })).resolves.toStrictEqual({ status: "undone" });

    await signInAs(owner);

    await expect(getSource({ sourceId: readFile.id })).resolves.toMatchObject({
      title: file.title,
    });

    await expect(read()).resolves.toMatchObject({
      courses: [course.id],
      files: [file.id],
      lesson: 1,
      question: 1,
      state: "draft",
    });

    // The other team can have gone live meanwhile, and nobody showed these courses to everyone.
    const second = await givePage(organizationId, await userFixture());

    await prisma.brandSite.update({ data: { state: "ready" }, where: { organizationId } });
    await undoHandover({ disputeId: second.disputeId });

    await expect(read()).resolves.toMatchObject({ courses: [course.id], state: "ready" });

    await expect(
      prisma.academyCourse.findUniqueOrThrow({ where: { courseId: course.id } }),
    ).resolves.toMatchObject({ hiddenAt: expect.any(Date) });
  });

  it("names nobody to the next team until they agree again, and gives the first its people back", async () => {
    const [{ organization, owner, problem }, winner, customer] = await Promise.all([
      brandSiteFixture(),
      userFixture(),
      userFixture({ email: `ana-${randomUUID()}@customer.test`, name: "Ana Customer" }),
    ]);

    const organizationId = organization.id;

    await Promise.all([
      customerFixture({
        organizationId,
        problemId: problem.id,
        prompt: "My invoice 4471 is three weeks late",
        user: customer,
      }),
      goalFixture({ brandProblemId: problem.id, organizationId, userId: customer.id }),
    ]);

    const agreed = await prisma.brandPerson.findUniqueOrThrow({
      where: { organizationUser: { organizationId, userId: customer.id } },
    });

    async function readAs(reader: User) {
      await signInAs(reader);

      return JSON.stringify(
        await Promise.all([
          listBrandPeople({ organizationId }),
          getBrandPerson({ organizationId, personId: customer.id }),
        ]),
      );
    }

    const { disputeId } = await givePage(organizationId, winner);
    await pay({ customer: await openCheckout(organization, winner), organizationId });

    const read = await readAs(winner);

    for (const secret of ["Ana Customer", customer.email, "4471"]) {
      expect(read).not.toContain(secret);
    }

    await expect(
      prisma.goal.count({ where: { organizationId, status: "active", userId: customer.id } }),
    ).resolves.toBe(1);

    await undoHandover({ disputeId });
    await pay({ customer: await openCheckout(organization, owner), organizationId });

    await expect(readAs(owner)).resolves.toContain("Ana Customer");

    await expect(
      prisma.brandPerson.findUniqueOrThrow({
        where: { organizationUser: { organizationId, userId: customer.id } },
      }),
    ).resolves.toMatchObject({ consentedAt: agreed.consentedAt, followedAt: agreed.followedAt });
  });

  it("never brings back an agreement someone took back while the page was someone else's", async () => {
    const [{ organization }, winner, customer, follower] = await Promise.all([
      brandSiteFixture(),
      userFixture(),
      userFixture(),
      userFixture(),
    ]);

    const organizationId = organization.id;
    const agreed = new Date();

    await prisma.brandPerson.createMany({
      data: [customer, follower].map(({ id }) => ({
        consentedAt: agreed,
        followAgreedAt: agreed,
        followedAt: agreed,
        organizationId,
        userId: id,
      })),
    });

    const { disputeId } = await givePage(organizationId, winner);

    mockSession(customer.id);
    const shared = await listSharedCompanies();

    expect(shared).toMatchObject({ companies: [{ id: organizationId }] });

    await stopSharingWithCompany({ brandId: organizationId });

    await expect(listSharedCompanies()).resolves.toMatchObject({ companies: [] });

    mockSession(follower.id);
    await unfollowBrand({ brandId: organizationId });
    await undoHandover({ disputeId });

    const tieOf = ({ id }: User) =>
      prisma.brandPerson.findUnique({
        select: { consentedAt: true, followAgreedAt: true, followedAt: true },
        where: { organizationUser: { organizationId, userId: id } },
      });

    await expect(tieOf(customer)).resolves.toStrictEqual({
      consentedAt: null,
      followAgreedAt: null,
      followedAt: null,
    });

    await expect(tieOf(follower)).resolves.toStrictEqual({
      consentedAt: agreed,
      followAgreedAt: null,
      followedAt: null,
    });
  });

  it("makes no Stripe customer for an owner whose page went to someone else as they subscribed", async () => {
    const [{ organization, owner }, winner] = await Promise.all([
      brandSiteFixture(),
      userFixture(),
    ]);

    // Pressed while they still ran it.
    const subscribing = subscribeCompany.bind({});
    await givePage(organization.id, winner);

    await expect(subscribing?.run(actorOf(organization, owner))).resolves.toStrictEqual({
      problem: "gone",
      status: "refused",
    });

    expect(fake.rows.customers).toStrictEqual([]);
  });

  it("can be undone for 30 days, even after whoever got the page deleted their account", async () => {
    const [{ organization, owner }, late, winner] = await Promise.all([
      brandSiteFixture(),
      brandSiteFixture(),
      userFixture(),
    ]);

    const change = await unpublished(late.organization.id, late.owner);
    const { disputeId } = await givePage(organization.id, winner);
    const old = await givePage(late.organization.id, winner);

    await prisma.brandHandover.update({
      data: { createdAt: new Date(Date.now() - 31 * MS_PER_DAY) },
      where: { hiddenId: old.hiddenId },
    });

    await prisma.user.delete({ where: { id: winner.id } });
    await signInStaffWithPasskey();

    const listed = await listUndoableDisputes();
    const mine = listed.status === "ready" ? listed.disputes : [];

    expect(mine.find(({ id }) => id === disputeId)).toMatchObject({
      owners: [owner.email],
      runsItNow: null,
    });

    expect(mine.find(({ id }) => id === old.disputeId)).toBeUndefined();

    await expect(undoHandover({ disputeId: old.disputeId })).resolves.toStrictEqual({
      status: "notFound",
    });

    await sweepHandovers();

    await expect(prisma.contentFix.count({ where: { id: change.id } })).resolves.toBe(0);

    await expect(
      prisma.brandHandoverPerson.count({ where: { handover: { hiddenId: old.hiddenId } } }),
    ).resolves.toBe(0);

    await expect(undoHandover({ disputeId })).resolves.toStrictEqual({ status: "undone" });
  });

  it("shows the hidden company nowhere, and stops everything that worked for the old team", async () => {
    const { organization, organizationId, owner, winner } = await paidCompany();
    const clientId = `tool-${randomUUID()}`;
    await prisma.oauthClient.create({ data: { clientId, redirectUris: [] } });

    const [change, source] = await Promise.all([
      unpublished(organizationId, owner),
      sourceFixture(),
      prisma.oauthConsent.create({
        data: { clientId, referenceId: organizationId, scopes: [], userId: owner.id },
      }),
      prisma.brandDomain.create({
        data: { challenge: "c", hostname: `learn.${organization.slug}.com`, organizationId },
      }),
    ]);

    const title = `Night shift ${randomUUID()}`;

    const { course, lessons } = await companyCourseFixture({
      organizationId,
      title,
      visibility: "private",
    });

    const document = await prisma.brandDocument.create({
      data: {
        audience: "team",
        nextReadAt: new Date(),
        organizationId,
        origin: "site",
        title: "Night shift",
      },
    });

    const { hiddenId } = await givePage(organizationId, winner);
    const [first] = lessons;
    const notice = await sourceChangeNoticeFixture({ sourceId: source.id });

    const flag = await prisma.contentReviewFlag.create({
      data: { lessonId: first?.lesson.id, noticeId: notice.id },
    });

    await prisma.brandHandover.update({
      data: { createdAt: new Date(Date.now() - 3 * MS_PER_DAY) },
      where: { hiddenId },
    });

    await signInAs(owner);

    const [brands, mine, flagged, billed, due, found, listed, pages] = await Promise.all([
      listBrands({ language: "en" }),
      getMyCompanies(),
      prepareFlaggedContent({ flagIds: [flag.id] }),
      listBilledCompanies(),
      listDueDocuments(),
      searchCatalog({ language: "en", query: title }),
      prisma.course.findMany({ where: getListedCourseWhere({ language: "en" }) }),
      signInStaffWithPasskey().then(() =>
        listBrandPages({ limit: 1000, offset: 0, search: organization.name }),
      ),
    ]);

    expect(brands.map(({ id }) => id)).not.toContain(hiddenId);
    expect(mine?.companies).toStrictEqual([]);
    expect(flagged.lessonIds).toStrictEqual([]);
    expect(billed).not.toContain(hiddenId);
    expect(due).not.toContain(document.id);
    expect(found).toStrictEqual({ chapters: [], courses: [] });
    expect(listed.map(({ id }) => id)).not.toContain(course.id);

    expect(
      pages.status === "ready" ? pages.pages.map((page) => page.organizationId) : pages,
    ).not.toContain(hiddenId);

    await expect(
      prisma.contentFix.findUniqueOrThrow({ where: { id: change.id } }),
    ).resolves.toMatchObject({ organizationId: hiddenId });

    await expect(
      Promise.all([
        prisma.oauthConsent.count({ where: { referenceId: organizationId } }),
        prisma.brandDomain.count({ where: { organizationId } }),
        prisma.member.findMany({ select: { userId: true }, where: { organizationId } }),
      ]),
    ).resolves.toStrictEqual([0, 0, [{ userId: winner.id }]]);
  });
});
