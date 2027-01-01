import { db, eq, tables } from "@zoonk/db";
import { pageCourseFixture } from "@zoonk/testing/fixtures/page-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { payingCompany } from "../../_test-utils/company-learner";
import { getPlayableLibraryLesson } from "../../lesson-player/get-playable-library-lesson";
import { attachShots } from "../attachments/_test-utils/attachment-files";
import { publishBrandChanges, undoBrandChanges } from "../changes/publish-brand-changes";
import { publishEdits } from "../changes/publish-edits";
import { getLessonDraft } from "../lesson-drafts/get-lesson-draft";
import { listPageLessons } from "../lesson-drafts/list-page-lessons";
import { saveLessonDraft } from "../lesson-drafts/save-lesson-draft";
import { findCompanyCourse, listCompanyCourses } from "../lessons/company-courses";
import { findLessonEmbed } from "../lessons/embed/find-lesson-embed";
import { getCompanyLesson } from "../lessons/get-company-lesson";
import { type CoursePlace, listLessons, readCourse } from "./_test-utils/read-course";
import { addCoursePart } from "./add-course-part";
import { type BrandCourseDetail } from "./get-brand-course";
import { listLessonsToAdd } from "./list-lessons-to-add";
import { publishCourse } from "./publish-course";
import { translateCourse } from "./translate-course";

vi.mock("@vercel/blob");

async function company() {
  const site = await payingCompany();
  const { organizationId, owner, product } = site;

  await db
    .update(tables.brandSites)
    .set({ languages: ["en", "pt"] })
    .where(eq(tables.brandSites.organizationId, organizationId));

  await signInAs(owner);
  return { organizationId, owner, productId: product.id };
}

const key = () => crypto.randomUUID();

async function add({ organizationId }: Pick<CoursePlace, "organizationId">, part: object) {
  const added = await addCoursePart({ input: { part, requestKey: key() }, organizationId });

  if (added.status !== "published") {
    throw new Error(`Expected a part, got ${JSON.stringify(added)}`);
  }

  return added;
}

/** Writes a lesson as its maker does: two pictures, each with its line. */
async function write(
  { organizationId }: Pick<CoursePlace, "organizationId">,
  { id, says }: { id: string; says: string },
) {
  const opened = await getLessonDraft({ id, organizationId });
  const was = opened.status === "ready" ? opened.lesson.draft : null;

  if (!was) {
    throw new Error("Expected a lesson to write");
  }

  const pictureIds = await attachShots(organizationId, 2);

  const draft = {
    ...was,
    action: { label: "Open Invoices", url: "https://example.com/invoices" },
    screens: pictureIds.map((pictureId) => ({
      alt: "",
      frame: null,
      id: key(),
      link: null,
      pictureId,
      ring: null,
      text: says,
      type: "picture" as const,
      video: null,
    })),
  };

  const saved = await saveLessonDraft({ input: { draft, id, was }, organizationId });

  if (saved.status !== "saved") {
    throw new Error(`Expected a draft, got ${saved.status}`);
  }
}

const toPress = (course: BrandCourseDetail, requestKey = key()) => ({
  courseId: course.id,
  drafts: Object.fromEntries(
    listLessons(course).flatMap(({ id, state }) => (state.savedAt ? [[id, state.savedAt]] : [])),
  ),
  lessonIds: listLessons(course).map(({ id }) => id),
  requestKey,
});

async function press(place: CoursePlace) {
  return publishCourse({
    input: toPress(await readCourse(place)),
    organizationId: place.organizationId,
  });
}

/** Two chapters: one new lesson and one the page had, then one new lesson. */
async function outlined() {
  const theirs = await company();
  const { organizationId, productId } = theirs;
  const alone = await pageCourseFixture({ organizationId, productId, title: "Add a customer" });

  const { courseId = "" } = await add(theirs, {
    kind: "course",
    language: "en",
    productId,
    title: "Get paid on time",
  });

  const place = { courseId, organizationId };
  const [first] = (await readCourse(place)).chapters;
  const chapterId = first?.id ?? "";

  const { lessonId: send = "" } = await add(theirs, {
    chapterId,
    kind: "lesson",
    title: "Send it",
  });

  const picked = alone.lessons[0]?.id ?? "";

  const taken = await publishEdits({
    edits: [
      { id: chapterId, model: "Chapter", setLessons: [send, picked], was: { setLessons: [send] } },
    ],
    organizationId,
  });

  expect(taken).toMatchObject({ status: "published" });

  await add(theirs, { courseId, kind: "chapter", title: "When nobody pays" });
  const [, second] = (await readCourse(place)).chapters;

  const { lessonId: remind = "" } = await add(theirs, {
    chapterId: second?.id ?? "",
    kind: "lesson",
    title: "Remind them",
  });

  return { ...theirs, alone, lessons: { picked, remind, send }, place };
}

