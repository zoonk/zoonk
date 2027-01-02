import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { pageCourseFixture } from "@zoonk/testing/fixtures/page-lessons";
import { describe, expect, it } from "vitest";
import { brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { type CompanyWorld, companyWorld } from "../../_test-utils/company-world";
import { TEAM_LOCK, runTogether } from "../../_test-utils/learner-lock";
import { publishBrandChanges, undoBrandChanges } from "../changes/publish-brand-changes";
import { publishEdits } from "../changes/publish-edits";
import { lockTeam } from "../team/lock-team";
import { findCompanyCourse } from "./company-courses";
import { getPageOrder } from "./page-order";

/** Someone on the team, in a company that doesn't pay unless `paid`. */
async function team({ paid = false }: { paid?: boolean } = {}) {
  const world = await companyWorld();
  const { organizationId } = world;

  if (!paid) {
    await db
      .delete(tables.subscriptions)
      .where(eq(tables.subscriptions.referenceId, organizationId));
  }

  const { user } = await brandMemberFixture({ organizationId, role: "member" });
  await signInAs(user);
  return { ...world, ...own(world) };
}

function own({ organizationId, page }: CompanyWorld) {
  const change = (...changes: object[]) =>
    publishBrandChanges({
      input: { fixes: changes.map((entry) => ({ changes: [entry] })) },
      organizationId,
    });

  const undo = (published: object) =>
    undoBrandChanges({
      input: { batchId: "batchId" in published ? published.batchId : randomUUID() },
      organizationId,
    });

  /** Moves some of the page's courses from what someone saw to what they want. */
  const reorder = (seen: readonly string[], wanted: readonly string[]) =>
    publishEdits({
      edits: [{ id: page.id, model: "BrandPage", setCourses: wanted, was: { setCourses: seen } }],
      organizationId,
    });

  const show = async () => {
    const answer = await getPageOrder({ organizationId });

    if (answer.status !== "ready") {
      throw new Error(`Expected the page's lessons, got ${answer.status}`);
    }

    const { hidden, products, topics } = answer.order;
    const listed = products.flatMap(({ lessons }) => lessons);

    const titlesOn = (topic: string | null) =>
      listed.filter(({ topicId }) => topicId === topic).map(({ title }) => title);

    return {
      hidden: hidden.map(({ title }) => title),
      loose: titlesOn(null),
      topics: topics.map(({ id }) => titlesOn(id)),
    };
  };

  return { change, reorder, show, undo };
}

async function addLast({
  organizationId,
  product,
  title,
}: Pick<CompanyWorld, "organizationId" | "product"> & { title: string }) {
  const { course } = await pageCourseFixture({
    kind: "why",
    organizationId,
    position: 9,
    productId: product.id,
    title,
  });

  return course;
}

const hide = (id: string) => ({ hide: true, id, model: "AcademyCourse" });
const display = (id: string) => ({ id, model: "AcademyCourse", show: true });

describe("a company putting its page right", () => {
  it("lets one of two people who reorder at once win, and tells the other", async () => {
    const { academy, organizationId, reorder, show } = await team();
    const { last, lead } = academy.courses;
    const swap = () => reorder([lead.id, last.id], [last.id, lead.id]);

    const answers = await runTogether({
      lock: (tx) => lockTeam(tx, organizationId),
      runs: [swap, swap],
      statement: TEAM_LOCK,
    });

    expect(answers.map(({ status }) => status).toSorted()).toStrictEqual(["changed", "published"]);

    await expect(show()).resolves.toStrictEqual({
      hidden: ["Raise your price"],
      loose: [],
      topics: [["Say no kindly", "Ask for a deposit"], ["Close the month"]],
    });
  });

  it("keeps courses added and hidden since where they are when an old list arrives", async () => {
    const { academy, change, organizationId, product, reorder, show } = await team();
    const { hidden, last, lead } = academy.courses;

    await addLast({ organizationId, product, title: "New" });

    await change(hide(lead.id));

    await expect(reorder([lead.id, last.id], [last.id, lead.id])).resolves.toMatchObject({
      status: "published",
    });

    await expect(show()).resolves.toMatchObject({
      hidden: ["Raise your price", "Ask for a deposit"],
      loose: ["New"],
      topics: [["Say no kindly"], ["Close the month"]],
    });

    await change(display(hidden.id), display(lead.id));

    await expect(show()).resolves.toMatchObject({
      hidden: [],
      loose: ["New"],
      topics: [["Say no kindly", "Raise your price", "Ask for a deposit"], ["Close the month"]],
    });
  });

  it("moves a course to another topic and its place there whole, or not at all", async () => {
    const { academy, organizationId, page, show, undo } = await team();
    const { last, lead, other } = academy.courses;
    const { first, second } = academy.topics;
    const before = await show();

    /** The first course to the end of the second topic, from the order someone saw. */
    const move = (seen: readonly string[]) =>
      publishEdits({
        asOne: true,
        edits: [
          {
            id: lead.id,
            model: "AcademyCourse",
            set: { topicId: second.id },
            was: { topicId: first.id },
          },
          {
            id: page.id,
            model: "BrandPage",
            setCourses: [...seen.filter((id) => id !== lead.id), lead.id],
            was: { setCourses: seen },
          },
        ],
        organizationId,
      });

    await expect(move([last.id, lead.id, other.id])).resolves.toStrictEqual({ status: "changed" });
    await expect(show()).resolves.toStrictEqual(before);

    const moved = await move([lead.id, last.id, other.id]);

    await expect(show()).resolves.toMatchObject({
      topics: [["Say no kindly"], ["Close the month", "Ask for a deposit"]],
    });

    await expect(undo(moved)).resolves.toMatchObject({ status: "published" });
    await expect(show()).resolves.toStrictEqual(before);
  });

  it("puts courses back on the topics they were on when a new topic is undone", async () => {
    const { academy, change, show, undo } = await team();
    const { lead, other } = academy.courses;
    const before = await show();

    const added = await change({
      create: { courseIds: [lead.id, other.id], names: { en: "Cash" } },
      model: "BrandTopic",
    });

    await expect(show()).resolves.toMatchObject({
      topics: [["Say no kindly"], [], ["Ask for a deposit", "Close the month"]],
    });

    await expect(undo(added)).resolves.toMatchObject({ status: "published" });
    await expect(show()).resolves.toStrictEqual(before);
  });

  it("reorders courses that took one place at once", async () => {
    const { organizationId, page, product, show } = await team();

    const [one, other] = await Promise.all([
      addLast({ organizationId, product, title: "One" }),
      addLast({ organizationId, product, title: "Other" }),
    ]);

    const seen = [one.id, other.id].toSorted();

    await expect(
      publishEdits({
        asOne: true,
        edits: [
          {
            id: page.id,
            model: "BrandPage",
            setCourses: seen.toReversed(),
            was: { setCourses: seen },
          },
        ],
        organizationId,
      }),
    ).resolves.toMatchObject({ status: "published" });

    await expect(show()).resolves.toMatchObject({
      loose: seen[0] === one.id ? ["Other", "One"] : ["One", "Other"],
    });
  });

  it("puts a hidden course back at its place with one undo, and nothing it didn't hide", async () => {
    const { academy, change, show, undo } = await team();
    const before = await show();
    const hidden = await change(hide(academy.courses.lead.id));

    await expect(show()).resolves.toMatchObject({
      hidden: ["Ask for a deposit", "Raise your price"],
    });

    await expect(undo(hidden)).resolves.toMatchObject({ status: "published" });
    await expect(show()).resolves.toStrictEqual(before);
  });

  it("keeps a lesson's address when its title changes, and a colleague's title too", async () => {
    const { academy, organizationId } = await team();
    const { id, slug } = academy.courses.lead;

    const reword = (title: string) =>
      publishEdits({
        edits: [
          { id, model: "AcademyCourse", set: { title }, was: { title: "Ask for a deposit" } },
        ],
        organizationId,
      });

    await expect(reword("Get half up front")).resolves.toMatchObject({ status: "published" });
    await expect(reword("Take a deposit")).resolves.toMatchObject({ status: "changed" });

    await expect(
      findCompanyCourse({ language: "en", organizationId, slug }),
    ).resolves.toMatchObject({ course: { slug, title: "Get half up front" } });
  });

  it("puts a topic back with its courses, but not one moved to another since", async () => {
    const { academy, change, show, undo } = await team();
    const { first, second } = academy.topics;
    const { last, lead } = academy.courses;
    const removed = await change({ id: first.id, model: "BrandTopic", remove: true });

    await expect(show()).resolves.toMatchObject({
      loose: ["Ask for a deposit", "Say no kindly"],
      topics: [["Close the month"]],
    });

    await change({ id: last.id, model: "AcademyCourse", set: { topicId: second.id } });

    await expect(undo(removed)).resolves.toMatchObject({ status: "published" });

    await expect(show()).resolves.toMatchObject({
      loose: [],
      topics: [["Ask for a deposit"], ["Say no kindly", "Close the month"]],
    });

    await expect(
      change({ id: lead.id, model: "AcademyCourse", set: { topicId: null } }),
    ).resolves.toMatchObject({ status: "published" });
  });

  it("keeps the topic a colleague moved a course to, and never takes another company's", async () => {
    const [{ academy, organizationId, show }, elsewhere] = await Promise.all([
      team(),
      companyWorld(),
    ]);

    const { id } = academy.courses.lead;
    const { first, second } = academy.topics;

    const move = (topicId: string | null) =>
      publishEdits({
        edits: [{ id, model: "AcademyCourse", set: { topicId }, was: { topicId: first.id } }],
        organizationId,
      });

    await expect(move(elsewhere.academy.topics.first.id)).resolves.toMatchObject({
      status: "invalid",
    });

    await expect(move(second.id)).resolves.toMatchObject({ status: "published" });
    await expect(move(null)).resolves.toMatchObject({ status: "changed" });

    await expect(show()).resolves.toMatchObject({
      topics: [["Say no kindly"], ["Ask for a deposit", "Close the month"]],
    });
  });

  it("never names two topics of a page the same", async () => {
    const { academy, change } = await team();

    await expect(
      change({ create: { names: { en: "freelancers" } }, model: "BrandTopic" }),
    ).resolves.toMatchObject({ status: "invalid" });

    await expect(
      change({ id: academy.topics.second.id, model: "BrandTopic", set: { en: "Freelancers" } }),
    ).resolves.toMatchObject({ status: "invalid" });
  });

  it("takes a plan to change a lesson, alone or beside the page's own words", async () => {
    const { academy, change, lessonId, organizationId } = await team();
    const lesson = { id: lessonId, model: "Lesson", set: { title: "Send it today" } };

    await expect(change(lesson)).resolves.toStrictEqual({ status: "subscriptionNeeded" });

    await expect(change(hide(academy.courses.lead.id), lesson)).resolves.toStrictEqual({
      status: "subscriptionNeeded",
    });

    await expect(
      db.$count(tables.contentFixes, eq(tables.contentFixes.organizationId, organizationId)),
    ).resolves.toBe(0);
  });

  it("is refused to someone who isn't on the team", async () => {
    const [{ academy, change }, elsewhere] = await Promise.all([team(), companyWorld()]);
    await signInAs(elsewhere.owner);

    await expect(change(hide(academy.courses.lead.id))).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("never puts a course there that wasn't made for it", async () => {
    const { change, courseId, show } = await team();
    const before = await show();

    await expect(change(display(courseId))).resolves.toMatchObject({ status: "invalid" });
    await expect(show()).resolves.toStrictEqual(before);
  });
});
