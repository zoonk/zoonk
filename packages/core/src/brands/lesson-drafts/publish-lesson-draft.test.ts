import { put } from "@vercel/blob";
import { type Product, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { productFixture } from "@zoonk/testing/fixtures/products";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { isJsonObject } from "@zoonk/utils/json";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { companyWorld } from "../../_test-utils/company-world";
import { mockSession } from "../../_test-utils/mock-session";
import { attachShots, storedFiles } from "../attachments/_test-utils/attachment-files";
import { undoBrandChanges } from "../changes/publish-brand-changes";
import { saveAskedDraft } from "../draft-asks/_utils/save-asked-draft";
import { askForDraft } from "../draft-asks/ask-for-draft";
import { listOpenLanguages } from "../draft-asks/get-draft-asks";
import { countLessonVisit } from "../lessons/count-lesson-visit";
import { getCompanyLesson } from "../lessons/get-company-lesson";
import { NUMBERS_DAYS, countLessonNumbers } from "../numbers/_utils/lesson-numbers";
import { type LessonDraft } from "./draft-contract";
import { dropLessonDraft } from "./drop-lesson-draft";
import { getLessonDraft } from "./get-lesson-draft";
import { listPageLessons } from "./list-page-lessons";
import { publishLessonDraft } from "./publish-lesson-draft";
import { saveLessonDraft } from "./save-lesson-draft";
import { startLessonDraft } from "./start-lesson-draft";

vi.mock("@vercel/blob");

function toDraft(product: Pick<Product, "id">, pictureIds: readonly string[]): LessonDraft {
  return {
    action: { label: "Open Invoices", url: "example.com/invoices" },
    cover: "picture",
    kind: "howTo",
    language: "en",
    problemId: null,
    productId: product.id,
    screens: pictureIds.map((pictureId, index) => ({
      alt: "",
      frame: index === 0 ? { height: 0.5, width: 0.5, x: 0.5, y: 0.25 } : null,
      id: crypto.randomUUID(),
      link: null,
      pictureId,
      ring: index === 0 ? { height: 0.1, width: 0.1, x: 0.75, y: 0.5 } : null,
      text: `Press **Send**, ${String(index + 1)}.`,
      type: "picture",
      video: null,
    })),
    title: "Send an invoice",
  };
}

type MakerOf = Pick<Awaited<ReturnType<typeof companyWorld>>, "organizationId" | "owner">;

/** One of every screen a lesson can hold, as someone at the company makes them. */
function withEveryScreen(draft: LessonDraft, pictureIds: readonly string[]): LessonDraft {
  const [first, last] = draft.screens;
  const [wait, call] = [crypto.randomUUID(), crypto.randomUUID()];

  if (first?.type !== "picture" || last?.type !== "picture") {
    throw new Error("Expected two pictures");
  }

  return {
    ...draft,
    action: { label: "", url: "" },
    screens: [
      {
        ...first,
        frame: null,
        link: { label: "Open your keys", url: "example.com/keys" },
        name: "Get your keys",
        ring: null,
        video: { url: "https://www.youtube-nocookie.com/embed/ZAZWk07AHKc?autoplay=1&rel=0" },
      },
      {
        blocks: [
          {
            code: 'const invoice = await create({\n  to: "rosa@garden.example",\n});',
            id: "0",
            language: "ts",
            marked: [{ from: 2, to: 2 }],
            name: "src/send.ts",
            type: "file",
          },
          { commands: "npx tsx src/send.ts", id: "1", output: "Sent", type: "terminal" },
          // A command and what it prints are two blocks of the text.
          { code: "Thank Rosa.", id: "3", language: "", marked: [], name: "", type: "file" },
        ],
        fixes: [{ fix: "Copy it again | whole", id: "0", says: "`Wrong key`" }],
        id: crypto.randomUUID(),
        link: { label: "Open the docs", url: "example.com/docs" },
        name: "Say who pays",
        text: "Say **who pays**.",
        type: "code",
        why: "The day it's due comes by itself.",
      },
      {
        blocks: [
          { code: "7", id: "0", language: "text", marked: [], name: "Remind after", type: "file" },
        ],
        fixes: [],
        id: crypto.randomUUID(),
        link: { label: "Open your app", url: "localhost:3000" },
        text: "In **Settings**, say how many days to wait.",
        type: "code",
        why: "",
      },
      {
        cases: [wait, wait, call, call].map((groupId, index) => ({
          groupId,
          id: crypto.randomUUID(),
          text: `Late ${String(index)} times`,
          why: "Most people only forgot.",
        })),
        groups: [
          { id: wait, name: "Wait" },
          { id: call, name: "Call" },
        ],
        id: crypto.randomUUID(),
        question: "What does each late invoice need?",
        reveal: "The third is a habit.",
        type: "sort",
      },
      {
        bars: [
          { id: "0", name: "Same day", value: "9 days" },
          { id: "1", name: "A month later", value: "31 days" },
        ],
        id: crypto.randomUUID(),
        name: "Same day pays sooner",
        source: "Our customers, 2026",
        text: "Send it the same day.",
        type: "bars",
      },
      {
        id: crypto.randomUUID(),
        name: "Two ways",
        others: [{ goodFor: "It's free", id: "0", name: "A spreadsheet", stopsAt: "It's silent" }],
        ours: { goodFor: "Reminds them", name: "Invoices", stopsAt: "Can't make them pay" },
        text: "Two ways to get paid",
        type: "compare",
      },
      { ...last, frame: null, pictureId: pictureIds[1] ?? null, ring: null },
    ],
  };
}

async function madeLesson(maker?: MakerOf) {
  const { organizationId, owner } = maker ?? (await companyWorld());
  await signInAs(owner);

  const product = await productFixture({ organizationId });
  const pictureIds = await attachShots(organizationId, 2);
  const id = crypto.randomUUID();
  const draft = toDraft(product, pictureIds);
  await startLessonDraft({ input: { draft, id }, organizationId });
  return { draft, id, organizationId, pictureIds };
}

type Place = { draft: LessonDraft; id: string; organizationId: string };

const press = ({ draft, id, organizationId }: Place) =>
  publishLessonDraft({ input: { draft, id }, organizationId });

async function published(made: Place) {
  const answer = await press(made);

  if (answer.status !== "published" || !("batchId" in answer) || !answer.lessonId) {
    throw new Error(`Expected a lesson, got ${JSON.stringify(answer)}`);
  }

  return { batchId: answer.batchId, lessonId: answer.lessonId };
}

async function readDraft(place: { id: string; organizationId: string }): Promise<LessonDraft> {
  const answer = await getLessonDraft(place);

  if (answer.status !== "ready" || !answer.lesson.draft) {
    throw new Error("Expected a lesson someone can edit");
  }

  return answer.lesson.draft;
}

/** A lesson on the page, and what its editor opens with. */
async function liveLesson() {
  const made = await madeLesson();
  const { organizationId } = made;
  const { lessonId } = await published(made);
  const live = await readDraft({ id: lessonId, organizationId });
  return { lessonId, live, organizationId };
}

const ringed = (x: number) => ({ height: 0.1, width: 0.2, x, y: 0.5 });

function withWhich(draft: LessonDraft, pictureIds: readonly string[]): LessonDraft {
  const [first, ...rest] = draft.screens;

  const which: LessonDraft["screens"][number] = {
    id: crypto.randomUUID(),
    options: pictureIds.map((pictureId, index) => ({
      alt: "",
      id: crypto.randomUUID(),
      isCorrect: index === 0,
      pictureId,
      text: index === 0 ? "With a day on it" : "Without one",
    })),
    question: "Which gets paid sooner?",
    reveal: "Without a day, it waits.",
    type: "which",
  };

  return { ...draft, screens: [...(first ? [first] : []), which, ...rest] };
}

describe(publishLessonDraft, () => {
  it("puts the lesson on the page once, and never what was cropped out of a picture", async () => {
    const made = await madeLesson();
    const { id, organizationId, pictureIds } = made;

    const [one, other] = await Promise.all([press(made), press(made)]);
    const lessonId = [one, other].flatMap((answer) => answer.lessonId ?? [])[0] ?? "";

    await expect(listPageLessons({ organizationId })).resolves.toMatchObject({
      drafts: [],
      lessons: expect.arrayContaining([
        expect.objectContaining({ id: lessonId, title: "Send an invoice" }),
      ]),
    });

    await expect(getLessonDraft({ id, organizationId })).resolves.toStrictEqual({
      status: "notFound",
    });

    const [screen] = await db.query.steps.findMany({
      orderBy: { position: "asc" },
      where: { lessonId },
      with: { mediaAsset: true },
    });

    const asset = foundRow(screen?.mediaAsset);

    expect(asset).toMatchObject({ height: 400, width: 500 });

    expect(screen?.content).toMatchObject({ ring: { height: 0.2, width: 0.2, x: 0.5, y: 0.5 } });

    expect(screen?.content).not.toHaveProperty("frame");

    await expect(
      db.query.mediaAssets.findFirst({ where: { id: { in: pictureIds.slice(0, 1) } } }),
    ).resolves.toBeUndefined();

    const shown = storedFiles().get(asset.url);

    await expect(sharp(shown?.bytes).metadata()).resolves.toMatchObject({
      height: 400,
      width: 500,
    });
  });

  it("changes only what someone changed, keeps who got to each screen, and an undo brings the old words back", async () => {
    const maker = await companyWorld();
    const made = await madeLesson(maker);
    const { organizationId } = made;
    const { lessonId } = await published(made);
    const live = await readDraft({ id: lessonId, organizationId });

    const readReached = async () => {
      const [found] = await countLessonNumbers({
        days: NUMBERS_DAYS,
        lessonId,
        now: new Date(),
        organizationId,
      });

      return found?.screens.map(({ reached }) => reached);
    };

    const seen = await db.query.steps.findFirst({
      orderBy: { position: "asc" },
      where: { lessonId, retiredAt: { isNull: true } },
    });

    const visit = async () => {
      mockSession(null);

      await countLessonVisit({
        brandSlug: maker.organization.slug,
        input: { reached: [foundRow(seen).id] },
        lessonId,
      });

      await signInAs(maker.owner);
    };

    await visit();

    const draft: LessonDraft = {
      ...live,
      cover: "receipt",
      screens: live.screens.map((screen, index) =>
        index === 0 && screen.type === "picture"
          ? { ...screen, text: "Press **Send** now." }
          : screen,
      ),
      title: "Send your first invoice",
    };

    await saveLessonDraft({ input: { draft, id: lessonId, was: live }, organizationId });
    const { batchId } = await published({ draft, id: lessonId, organizationId });

    // Someone had it open since before the edit, whose old screens the cleanup deletes in a week.
    await visit();

    await db
      .delete(tables.steps)
      .where(matching.steps({ lessonId, retiredAt: { isNotNull: true } }));

    await expect(readReached()).resolves.toStrictEqual([2, 0]);

    await expect(readDraft({ id: lessonId, organizationId })).resolves.toStrictEqual(draft);

    await undoBrandChanges({ input: { batchId }, organizationId });

    await expect(readDraft({ id: lessonId, organizationId })).resolves.toStrictEqual(live);
  });

  it("has nothing left to publish once a draft says what's live, however it was typed", async () => {
    const { lessonId, live, organizationId } = await liveLesson();
    const draft: LessonDraft = { ...live, title: `${live.title} ` };

    await saveLessonDraft({ input: { draft, id: lessonId, was: live }, organizationId });

    await expect(press({ draft, id: lessonId, organizationId })).resolves.toStrictEqual({
      lessonId,
      status: "published",
    });

    await expect(readDraft({ id: lessonId, organizationId })).resolves.toStrictEqual(live);
  });

  it("publishes a lesson our AI put in another language as the same lesson, without a plan too", async () => {
    const { organization, owner } = await brandSiteFixture({
      site: { languages: ["en", "pt", "es"] },
    });

    const made = await madeLesson({ organizationId: organization.id, owner });
    const { draft, organizationId } = made;
    const { lessonId } = await published(made);

    const askId = crypto.randomUUID();

    await expect(
      askForDraft({
        input: { id: askId, input: { kind: "language", language: "pt", lessonId } },
        organizationId,
      }),
    ).resolves.toStrictEqual({ status: "asked" });

    await expect(
      askForDraft({
        input: { id: crypto.randomUUID(), input: { kind: "language", language: "pt", lessonId } },
        organizationId,
      }),
    ).resolves.toStrictEqual({ status: "invalid" });

    await expect(listOpenLanguages({ lessonId, organizationId })).resolves.toStrictEqual(["es"]);

    const live = await readDraft({ id: lessonId, organizationId });

    await saveAskedDraft({
      askId,
      draft: { ...live, language: "pt", productId: draft.productId, title: "Mandar uma fatura" },
    });

    const place = { id: askId, organizationId };

    // Deleted and brought back, it's still the same lesson in another language.
    const dropped = await dropLessonDraft(place);

    await expect(
      startLessonDraft({
        input: { draft: "draft" in dropped ? dropped.draft : null, id: askId },
        organizationId,
      }),
    ).resolves.toStrictEqual({ status: "started" });

    const was = await readDraft(place);
    const said = { ...was, title: "Enviar uma fatura" };

    await expect(
      saveLessonDraft({ input: { draft: said, id: place.id, was }, organizationId }),
    ).resolves.toMatchObject({ status: "saved" });

    await expect(getLessonDraft(place)).resolves.toMatchObject({ lesson: { isTranslation: true } });

    const translated = await published({ ...place, draft: said });

    const places = await db.query.academyCourses.findMany({
      orderBy: { language: "asc" },
      where: { course: { organizationId } },
    });

    expect(places).toMatchObject([
      { kind: "howTo", language: "en", originalId: null },
      { kind: null, language: "pt", originalId: places[0]?.courseId, position: 1 },
    ]);

    await expect(readDraft({ id: translated.lessonId, organizationId })).resolves.toMatchObject({
      kind: "howTo",
      language: "pt",
      title: "Enviar uma fatura",
    });

    await expect(listOpenLanguages({ lessonId, organizationId })).resolves.toStrictEqual(["es"]);

    await subscriptionFixture({ plan: "brand", referenceId: organizationId });

    const askInSpanish = (from: string) =>
      askForDraft({
        input: {
          id: crypto.randomUUID(),
          input: { kind: "language", language: "es", lessonId: from },
        },
        organizationId,
      });

    // It's one lesson in Spanish, whichever of its languages it's asked from.
    await expect(askInSpanish(lessonId)).resolves.toStrictEqual({ status: "asked" });
    await expect(askInSpanish(translated.lessonId)).resolves.toStrictEqual({ status: "invalid" });
  });

  it("puts two pictures to tell apart on the page, and reads them back as they were", async () => {
    const made = await madeLesson();
    const { id, organizationId } = made;
    const draft = withWhich(made.draft, await attachShots(organizationId, 2));

    await saveLessonDraft({ input: { draft, id, was: made.draft }, organizationId });
    const { lessonId } = await published({ ...made, draft });
    const live = await readDraft({ id: lessonId, organizationId });

    expect(live.screens[1]).toStrictEqual(draft.screens[1]);
  });

  it("puts every kind of screen on the page, plays them to a visitor, and reads them back as they were", async () => {
    const { draft, id, organizationId, pictureIds } = await madeLesson();
    const every = withEveryScreen(draft, pictureIds);
    await saveLessonDraft({ input: { draft: every, id, was: draft }, organizationId });
    const { lessonId } = await published({ draft: every, id, organizationId });

    await expect(readDraft({ id: lessonId, organizationId })).resolves.toStrictEqual(every);

    const lesson = foundRow(
      await db.query.lessons.findFirst({
        where: { id: lessonId },
        with: { homeChapter: { with: { homeCourse: true } } },
      }),
    );

    const opened = await getCompanyLesson({
      courseSlug: lesson.homeChapter?.homeCourse?.slug ?? "",
      language: "en",
      lessonSlug: null,
      organizationId,
    });

    expect(opened?.lesson.steps.map(({ kind }) => kind)).toStrictEqual([
      "explanation",
      "explanation",
      "explanation",
      "activity",
      "explanation",
      "explanation",
      "explanation",
    ]);

    // Nobody practices or reviews what a visitor sorted.
    await expect(
      db.query.items.findMany({ where: { skill: { lessons: { lessonId } } } }),
    ).resolves.toStrictEqual([]);
  });

  it("never publishes what a colleague wrote before the person who pressed saw it, or half a lesson", async () => {
    const made = await madeLesson();
    const { draft: was, id, organizationId } = made;
    const draft = { ...was, title: " " };

    await saveLessonDraft({ input: { draft, id, was }, organizationId });

    await expect(press(made)).resolves.toStrictEqual({ status: "changed" });
    await expect(press({ ...made, draft })).resolves.toStrictEqual({ status: "invalid" });
    await expect(readDraft(made)).resolves.toMatchObject({ title: " " });
  });

  it("never puts a lesson on the page twice when a colleague writes in it on its way there", async () => {
    const made = await madeLesson();
    const { draft: was, id, organizationId } = made;
    const draft = { ...was, title: "Send your first invoice" };
    const store = foundRow(vi.mocked(put).getMockImplementation());

    // Its first picture is cropped, which stores another one: that's when they save.
    vi.mocked(put).mockImplementationOnce(async (...file) => {
      await saveLessonDraft({ input: { draft, id, was }, organizationId });
      return store(...file);
    });

    await expect(press(made)).resolves.toMatchObject({ status: "changed" });

    const { lessonId } = await published({ ...made, draft });

    await expect(
      db.query.lessons.findMany({
        columns: { id: true },
        where: { organizationId, title: { in: [was.title, draft.title] } },
      }),
    ).resolves.toStrictEqual([{ id: lessonId }]);
  });

  it("says so when the live lesson changed under the same words", async () => {
    const { lessonId, live, organizationId } = await liveLesson();
    const draft = { ...live, title: "Mine" };

    await saveLessonDraft({ input: { draft, id: lessonId, was: live }, organizationId });
    await db.update(tables.lessons).set({ title: "Theirs" }).where(eq(tables.lessons.id, lessonId));

    await expect(press({ draft, id: lessonId, organizationId })).resolves.toStrictEqual({
      status: "changed",
    });
  });

  it("says so when the live lesson has another ring on the picture someone ringed too", async () => {
    const { lessonId, live, organizationId } = await liveLesson();

    const draft: LessonDraft = {
      ...live,
      screens: live.screens.map((screen, index) =>
        index === 0 && screen.type === "picture" ? { ...screen, ring: ringed(0.1) } : screen,
      ),
    };

    await saveLessonDraft({ input: { draft, id: lessonId, was: live }, organizationId });

    const screen = await db.query.steps.findFirst({
      orderBy: { position: "asc" },
      where: { lessonId, retiredAt: { isNull: true } },
    });

    const { content, id } = foundRow(screen);

    await db
      .update(tables.steps)
      .set({ content: { ...(isJsonObject(content) && content), ring: ringed(0.7) } })
      .where(eq(tables.steps.id, id));

    await expect(press({ draft, id: lessonId, organizationId })).resolves.toStrictEqual({
      status: "changed",
    });

    await expect(published({ draft, id: lessonId, organizationId })).resolves.toMatchObject({
      lessonId,
    });
  });
});