async function published() {
  const made = await outlined();
  await write(made, { id: made.lessons.send, says: "It says **Sent**." });
  await write(made, { id: made.lessons.remind, says: "It says **Reminded**." });

  await expect(press(made.place)).resolves.toMatchObject({ status: "published" });

  return made;
}

async function startPortuguese({ courseId, organizationId }: CoursePlace): Promise<CoursePlace> {
  const started = await translateCourse({
    input: { courseId, language: "pt", requestKey: key() },
    organizationId,
  });

  return { courseId: "courseId" in started ? (started.courseId ?? "") : "", organizationId };
}

/** As anyone who has the lesson's id reads it. */
const open = (lessonId: string) => getPlayableLibraryLesson({ lessonId });

const listTitles = async (organizationId: string, language = "en") =>
  (await listCompanyCourses({ language, organizationId })).map(({ title }) => title);

describe("a course on the page, made by hand", () => {
  it("is nowhere until it's published, and then it's there whole", async () => {
    const { lessons, organizationId, place } = await outlined();
    const { courseId } = place;

    await expect(listPageLessons({ organizationId })).resolves.toMatchObject({
      courses: [{ id: courseId, isLive: false, lessons: 3 }],
      drafts: [],
      lessons: [{ id: lessons.picked }],
    });

    await write(place, { id: lessons.send, says: "It says **Sent**." });

    await expect(press(place)).resolves.toStrictEqual({
      lessonId: lessons.remind,
      status: "notReady",
    });

    const slug = (await readCourse(place)).onPage?.address.split("/").at(-1) ?? "";
    const find = () => findCompanyCourse({ language: "en", organizationId, slug });

    await expect(listTitles(organizationId)).resolves.toStrictEqual(["Add a customer"]);
    await expect(find()).resolves.toBeNull();

    await expect(findLessonEmbed({ lessonId: lessons.send, organizationId })).resolves.toBeNull();

    await write(place, { id: lessons.remind, says: "It says **Reminded**." });

    await expect(press(place)).resolves.toMatchObject({ status: "published" });

    await expect(find()).resolves.toMatchObject({
      course: {
        chapters: [
          { lessons: [{ id: lessons.send }, { id: lessons.picked }], title: "Get paid on time" },
          { lessons: [{ id: lessons.remind }], title: "When nobody pays" },
        ],
        line: null,
      },
    });

    // The one the page had is still there by itself.
    await expect(listTitles(organizationId)).resolves.toStrictEqual([
      "Add a customer",
      "Get paid on time",
    ]);

    await expect(
      getCompanyLesson({ courseSlug: slug, language: "en", lessonSlug: "send-it", organizationId }),
    ).resolves.toMatchObject({ next: { title: "Add a customer" } });

    expect(listLessons(await readCourse(place)).map(({ state }) => state.status)).toStrictEqual([
      "live",
      "live",
      "live",
    ]);

    await expect(db.$count(tables.brandLessonDrafts)).resolves.toBeTypeOf("number");

    await expect(
      db.query.brandLessonDrafts.findMany({ where: { organizationId } }),
    ).resolves.toStrictEqual([]);
  });

  it("goes live once when two people press at once, and never with what one of them hasn't seen", async () => {
    const { lessons, organizationId, place, productId } = await outlined();
    await write(place, { id: lessons.send, says: "It says **Sent**." });
    await write(place, { id: lessons.remind, says: "It says **Reminded**." });
    const seen = await readCourse(place);
    await write(place, { id: lessons.remind, says: "It says **Asked again**." });

    await expect(publishCourse({ input: toPress(seen), organizationId })).resolves.toStrictEqual({
      status: "changed",
    });

    // A colleague puts in a lesson the page hides, which only a press that saw it there can show.
    const before = await readCourse(place);
    const [first] = before.chapters;
    const ids = first?.lessons.map(({ id }) => id) ?? [];
    const off = { hiddenAt: new Date(), organizationId, productId, title: "Not for now" };
    const hidden = (await pageCourseFixture(off)).lessons[0]?.id ?? "";

    await publishEdits({
      edits: [
        { id: first?.id, model: "Chapter", setLessons: [...ids, hidden], was: { setLessons: ids } },
      ],
      organizationId,
    });

    await expect(publishCourse({ input: toPress(before), organizationId })).resolves.toStrictEqual({
      status: "changed",
    });

    await expect(open(hidden)).resolves.not.toBeNull();

    const now = await readCourse(place);

    const answers = await Promise.all([
      publishCourse({ input: toPress(now), organizationId }),
      publishCourse({ input: toPress(now), organizationId }),
    ]);

    expect(answers.some(({ status }) => status === "published")).toBe(true);

    await expect(press(place)).resolves.toMatchObject({ status: "published" });
    await expect(listTitles(organizationId)).resolves.toContain("Get paid on time");
  });

  it("comes off the page with its undo, and hides and comes back without its other lessons", async () => {
    const theirs = await outlined();
    const { lessons, organizationId, place } = theirs;
    await write(place, { id: lessons.send, says: "It says **Sent**." });
    await write(place, { id: lessons.remind, says: "It says **Reminded**." });
    const answer = await press(place);

    await undoBrandChanges({
      input: { batchId: "batchId" in answer ? answer.batchId : "" },
      organizationId,
    });

    await expect(listTitles(organizationId)).resolves.toStrictEqual(["Add a customer"]);

    // Its lessons are written, and still only the team's.
    await signInAs(await userFixture());

    await expect(open(lessons.send)).resolves.toBeNull();
    await expect(open(lessons.picked)).resolves.not.toBeNull();

    await signInAs(theirs.owner);

    await expect(open(lessons.send)).resolves.not.toBeNull();

    // Its words stay, so the next press has nothing left to write.
    await expect(press(place)).resolves.toMatchObject({ status: "published" });

    const change = (op: object) =>
      publishBrandChanges({
        input: { fixes: [{ changes: [{ id: place.courseId, model: "AcademyCourse", ...op }] }] },
        organizationId,
      });

    await change({ hide: true });

    await expect(listTitles(organizationId)).resolves.toStrictEqual(["Add a customer"]);

    await change({ show: true });

    await expect(listTitles(organizationId)).resolves.toStrictEqual([
      "Add a customer",
      "Get paid on time",
    ]);
  });

  it("changes order live, and shows a new lesson once it's published", async () => {
    const { lessons, organizationId, place } = await published();
    const { chapters, id } = await readCourse(place);
    const [first, second] = chapters.map((chapter) => chapter.id);

    const outline = [
      { chapterId: first, lessonIds: [lessons.send, lessons.picked] },
      { chapterId: second, lessonIds: [lessons.remind] },
    ];

    const moved = [
      { chapterId: second, lessonIds: [lessons.picked, lessons.remind] },
      { chapterId: first, lessonIds: [lessons.send] },
    ];

    const move = (setOutline: object[], was: object[]) =>
      publishEdits({
        edits: [{ id, model: "Course", setOutline, was: { setOutline: was } }],
        organizationId,
      });

    await expect(move(moved, outline)).resolves.toMatchObject({ status: "published" });
    await expect(move(outline, outline)).resolves.toStrictEqual({ status: "changed" });

    await expect(
      move([{ chapterId: first, lessonIds: [lessons.send] }], moved),
    ).resolves.toMatchObject({ status: "invalid" });

    const readOrder = async () => {
      const courses = await listCompanyCourses({ language: "en", organizationId });

      return courses
        .find((course) => course.id === id)
        ?.chapters.map((chapter) => chapter.lessons.map((lesson) => lesson.id));
    };

    await expect(readOrder()).resolves.toStrictEqual([
      [lessons.picked, lessons.remind],
      [lessons.send],
    ]);

    const { lessonId = "" } = await add(place, {
      chapterId: first,
      kind: "lesson",
      title: "Again",
    });

    await expect(readOrder()).resolves.toStrictEqual([
      [lessons.picked, lessons.remind],
      [lessons.send],
    ]);

    await write(place, { id: lessonId, says: "It says **Again**." });

    expect(listLessons(await readCourse(place)).at(-1)).toMatchObject({
      id: lessonId,
      state: { status: "draft" },
    });
  });

  it("takes in the page's lessons in its language alone, each once", async () => {
    const { organizationId, place, productId } = await outlined();
    const free = await pageCourseFixture({ organizationId, productId, title: "Export a year" });
    await pageCourseFixture({ language: "pt", organizationId, productId, title: "Em português" });

    await expect(listLessonsToAdd(place)).resolves.toMatchObject({
      lessons: [{ id: free.lessons[0]?.id, title: "Export a year" }],
    });
  });

  it("is in another language once all of it is, and follows the first one's order", async () => {
    const { lessons, organizationId, place } = await published();
    const needs = "You need a free account.";

    await publishEdits({
      edits: [{ id: place.courseId, model: "AcademyCourse", set: { needs }, was: { needs: null } }],
      organizationId,
    });

    const inPortuguese = await startPortuguese(place);
    const { courseId } = inPortuguese;
    const outline = await readCourse(inPortuguese);

    expect(listLessons(outline).map(({ originalId }) => originalId)).toStrictEqual([
      lessons.send,
      lessons.picked,
      lessons.remind,
    ]);

    await expect(listTitles(organizationId, "pt")).resolves.toContain("Get paid on time");

    await publishEdits({
      edits: [
        {
          id: courseId,
          model: "AcademyCourse",
          set: { needs: "Você precisa de uma conta grátis.", title: "Receba em dia" },
          was: { needs, title: "Get paid on time" },
        },
      ],
      organizationId,
    });

    const said = listLessons(outline);

    for (const { id } of said.slice(1)) {
      // oxlint-disable-next-line no-await-in-loop -- One person writes them one after another.
      await write(place, { id, says: "Diz **Pronto**." });
    }

    await expect(press(inPortuguese)).resolves.toStrictEqual({
      lessonId: said[0]?.id,
      status: "notReady",
    });

    await write(place, { id: said[0]?.id ?? "", says: "Diz **Enviado**." });

    await expect(press(inPortuguese)).resolves.toMatchObject({ status: "published" });

    await expect(listCompanyCourses({ language: "pt", organizationId })).resolves.toContainEqual(
      expect.objectContaining({
        needs: "Você precisa de uma conta grátis.",
        title: "Receba em dia",
      }),
    );

    await expect(listCompanyCourses({ language: "en", organizationId })).resolves.toContainEqual(
      expect.objectContaining({ needs, title: "Get paid on time" }),
    );

    const { chapters } = await readCourse(place);

    const now = chapters.map(({ id, lessons: rows }) => ({
      chapterId: id,
      lessonIds: rows.map((row) => row.id),
    }));

    await publishEdits({
      edits: [
        {
          id: place.courseId,
          model: "Course",
          setOutline: now.toReversed(),
          was: { setOutline: now },
        },
      ],
      organizationId,
    });

    const courses = await listCompanyCourses({ language: "pt", organizationId });
    const course = courses.find(({ title }) => title === "Receba em dia");

    // Nobody had its address before it went live, so it's made from the name it went live with.
    expect(course?.slug).toBe("receba-em-dia-pt");

    expect(
      course?.chapters.flatMap((chapter) => chapter.lessons.map(({ id }) => id)),
    ).toStrictEqual([said[2]?.id, said[0]?.id, said[1]?.id]);
  });

  it("can be published in another language after the first one lost a lesson", async () => {
    const { lessons, organizationId, place } = await published();

    const inPortuguese = await startPortuguese(place);

    await expect(
      publishBrandChanges({
        input: { fixes: [{ changes: [{ archive: true, id: lessons.send, model: "Lesson" }] }] },
        organizationId,
      }),
    ).resolves.toMatchObject({ status: "published" });

    const left = listLessons(await readCourse(inPortuguese));

    expect(left.map(({ originalId }) => originalId)).toStrictEqual([
      lessons.picked,
      lessons.remind,
    ]);

    for (const { id } of left) {
      // oxlint-disable-next-line no-await-in-loop -- One person writes them one after another.
      await write(place, { id, says: "Diz **Pronto**." });
    }

    await expect(press(inPortuguese)).resolves.toMatchObject({ status: "published" });
  });

  it("keeps two lessons people can open, whatever waits to be written", async () => {
    const { lessons, organizationId, place } = await published();
    const [first] = (await readCourse(place)).chapters;
    await add(place, { chapterId: first?.id, kind: "lesson", title: "Not written yet" });

    const remove = (id: string) =>
      publishBrandChanges({
        input: { fixes: [{ changes: [{ archive: true, id, model: "Lesson" }] }] },
        organizationId,
      });

    await expect(remove(lessons.send)).resolves.toMatchObject({ status: "published" });
    await expect(remove(lessons.remind)).resolves.toMatchObject({ status: "invalid" });
  });

  it("names its first chapter once, whoever adds the second one", async () => {
    const theirs = await company();
    const { organizationId, productId } = theirs;
    const title = "Get paid on time";

    const { courseId = "" } = await add(theirs, {
      kind: "course",
      language: "en",
      productId,
      title,
    });

    const [first] = (await readCourse({ courseId, organizationId })).chapters;

    const addSecond = (named: string) =>
      addCoursePart({
        input: {
          part: {
            courseId,
            first: { id: first?.id, title: named, was: title },
            kind: "chapter",
            title: "When nobody pays",
          },
          requestKey: key(),
        },
        organizationId,
      });

    await expect(addSecond("Send it")).resolves.toMatchObject({ status: "published" });
    await expect(addSecond("Before you send")).resolves.toStrictEqual({ status: "changed" });

    const { chapters } = await readCourse({ courseId, organizationId });

    expect(chapters.map((chapter) => chapter.title)).toStrictEqual(["Send it", "When nobody pays"]);
  });
});
