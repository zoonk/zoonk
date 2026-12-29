import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { describe, expect, it } from "vitest";
import { brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { type CompanyWorld, companyWorld } from "../../_test-utils/company-world";
import { generatedProvenance } from "../../_test-utils/generated-provenance";
import { publishBrandChanges, undoBrandChanges } from "../changes/publish-brand-changes";
import { publishEdits } from "../changes/publish-edits";
import { getAcademyCourse } from "./get-academy";
import { getBrandAcademy } from "./get-brand-academy";
import { type ClaimedCourse } from "./keep-academy-claims";
import { placeCourse } from "./place-course";
import { readTeamAcademy } from "./read-team-academy";
import { openAcademy, saveAcademyGroup } from "./save-academy";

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
    const answer = await getBrandAcademy({ organizationId });

    if (answer.status !== "ready") {
      throw new Error(`Expected the page's courses, got ${answer.status}`);
    }

    return {
      hidden: answer.hidden.map(({ title }) => title),
      loose: answer.loose.map(({ title }) => title),
      topics: answer.topics.map(({ courses }) => courses.map(({ title }) => title)),
    };
  };

  return { change, reorder, show, undo };
}

/** Courses written for customers, whose place is kept until `save` puts them there. */
async function write({
  organizationId,
  product,
  titles,
}: Pick<CompanyWorld, "organizationId" | "product"> & { titles: readonly string[] }) {
  const courses: ClaimedCourse[] = titles.map((title) => ({
    lessons: [],
    line: `${title}.`,
    picture: "",
    product: product.name,
    question: null,
    title,
  }));

  const place = { language: "en", organizationId };

  const groups = await db.transaction((tx) =>
    openAcademy(tx, {
      ...place,
      academy: { example: "", howTo: [], ideas: courses, promise: "" },
      products: new Map([[product.name, product.id]]),
    }),
  );

  const [group] = groups;

  if (!group) {
    throw new Error("Expected a group");
  }

  const save = () =>
    db.transaction((tx) =>
      saveAcademyGroup(tx, {
        ...place,
        group,
        products: new Map([[product.name, product.id]]),
        provenance: generatedProvenance({ generatedAt: new Date() }),
      }),
    );

  return { ids: group.courses.map(({ id }) => id), save };
}

const hide = (id: string) => ({ hide: true, id, model: "AcademyCourse" });
const display = (id: string) => ({ id, model: "AcademyCourse", show: true });

describe("a company putting its page right", () => {
  it("lets one of two people who reorder at once win, and tells the other", async () => {
    const { academy, reorder, show } = await team();
    const { last, lead } = academy.courses;
    const seen = [lead.id, last.id];

    const answers = await Promise.all([
      reorder(seen, [last.id, lead.id]),
      reorder(seen, [last.id, lead.id]),
    ]);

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

    const { save } = await write({ organizationId, product, titles: ["New"] });
    await save();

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

  it("keeps each course once, in the company's order, when a group is saved again", async () => {
    const { organizationId, product, reorder, show } = await team();
    const { ids, save } = await write({ organizationId, product, titles: ["New", "Newer"] });
    const saved = await save();

    await expect(reorder(ids, ids.toReversed())).resolves.toMatchObject({ status: "published" });
    await expect(save()).resolves.toStrictEqual(saved);

    await expect(show()).resolves.toMatchObject({
      loose: ["Newer", "New"],
      topics: [["Ask for a deposit", "Say no kindly"], ["Close the month"]],
    });
  });

  it("reorders courses that took one place while others were being written", async () => {
    const { organizationId, page, product } = await team();
    const { save } = await write({ organizationId, product, titles: ["Written"] });

    // It goes last, where the course still being written was to go.
    const added = await courseFixture({ isPublished: false, organizationId });

    await db.transaction((tx) =>
      placeCourse(tx, { ...added, organizationId, productId: product.id }),
    );

    await save();

    const { ideas } = await readTeamAcademy({ language: "en", organizationId });

    await expect(
      publishEdits({
        asOne: true,
        edits: [
          {
            id: page.id,
            model: "BrandPage",
            setCourses: ideas.toReversed(),
            was: { setCourses: ideas },
          },
        ],
        organizationId,
      }),
    ).resolves.toMatchObject({ status: "published" });

    await expect(readTeamAcademy({ language: "en", organizationId })).resolves.toMatchObject({
      ideas: ideas.toReversed(),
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

  it("keeps a course's address when its words change, and a colleague's words too", async () => {
    const { academy, organizationId } = await team();
    const { id, slug } = academy.courses.lead;

    const reword = (title: string) =>
      publishEdits({
        edits: [
          {
            id,
            model: "AcademyCourse",
            set: { line: `${title} first.`, title },
            was: { line: "Ask for a deposit, in one line.", title: "Ask for a deposit" },
          },
        ],
        organizationId,
      });

    await expect(reword("Get half up front")).resolves.toMatchObject({ status: "published" });
    await expect(reword("Take a deposit")).resolves.toMatchObject({ status: "changed" });

    await expect(getAcademyCourse({ language: "en", organizationId, slug })).resolves.toMatchObject(
      { line: "Get half up front first.", slug, title: "Get half up front" },
    );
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

  it("puts a course it already wrote last, on no topic, and never the team's own", async () => {
    const { change, courseId, organizationId, show, undo } = await team();

    await db
      .update(tables.courses)
      .set({ visibility: "private" })
      .where(eq(tables.courses.id, courseId));

    await expect(change(display(courseId))).resolves.toMatchObject({ status: "invalid" });

    const { title } = foundRow(
      await db
        .update(tables.courses)
        .set({ visibility: "public" })
        .where(eq(tables.courses.id, courseId))
        .returning(),
    );

    const shown = await change(display(courseId));

    await expect(show()).resolves.toMatchObject({
      loose: [title],
      topics: [["Ask for a deposit", "Say no kindly"], ["Close the month"]],
    });

    await undo(shown);

    await expect(show()).resolves.toMatchObject({ hidden: ["Raise your price", title] });

    await expect(
      db.$count(tables.academyCourses, matching.academyCourses({ course: { organizationId } })),
    ).resolves.toBe(5);
  });
});
