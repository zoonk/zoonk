import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture, mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import {
  numberedCheckContent,
  pictureCheckContent,
} from "@zoonk/testing/fixtures/playable-step-contents";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it } from "vitest";
import { mockGuestSession, mockSession } from "../_test-utils/mock-session";
import { publishStagedLessonVersion } from "../library/lessons/_utils/save-lesson-content";
import { getLessonPictures } from "./get-lesson-pictures";
import { getPlayableLibraryLesson } from "./get-playable-library-lesson";

const picture = { alt: "Otávio stands next to a blue bike.", prompt: "Otávio next to a bike" };

const check = {
  basis: null,
  image: picture,
  options: [
    {
      id: "a",
      isCorrect: true,
      reason: "You see him standing.",
      text: "Otávio stands by the bike",
    },
    { id: "b", isCorrect: false, reason: "He isn't riding it.", text: "Otávio rides the bike" },
  ],
  question: "Which caption fits the picture?",
};

async function lessonWithPendingPicture() {
  const { lesson, steps } = await playableLessonFixture({
    steps: [{ content: check, kind: "check" }],
  });

  return { lesson, step: steps[0] };
}

describe(getLessonPictures, () => {
  beforeEach(() => {
    mockSession(randomUUID());
  });

  it("marks a question's picture pending until it's drawn, then hands it over fresh", async () => {
    const { lesson, step } = await lessonWithPendingPicture();
    const played = await getPlayableLibraryLesson({ lessonId: lesson.id });

    expect(played?.status === "ready" && played.lesson.steps[0]).toMatchObject({
      image: null,
      imagePending: true,
    });

    await expect(getLessonPictures({ lessonId: lesson.id })).resolves.toStrictEqual([]);

    const asset = await mediaAssetFixture({ height: 1024, width: 1536 });

    await db
      .update(tables.steps)
      .set({ mediaAssetId: asset.id })
      .where(eq(tables.steps.id, foundRow(step).id));

    await expect(getLessonPictures({ lessonId: lesson.id })).resolves.toStrictEqual([
      {
        image: { alt: picture.alt, height: 1024, id: asset.id, url: asset.url, width: 1536 },
        stepId: step?.id,
      },
    ]);
  });

  it("never hands over a staged fix's pictures, and keeps a replaced version's for a lesson already open", async () => {
    const { lesson, steps } = await playableLessonFixture({
      steps: [{ content: check, kind: "check" }],
    });

    const opened = steps[0]?.id ?? "";
    const [current, fixed] = await Promise.all([mediaAssetFixture(), mediaAssetFixture()]);

    await db
      .update(tables.steps)
      .set({ mediaAssetId: current.id })
      .where(eq(tables.steps.id, opened));

    const staged = await libraryStepFixture({
      content: check,
      kind: "check",
      lessonId: lesson.id,
      mediaAssetId: fixed.id,
      position: 0,
      staged: true,
      version: 2,
    });

    const listStepIds = async (stepIds?: string[]) => {
      const pictures = await getLessonPictures({ lessonId: lesson.id, stepIds });
      return pictures.map((drawn) => drawn.stepId);
    };

    await expect(listStepIds()).resolves.toStrictEqual([opened]);
    await expect(listStepIds([staged.id])).resolves.toStrictEqual([]);

    await publishStagedLessonVersion({ lessonId: lesson.id, version: 2 });

    await expect(listStepIds([opened])).resolves.toStrictEqual([opened]);
  });

  it("stops waiting for a picture of a screen written long ago", async () => {
    const { lesson, steps } = await playableLessonFixture({
      steps: [{ content: check, kind: "check" }],
    });

    await db
      .update(tables.steps)
      .set({ generatedAt: new Date(Date.now() - 3_600_000) })
      .where(eq(tables.steps.id, foundRow(steps[0]).id));

    const played = await getPlayableLibraryLesson({ lessonId: lesson.id });

    expect(played?.status === "ready" && played.lesson.steps[0]).toMatchObject({
      image: null,
      imagePending: false,
    });
  });

  it("gives guests a public lesson's pictures, and a private lesson's only to its owner", async () => {
    const [owner, asset] = await Promise.all([userFixture(), mediaAssetFixture()]);

    const [publicLesson, privateLesson] = await Promise.all([
      libraryLessonFixture(),
      libraryLessonFixture({ ownerId: owner.id, visibility: "private" }),
    ]);

    await Promise.all(
      [publicLesson, privateLesson].map((lesson) =>
        libraryStepFixture({
          content: check,
          kind: "check",
          lessonId: lesson.id,
          mediaAssetId: asset.id,
        }),
      ),
    );

    mockGuestSession(randomUUID());

    await expect(getLessonPictures({ lessonId: publicLesson.id })).resolves.toHaveLength(1);
    await expect(getLessonPictures({ lessonId: privateLesson.id })).resolves.toStrictEqual([]);

    mockSession(owner.id);

    await expect(getLessonPictures({ lessonId: privateLesson.id })).resolves.toHaveLength(1);
    await expect(getLessonPictures({ lessonId: "not-a-lesson" })).resolves.toStrictEqual([]);
  });

  it("waits on a question's picture options, then hands each over keyed by its option", async () => {
    const { lesson, steps } = await playableLessonFixture({
      steps: [{ content: pictureCheckContent, kind: "check" }],
    });

    const played = await getPlayableLibraryLesson({ lessonId: lesson.id });

    expect(played?.status === "ready" && played.lesson.steps[0]).toMatchObject({
      image: null,
      imagePending: true,
    });

    const stepId = foundRow(steps[0]).id;

    const drawn = await Promise.all(
      pictureCheckContent.options.map(async ({ id, picture: { alt } }) => {
        const { height, id: assetId, url, width } = await mediaAssetFixture();
        return { image: { alt, height, id: assetId, url, width }, optionId: id, stepId };
      }),
    );

    const [first, ...rest] = drawn.map(({ image, optionId }) => ({
      mediaAssetId: image.id,
      optionId,
      stepId,
    }));

    const poll = () => getLessonPictures({ lessonId: lesson.id, stepIds: [stepId] });

    await db.insert(tables.stepOptionPictures).values(foundRow(first));

    await expect(poll()).resolves.toStrictEqual([]);

    const replayed = await getPlayableLibraryLesson({ lessonId: lesson.id });

    expect(replayed?.status === "ready" && replayed.lesson.steps[0]).not.toHaveProperty(
      "optionPictures",
    );

    await db.insert(tables.stepOptionPictures).values(rest);

    await expect(poll()).resolves.toStrictEqual(drawn);
  });

  it("leaves out a question about a numbered picture that never came, and a diagram's key", async () => {
    const explore = {
      fields: activityContentFixtures.labeledDiagram.fields,
      template: "labeledDiagram",
    };

    const { lesson, steps } = await playableLessonFixture({
      steps: [
        { content: numberedCheckContent, kind: "check" },
        { content: { explore, text: "The heart has four chambers." }, kind: "explanation" },
        { content: activityContentFixtures.labeledDiagram, kind: "activity" },
      ],
    });

    const fresh = await getPlayableLibraryLesson({ lessonId: lesson.id });

    expect(fresh?.status === "ready" && fresh.lesson.steps).toHaveLength(3);

    await db
      .update(tables.steps)
      .set({ generatedAt: new Date(Date.now() - 3_600_000) })
      .where(eq(tables.steps.lessonId, lesson.id));

    const played = await getPlayableLibraryLesson({ lessonId: lesson.id });
    const served = played?.status === "ready" ? played.lesson.steps : [];

    expect(served.map((step) => step.id)).toStrictEqual([steps[1]?.id]);
    expect(served[0]).toMatchObject({ content: { text: "The heart has four chambers." } });
    expect(served[0]?.kind === "explanation" && served[0].content.explore).toBeUndefined();
  });
});
