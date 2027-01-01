import { db, eq, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { describe, expect, it, vi } from "vitest";
import {
  brandMemberFixture,
  signBrandChanges,
  signInAs,
  signInWithPasskey,
} from "../../_test-utils/brand-member";
import { logInCommandLine, sendNoToken } from "../../_test-utils/brand-tool";
import { generatedProvenance } from "../../_test-utils/generated-provenance";
import {
  CODE_EXAMPLE,
  HOW_TO_EXAMPLE,
  WHY_EXAMPLE,
} from "../../content-fixes/handlers/page-course-example";
import { findOrCreateProductCourse } from "../../library/products/product-course";
import { attachShots } from "../attachments/_test-utils/attachment-files";
import { listCompanyCourses } from "../lessons/company-courses";
import { getIconLine } from "../lessons/cover-icon";
import { getCompanyLesson } from "../lessons/get-company-lesson";
import { approveBrandChanges } from "./decide-brand-changes";
import { listBrandChanges } from "./list-brand-changes";
import { checkBrandChanges, proposeBrandChanges } from "./propose-brand-changes";
import { undoBrandChanges } from "./publish-brand-changes";

vi.mock("@vercel/blob");

type Example = {
  cover: string;
  kind: string;
  lessons: {
    screens: { attachment?: { alt: string; id: string }; content: object; kind: string }[];
  }[];
  title: string;
};

const REWORDED: Partial<Record<string, object>> = {
  explanation: { text: "Rosa gets **this**." },
  hook: { reveal: "31 days, against 9." },
};

async function company() {
  const site = await brandSiteFixture({ site: { state: "ready" } });
  const organizationId = site.organization.id;
  const { user } = await brandMemberFixture({ organizationId, role: "admin" });
  return { organizationId, productId: site.product.id, slug: site.organization.slug, user };
}

type Company = Awaited<ReturnType<typeof company>>;

async function lessonOf({ organizationId, productId, user }: Company, example: Example) {
  const screens = example.lessons.flatMap((lesson) => lesson.screens);
  await logInCommandLine(user);
  const ids = await attachShots(organizationId, screens.length);
  sendNoToken();

  const sent = screens.map((screen, index) => ({
    ...screen,
    ...(screen.attachment && { attachment: { alt: screen.attachment.alt, id: ids[index] ?? "" } }),
  }));

  // Whoever approves it never reads a lesson's own name when it's alone, so nobody else does either.
  const lessons = [{ screens: sent, title: "Not in the review" }];
  return { create: { ...example, lessons, productId }, model: "Course" };
}

async function propose({ organizationId, user }: Company, ...changes: object[]) {
  await logInCommandLine(user);

  const result = await proposeBrandChanges({
    input: { fixes: changes.map((change) => ({ changes: [change] })) },
    organizationId,
  });

  sendNoToken();
  return result;
}

async function proposed(theirs: Company, ...changes: object[]): Promise<string> {
  const result = await propose(theirs, ...changes);

  if (result.status !== "proposed") {
    throw new Error(`Expected a proposal, got ${JSON.stringify(result)}`);
  }

  return result.batchId;
}

async function approve({ organizationId, user }: Company, batchId: string) {
  const key = await signInWithPasskey(user);
  return approveBrandChanges(await signBrandChanges({ batchId, key, organizationId }));
}

function findCourse({ organizationId }: Company, title: string) {
  return db.query.courses
    .findFirst({
      where: { organizationId, title },
      with: { homeChapters: { with: { homeLessons: { with: { steps: true } } } } },
    })
    .then(foundRow);
}

describe("a lesson for a company's page", () => {
  it.each<Example>([HOW_TO_EXAMPLE, WHY_EXAMPLE, CODE_EXAMPLE])(
    "is on the page as its guide's example says, before any plan: $title",
    async (example) => {
      const theirs = await company();
      const batchId = await proposed(theirs, await lessonOf(theirs, example));

      await expect(approve(theirs, batchId)).resolves.toMatchObject({
        fixes: [{ status: "applied" }],
      });

      const course = await findCourse(theirs, example.title);

      const opened = await getCompanyLesson({
        courseSlug: course.slug,
        language: "en",
        lessonSlug: null,
        organizationId: theirs.organizationId,
      });

      const [lesson] = example.lessons;

      expect(opened).toMatchObject({
        course: { kind: example.kind, product: { id: theirs.productId }, title: example.title },
        lesson: { title: example.title },
      });

      expect(opened?.lesson.steps).toHaveLength(lesson?.screens.length ?? 0);

      expect(opened?.course.cover).toStrictEqual({
        icon: getIconLine(example.cover),
        picture: null,
      });

      // Nobody starts it from zoonk.com's catalog.
      expect(course.isPublished).toBe(false);

      await expect(
        listBrandChanges({ organizationId: theirs.organizationId, show: "history" }),
      ).resolves.toMatchObject({
        changes: [{ changed: [{ title: example.title }], firstWords: null, kind: "created" }],
      });
    },
  );

  it("is one until they subscribe, however many are suggested or approved at once", async () => {
    const theirs = await company();

    const [first, second] = [
      await lessonOf(theirs, HOW_TO_EXAMPLE),
      await lessonOf(theirs, WHY_EXAMPLE),
    ];

    await expect(propose(theirs, first, second)).resolves.toStrictEqual({
      status: "subscriptionNeeded",
    });

    const waiting = [await proposed(theirs, first), await proposed(theirs, second)];
    const key = await signInWithPasskey(theirs.user);
    const { organizationId } = theirs;

    const signed = [
      await signBrandChanges({ batchId: waiting[0] ?? "", key, organizationId }),
      await signBrandChanges({ batchId: waiting[1] ?? "", key, organizationId }),
    ];

    const decided = await Promise.all(signed.map((approval) => approveBrandChanges(approval)));
    const statuses = decided.map((one) => ("fixes" in one ? one.fixes[0]?.status : one.status));

    expect(statuses.filter((status) => status === "applied")).toHaveLength(1);

    const course = foundRow(
      await db.query.courses.findFirst({
        where: { academyCourse: true, organizationId },
        with: { homeChapters: { with: { homeLessons: { with: { steps: true } } } } },
      }),
    );

    const { homeChapters } = course;
    const [step] = homeChapters.flatMap(({ homeLessons }) => homeLessons[0]?.steps ?? []);

    const reword = {
      id: step?.id,
      model: "Step",
      set: { content: { ...(step?.content as object), ...REWORDED[step?.kind ?? ""] } },
    };

    await expect(propose(theirs, reword)).resolves.toMatchObject({ status: "proposed" });

    await subscriptionFixture({ plan: "brand", referenceId: organizationId });

    const another = await lessonOf(
      theirs,
      course.title === HOW_TO_EXAMPLE.title ? WHY_EXAMPLE : HOW_TO_EXAMPLE,
    );

    await expect(approve(theirs, await proposed(theirs, another))).resolves.toMatchObject({
      fixes: [{ status: "applied" }],
    });
  });

  it("can be in one more language of the page before any plan, and never brings another lesson with it", async () => {
    const theirs = await company();
    const { organizationId } = theirs;
    await approve(theirs, await proposed(theirs, await lessonOf(theirs, HOW_TO_EXAMPLE)));
    const original = await findCourse(theirs, HOW_TO_EXAMPLE.title);

    const { create, model } = await lessonOf(theirs, { ...HOW_TO_EXAMPLE, title: "Em português" });
    const translated = { ...create, language: "pt", originalId: original.id };

    await expect(propose(theirs, { create: translated, model })).resolves.toMatchObject({
      message: expect.stringContaining("the page isn't in pt"),
      status: "invalid",
    });

    await db
      .update(tables.brandSites)
      .set({ languages: ["en", "pt"] })
      .where(eq(tables.brandSites.organizationId, organizationId));

    const { lessons } = translated;
    const more = { ...translated, lessons: [...lessons, ...lessons] };

    await expect(propose(theirs, { create: more, model })).resolves.not.toMatchObject({
      status: "proposed",
    });

    const batchId = await proposed(theirs, { create: translated, model });

    await expect(approve(theirs, batchId)).resolves.toMatchObject({
      fixes: [{ status: "applied" }],
    });

    const again = await lessonOf(theirs, { ...HOW_TO_EXAMPLE, title: "De novo" });
    const next = { create: { ...again.create, language: "pt", originalId: original.id }, model };

    await expect(propose(theirs, next)).resolves.not.toMatchObject({ status: "proposed" });

    await expect(listCompanyCourses({ language: "pt", organizationId })).resolves.toMatchObject([
      { title: "Em português" },
    ]);

    await signInAs(theirs.user);
    await undoBrandChanges({ input: { batchId }, organizationId });

    await expect(approve(theirs, await proposed(theirs, next))).resolves.toMatchObject({
      fixes: [{ status: "applied" }],
    });

    await expect(listCompanyCourses({ language: "pt", organizationId })).resolves.toMatchObject([
      { title: "De novo" },
    ]);
  });

  it("has one cover in every language, which someone chose and can change back", async () => {
    const theirs = await company();
    const { organizationId, user } = theirs;
    const { create, model } = await lessonOf(theirs, HOW_TO_EXAMPLE);

    await expect(
      propose(theirs, { create: { ...create, cover: undefined }, model }),
    ).resolves.toMatchObject({
      message: expect.stringContaining("say what stands beside its title"),
      status: "invalid",
    });

    await approve(theirs, await proposed(theirs, { create, model }));
    const original = await findCourse(theirs, HOW_TO_EXAMPLE.title);

    await db
      .update(tables.brandSites)
      .set({ languages: ["en", "pt"] })
      .where(eq(tables.brandSites.organizationId, organizationId));

    const again = await lessonOf(theirs, { ...HOW_TO_EXAMPLE, title: "Mande uma fatura" });
    const translated = { ...again.create, language: "pt", originalId: original.id };
    await approve(theirs, await proposed(theirs, { create: translated, model }));
    const translation = await findCourse(theirs, "Mande uma fatura");

    const readCovers = async () => {
      const pages = await Promise.all(
        ["en", "pt"].map((language) => listCompanyCourses({ language, organizationId })),
      );

      return pages.flat().map(({ cover }) => (cover.icon ? "icon" : cover.picture?.url));
    };

    await expect(readCovers()).resolves.toStrictEqual(["icon", "icon"]);

    const change = { model: "AcademyCourse", set: { cover: "picture" } };

    await expect(propose(theirs, { ...change, id: translation.id })).resolves.toMatchObject({
      message: expect.stringContaining(original.id),
      status: "invalid",
    });

    const batchId = await proposed(theirs, { ...change, id: original.id });

    await expect(approve(theirs, batchId)).resolves.toMatchObject({
      fixes: [{ status: "applied" }],
    });

    const [english, portuguese] = await readCovers();

    expect(english).toStrictEqual(expect.stringContaining("library/images"));
    expect(portuguese).toStrictEqual(expect.stringContaining("library/images"));
    expect(portuguese).not.toBe(english);

    await signInAs(user);
    await undoBrandChanges({ input: { batchId }, organizationId });

    await expect(readCovers()).resolves.toStrictEqual(["icon", "icon"]);
  });

  it("stays the company's once it's renamed, never a learner's course about the product", async () => {
    const theirs = await company();
    await approve(theirs, await proposed(theirs, await lessonOf(theirs, HOW_TO_EXAMPLE)));
    const { id } = await findCourse(theirs, HOW_TO_EXAMPLE.title);

    const change = { id, model: "AcademyCourse", set: { title: "Lend our bikes" } };
    await approve(theirs, await proposed(theirs, change));

    await expect(findCourse(theirs, "Lend our bikes")).resolves.toMatchObject({ id });

    const { course } = await findOrCreateProductCourse({
      language: "en",
      pinnedReleaseId: null,
      productId: theirs.productId,
      provenance: generatedProvenance({ generatedAt: new Date() }),
    });

    expect(course.id).not.toBe(id);
  });

  it("is never a quiz, a drawing or words our AI has to finish", async () => {
    const theirs = await company();
    const lesson = await lessonOf(theirs, HOW_TO_EXAMPLE);
    const [shown = {}, ...rest] = lesson.create.lessons[0]?.screens ?? [];

    const refusalOf = async (screens?: object[]) => {
      await logInCommandLine(theirs.user);

      const result = await checkBrandChanges({
        input: {
          fixes: [
            { changes: [{ ...lesson, create: { ...lesson.create, lessons: [{ screens }] } }] },
          ],
        },
        organizationId: theirs.organizationId,
      });

      sendNoToken();
      return result.status === "invalid" ? result.message : result.status;
    };

    const options = [
      { isCorrect: true, reason: "It says so.", text: "Yes" },
      { isCorrect: false, reason: "It doesn't.", text: "No" },
    ];

    const check = { content: { options, question: "Does it send invoices?" }, kind: "check" };

    const drawn = {
      content: { text: "Press Send." },
      kind: "explanation",
      picture: { alt: "A button", prompt: "A send button" },
    };

    const ringed = rest.map((screen, index) =>
      index === rest.length - 1
        ? {
            ...screen,
            content: { ...screen.content, ring: { height: 0.1, width: 0.2, x: 0.4, y: 0.4 } },
          }
        : screen,
    );

    await expect(refusalOf([shown, ...rest])).resolves.toBe("checked");
    await expect(refusalOf([shown, ...ringed])).resolves.toContain("press the button under it");
    await expect(refusalOf([shown, check, ...rest])).resolves.toContain("never tests anyone");
    await expect(refusalOf([shown, drawn, ...rest])).resolves.toContain("our AI can't draw");
    await expect(refusalOf()).resolves.toContain("screens");
  });
});

async function screensOf(theirs: Company): Promise<object[]> {
  const { create } = await lessonOf(theirs, HOW_TO_EXAMPLE);
  return create.lessons[0]?.screens ?? [];
}

describe("a course for a company's page", () => {
  it("takes in a lesson the page has, and is there whole once someone approves it", async () => {
    const theirs = await company();
    const { organizationId, productId } = theirs;
    await approve(theirs, await proposed(theirs, await lessonOf(theirs, HOW_TO_EXAMPLE)));
    const alone = await findCourse(theirs, HOW_TO_EXAMPLE.title);
    const had = alone.homeChapters[0]?.homeLessons[0]?.id;
    await subscriptionFixture({ plan: "brand", referenceId: organizationId });

    const course = {
      create: {
        chapters: [
          {
            lessons: [{ id: had }, { screens: await screensOf(theirs), title: "Copy one" }],
            title: "Send",
          },
          {
            lessons: [{ screens: await screensOf(theirs), title: "Remind them" }],
            title: "Wait less",
          },
        ],
        kind: "howTo",
        language: "en",
        line: "Every invoice paid on time",
        productId,
        title: "Get paid on time",
      },
      model: "Course",
    };

    const batchId = await proposed(theirs, course);

    await expect(approve(theirs, batchId)).resolves.toMatchObject({
      fixes: [{ status: "applied" }],
    });

    await expect(listCompanyCourses({ language: "en", organizationId })).resolves.toMatchObject([
      { title: HOW_TO_EXAMPLE.title },
      {
        chapters: [
          { lessons: [{ id: had }, { title: "Copy one" }], title: "Send" },
          { lessons: [{ title: "Remind them" }], title: "Wait less" },
        ],
        line: "Every invoice paid on time",
        title: "Get paid on time",
      },
    ]);

    const again = {
      ...course,
      create: { ...course.create, originalId: undefined, title: "Twice" },
    };

    const [first] = again.create.chapters;

    await expect(
      propose(theirs, {
        ...again,
        create: { ...again.create, chapters: [{ ...first, lessons: [{ id: had }, { id: had }] }] },
      }),
    ).resolves.toMatchObject({ status: "invalid" });
  });

  it("waits off the page while a lesson has no screens, and goes there only once each has", async () => {
    const theirs = await company();
    const { organizationId, productId } = theirs;
    await subscriptionFixture({ plan: "brand", referenceId: organizationId });

    await approve(
      theirs,
      await proposed(theirs, {
        create: {
          chapters: [
            {
              lessons: [
                { screens: await screensOf(theirs), title: "Send it" },
                { title: "Remind them" },
              ],
              title: "Get paid",
            },
          ],
          kind: "howTo",
          language: "en",
          productId,
          title: "Get paid on time",
        },
        model: "Course",
      }),
    );

    const show = () => listCompanyCourses({ language: "en", organizationId });

    await expect(show()).resolves.toStrictEqual([]);

    const { homeChapters, id } = await findCourse(theirs, "Get paid on time");
    const publish = { id, model: "AcademyCourse", publish: true };

    await expect(propose(theirs, publish)).resolves.toMatchObject({
      message: expect.stringContaining("Remind them"),
      status: "invalid",
    });

    const waiting = homeChapters
      .flatMap(({ homeLessons }) => homeLessons)
      .find(({ title }) => title === "Remind them");

    await approve(
      theirs,
      await proposed(theirs, {
        id: waiting?.id,
        model: "Lesson",
        setScreens: { screens: await screensOf(theirs), version: 0 },
      }),
    );

    await expect(show()).resolves.toStrictEqual([]);

    await approve(theirs, await proposed(theirs, publish));

    await expect(show()).resolves.toMatchObject([{ title: "Get paid on time" }]);
  });
});
