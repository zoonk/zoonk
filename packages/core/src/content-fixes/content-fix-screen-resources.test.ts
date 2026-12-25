import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { libraryStepFixture, mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { languageLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { describe, expect, it, vi } from "vitest";
import { serveStoredFile, storeBlobUploads } from "../_test-utils/blob-uploads";
import { mockClipVoice } from "../audio/_test-utils/clip-voice";
import { CURRENT_STEPS } from "../library/lessons/lesson-versions";
import {
  drawTestImage,
  mockDrawnImages,
  mockImageChecks,
  mockImageScene,
  testScene,
} from "../library/media/_test-utils/image-mocks";
import {
  approve,
  intro,
  proposeFix,
  publishedLesson,
  question,
  revertInAdmin,
  signInApprover,
  signInProposer,
  skilledLanguageLesson,
} from "./_test-utils/content-fix-steps";
import { recordFixClip } from "./_test-utils/mock-fix-voice";
import {
  checkFixPicture,
  drawFixPicture,
  listPendingFixMedia,
  planFixPicture,
  recordFixMedia,
  storeFixPicture,
} from "./prepare-content-fix-media";
import { proposeContentFix } from "./propose-content-fix";

const heart = activityContentFixtures.labeledDiagram;

describe("resources reviewed with a screen list", () => {
  it.each([false, true])(
    "draws a picture for a kept screen (has a picture: %s)",
    async (hasPicture) => {
      const { lesson, reading, check } = await publishedLesson();
      const picture = { alt: "Two apples", prompt: "Two apples on a plate" };

      if (hasPicture) {
        const previous = await mediaAssetFixture({ checkOwedAt: null });

        await db
          .update(tables.steps)
          .set({
            content: { ...intro, image: { alt: "Three pears", prompt: "Three pears on a plate" } },
            mediaAssetId: previous.id,
          })
          .where(eq(tables.steps.id, reading.id));
      }

      await signInProposer();

      const fix = await proposeFix({
        changes: [
          {
            id: lesson.id,
            model: "Lesson",
            setScreens: {
              screens: [
                { content: intro, kind: "explanation" },
                { id: reading.id, picture },
                { id: check.id },
              ],
              version: 1,
            },
          },
        ],
        reason: "Illustrate the explanation.",
      });

      const [need] = await listPendingFixMedia(fix.id);

      expect(need).toMatchObject({ kind: "picture", request: picture.prompt });

      if (!need) {
        throw new Error("Expected a pending picture");
      }

      const asset = await mediaAssetFixture({ checkOwedAt: null });

      await recordFixMedia({
        fixId: fix.id,
        key: need.key,
        result: { key: need.key, kind: "picture", mediaAssetId: asset.id, url: asset.url },
      });

      const { key } = await signInApprover();

      await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
        fix: { status: "applied" },
      });

      await expect(
        db.query.steps.findMany({
          orderBy: { position: "asc" },
          where: { lessonId: lesson.id, ...CURRENT_STEPS },
        }),
      ).resolves.toMatchObject([
        { content: intro },
        { content: { ...intro, image: picture }, mediaAssetId: asset.id, version: 2 },
        { content: { ...question, basis: { ...question.basis, position: 1 } } },
      ]);
    },
  );

  it("draws one picture for every screen that asks for it, and asks to redraw it everywhere", async () => {
    const { lesson, reading, check } = await publishedLesson();
    const previous = await mediaAssetFixture({ checkOwedAt: null });
    const picture = { alt: "Two apples", prompt: "Two apples on a plate" };
    const shown = { ...intro, image: { alt: "Three pears", prompt: "Three pears on a plate" } };

    const [other] = await Promise.all([
      libraryStepFixture({
        content: shown,
        lessonId: lesson.id,
        mediaAssetId: previous.id,
        position: 2,
      }),
      db
        .update(tables.steps)
        .set({ content: shown, mediaAssetId: previous.id })
        .where(eq(tables.steps.id, reading.id))
        .returning()
        .then(foundRow),
    ]);

    const change = (screens: unknown[]) => ({
      changes: [{ id: lesson.id, model: "Lesson", setScreens: { screens, version: 1 } }],
      reason: "Redraw the fruit.",
    });

    await signInProposer();

    await expect(
      proposeContentFix(
        change([{ id: reading.id, picture: shown.image }, { id: check.id }, { id: other.id }]),
        { check: true },
      ),
    ).resolves.toMatchObject({
      message: expect.stringContaining("screens[2]: it shows the same picture as screens[0]"),
      status: "invalid",
    });

    const another = await mediaAssetFixture({ checkOwedAt: null });

    await expect(
      proposeContentFix(
        change([{ id: reading.id }, { id: check.id }, { id: other.id, mediaAssetId: another.id }]),
        { check: true },
      ),
    ).resolves.toMatchObject({
      message: expect.stringContaining("screens[2]: it shows the same picture as screens[0]"),
      status: "invalid",
    });

    const fix = await proposeFix(
      change([
        { id: reading.id, picture },
        { id: check.id },
        { id: other.id, picture },
        { content: intro, kind: "explanation", picture },
      ]),
    );

    const needs = await listPendingFixMedia(fix.id);
    const [need] = needs;

    expect(needs).toHaveLength(1);
    expect(need).toMatchObject({ kind: "picture", request: picture.prompt });

    if (!need) {
      throw new Error("Expected a pending picture");
    }

    const asset = await mediaAssetFixture({ checkOwedAt: null });

    await recordFixMedia({
      fixId: fix.id,
      key: need.key,
      result: { key: need.key, kind: "picture", mediaAssetId: asset.id, url: asset.url },
    });

    const { key } = await signInApprover();

    await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    await expect(
      db.query.steps.findMany({
        columns: { mediaAssetId: true },
        orderBy: { position: "asc" },
        where: { kind: "explanation", lessonId: lesson.id, ...CURRENT_STEPS },
      }),
    ).resolves.toStrictEqual([
      { mediaAssetId: asset.id },
      { mediaAssetId: asset.id },
      { mediaAssetId: asset.id },
    ]);
  });

  it("redraws a picture without bringing it back to a screen staff took it off", async () => {
    const { lesson, reading, check } = await publishedLesson();
    const previous = await mediaAssetFixture({ checkOwedAt: null });
    const shown = { ...intro, image: { alt: "Three pears", prompt: "Three pears on a plate" } };

    const [detached] = await Promise.all([
      libraryStepFixture({
        content: shown,
        lessonId: lesson.id,
        pictureRemovedAt: new Date(),
        position: 2,
      }),
      db
        .update(tables.steps)
        .set({ content: shown, mediaAssetId: previous.id })
        .where(eq(tables.steps.id, reading.id))
        .returning()
        .then(foundRow),
    ]);

    await signInProposer();

    await expect(
      proposeContentFix(
        {
          changes: [
            {
              id: lesson.id,
              model: "Lesson",
              setScreens: {
                screens: [
                  { id: reading.id, picture: shown.image },
                  { id: check.id },
                  { id: detached.id },
                ],
                version: 1,
              },
            },
          ],
          reason: "Redraw the pears.",
        },
        { check: true },
      ),
    ).resolves.not.toMatchObject({ status: "invalid" });
  });

  it.each([
    { content: heart, kind: "activity" },
    {
      content: { ...intro, explore: { fields: heart.fields, template: "labeledDiagram" } },
      kind: "explanation",
    },
  ] as const)("redraws a labeled diagram's picture in its own fields ($kind)", async (diagram) => {
    const { lesson } = await publishedLesson();
    const previous = await mediaAssetFixture({ checkOwedAt: null });
    const picture = { alt: "A heart from the front", prompt: "A human heart seen from the front" };

    const step = await libraryStepFixture({
      content: diagram.content,
      kind: diagram.kind,
      lessonId: lesson.id,
      mediaAssetId: previous.id,
      position: 2,
    });

    const change = (entry: object) => ({
      changes: [
        {
          id: lesson.id,
          model: "Lesson",
          setScreens: { screens: [{ id: step.id, ...entry }], version: 1 },
        },
      ],
      reason: "Redraw the heart.",
    });

    await signInProposer();

    await expect(
      proposeContentFix(change({ picture: { ...picture, parts: ["aorta", "left atrium"] } }), {
        check: true,
      }),
    ).resolves.toMatchObject({
      message: expect.stringContaining("screens[0].picture.parts"),
      status: "invalid",
    });

    const fix = await proposeFix(change({ picture }));
    const [need] = await listPendingFixMedia(fix.id);

    expect(need).toMatchObject({
      kind: "picture",
      numberedParts: heart.fields.parts.map(({ part }) => part),
      request: picture.prompt,
    });

    if (!need) {
      throw new Error("Expected a pending picture");
    }

    const asset = await mediaAssetFixture({ checkOwedAt: null });

    await recordFixMedia({
      fixId: fix.id,
      key: need.key,
      result: { key: need.key, kind: "picture", mediaAssetId: asset.id, url: asset.url },
    });

    const { key } = await signInApprover();

    await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    const redrawn = foundRow(
      await db.query.steps.findFirst({
        where: { lessonId: lesson.id, mediaAssetId: asset.id, ...CURRENT_STEPS },
      }),
    );

    const fields = { ...heart.fields, picture };

    expect(redrawn.content).toStrictEqual(
      diagram.kind === "activity"
        ? { ...heart, fields }
        : { ...intro, explore: { fields, template: "labeledDiagram" } },
    );
  });

  it("refuses a proposal before storing work when its new icons and alphabet clips exceed ten units", async () => {
    const [{ lesson, steps }, proposer] = await Promise.all([
      languageLessonFixture(),
      signInProposer(),
    ]);

    const ideas = Array.from({ length: 9 }, (_, index) => ({
      label: `Greeting ${String(index + 1)}`,
      text: `Practice greeting number ${String(index + 1)}.`,
    }));

    const setScreens = {
      ideas,
      screens: [
        ...steps.map(({ id }) => ({ id })),
        {
          content: {
            audioText: "A",
            audioUrl: null,
            forms: [{ label: "uppercase", symbol: "A" }],
            pronunciation: "ay",
            readingAid: "Like the start of acorn.",
            symbol: "A",
          },
          kind: "alphabet",
        },
      ],
      version: 1,
    };

    const input = {
      changes: [{ id: lesson.id, model: "Lesson", setScreens }],
      reason: "Add greetings and a letter.",
    };

    const atLimit = {
      ...input,
      changes: [
        { id: lesson.id, model: "Lesson", setScreens: { ...setScreens, ideas: ideas.slice(1) } },
      ],
    };

    await expect(proposeContentFix(atLimit, { check: true })).resolves.toMatchObject({
      fixes: [
        {
          media: expect.arrayContaining([
            {
              key: expect.any(String),
              kind: "clip",
              language: "en",
              model: "AlphabetCard",
              text: "A",
            },
          ]),
        },
      ],
      status: "checked",
    });

    await expect(proposeContentFix(input, { check: true })).resolves.toMatchObject({
      message: expect.stringContaining("10 review units"),
      status: "invalid",
    });

    await expect(proposeContentFix(input)).resolves.toMatchObject({ status: "invalid" });

    await expect(
      db.$count(tables.contentFixes, eq(tables.contentFixes.proposerId, proposer.id)),
    ).resolves.toBe(0);
  });

  it("saves a declared sentence with its recording and reviewed orders, and refuses a clip changed after review", async () => {
    const { lesson, steps, sentence } = await skilledLanguageLesson();

    const target = foundRow(
      await db
        .insert(tables.sentences)
        .values({
          audioUrl: "https://audio.test/later.mp3",
          organizationId: sentence.organizationId,
          sentence: "I'll call you later.",
          targetLanguage: "en",
        })
        .returning(),
    );

    const setScreens = {
      screens: [...steps.map(({ id }) => ({ id })), { kind: "reading", sentence: "later" }],
      sentences: [
        { id: sentence.id },
        {
          distractors: ["early"],
          explanation: "Later indica quando.",
          key: "later",
          otherSentenceOrders: ["Later I'll call you."],
          otherTranslationOrders: [],
          sentence: target.sentence,
          translation: "Ligo mais tarde.",
          translationDistractors: ["cedo"],
        },
      ],
      version: 1,
    };

    const input = {
      changes: [{ id: lesson.id, model: "Lesson", setScreens }],
      reason: "Add the missing reading.",
    };

    await signInProposer();
    const stale = await proposeFix(input);

    await db
      .update(tables.sentences)
      .set({ audioUrl: "https://audio.test/corrected.mp3" })
      .where(eq(tables.sentences.id, target.id));

    const approver = await signInApprover();

    await expect(approve({ fixId: stale.id, key: approver.key })).resolves.toMatchObject({
      fix: { status: "stale" },
    });

    await signInProposer();
    const reviewed = await proposeFix(input);
    const { key } = await signInApprover();

    await expect(approve({ fixId: reviewed.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    const row = foundRow(
      await db.query.lessonSentences.findFirst({
        where: { lessonId: lesson.id, sentenceId: target.id },
      }),
    );

    expect(row).toMatchObject({
      ordersOwedAt: null,
      otherSentenceOrders: ["Later I'll call you."],
      otherTranslationOrders: [],
    });
  });

  it("requires a checked picture, names every missing clip, and links the reviewed asset", async () => {
    const { lesson, reading } = await publishedLesson();
    const asset = await mediaAssetFixture({ checkOwedAt: new Date() });

    const screen = {
      content: { ...intro, image: { alt: "Two apples", prompt: "Two apples on a plate" } },
      kind: "explanation",
      mediaAssetId: asset.id,
    };

    const change = {
      id: lesson.id,
      model: "Lesson",
      setScreens: { screens: [{ id: reading.id }, screen], version: 1 },
    };

    await signInProposer();

    const invalid = await proposeContentFix({
      changes: [
        {
          ...change,
          setScreens: {
            ...change.setScreens,
            words: [{ distractors: [], key: "new", translation: "maçã", word: "apple" }],
          },
        },
      ],
      reason: "Missing fruit.",
    });

    expect(invalid).toMatchObject({
      message: expect.stringContaining("screens[1].mediaAssetId"),
      status: "invalid",
    });

    expect(invalid).toMatchObject({ message: expect.stringContaining("words[0].word") });

    await db
      .update(tables.mediaAssets)
      .set({ checkOwedAt: null })
      .where(eq(tables.mediaAssets.id, asset.id));

    const fix = await proposeFix({ changes: [change], reason: "Show the count." });

    const { key } = await signInApprover();

    await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    await expect(
      db.$count(
        tables.steps,
        matching.steps({ lessonId: lesson.id, mediaAssetId: asset.id, version: 2 }),
      ),
    ).resolves.toBe(1);
  });

  it("checks a new screen picture before approval and reuses it when restoring the screen", async () => {
    const { lesson, reading } = await publishedLesson();
    const picture = { alt: "Two apples", prompt: "Two apples on a plate" };

    const input = {
      changes: [
        {
          id: lesson.id,
          model: "Lesson",
          setScreens: {
            screens: [{ id: reading.id }, { content: intro, kind: "explanation", picture }],
            version: 1,
          },
        },
      ],
      reason: "Show two apples.",
    };

    await signInProposer();

    await expect(proposeContentFix(input, { check: true })).resolves.toMatchObject({
      fixes: [{ media: [{ kind: "picture", request: picture.prompt }] }],
      status: "checked",
    });

    const fix = await proposeFix(input);
    const [need] = await listPendingFixMedia(fix.id);

    if (need?.kind !== "picture") {
      throw new Error("Expected a pending picture");
    }

    const image = await drawTestImage();
    storeBlobUploads();
    const plan = mockImageScene(testScene({ focalObject: picture.prompt }));
    mockDrawnImages([image]);
    const check = mockImageChecks([true]);
    serveStoredFile({ data: image, mediaType: "image/webp" });

    try {
      const scene = await planFixPicture({ findings: [], need });
      const drawn = await drawFixPicture({ findings: [], fixId: fix.id, need, scene });

      await expect(checkFixPicture({ drawn, need, scene })).resolves.toMatchObject({
        usable: true,
      });

      const result = await storeFixPicture({ drawn, fixId: fix.id, need, scene });
      await recordFixMedia({ fixId: fix.id, key: need.key, result });

      const { key } = await signInApprover();

      await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
        fix: { status: "applied" },
      });

      const linked = () =>
        db.query.steps.findFirst({
          where: { lessonId: lesson.id, mediaAssetId: result.mediaAssetId, ...CURRENT_STEPS },
        });

      await expect(linked()).resolves.toMatchObject({ content: { image: picture } });

      const inverse = await revertInAdmin({
        fixId: fix.id,
        reason: "Restore the original screens",
      });

      if (inverse.status !== "proposed") {
        throw new Error(JSON.stringify(inverse));
      }

      expect(inverse.fix.media).toStrictEqual([]);

      await expect(approve({ fixId: inverse.fix.id, key })).resolves.toMatchObject({
        fix: { status: "applied" },
      });

      await expect(linked()).resolves.toBeUndefined();

      const restore = await revertInAdmin({
        fixId: inverse.fix.id,
        reason: "Restore the illustration",
      });

      if (restore.status !== "proposed") {
        throw new Error(JSON.stringify(restore));
      }

      expect(restore.fix.media).toStrictEqual([]);

      await expect(approve({ fixId: restore.fix.id, key })).resolves.toMatchObject({
        fix: { status: "applied" },
      });

      await expect(linked()).resolves.toMatchObject({ content: { image: picture } });

      expect(plan).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ textAllowed: true }));

      expect(check).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("records a new alphabet card and sentence in the lesson's target language", async () => {
    const { lesson, sentence, steps } = await skilledLanguageLesson();

    const content = {
      audioText: "A",
      audioUrl: null,
      forms: [{ label: "uppercase", symbol: "A" }],
      pronunciation: "ay",
      readingAid: "Like the start of acorn.",
      symbol: "A",
    };

    await signInProposer();

    const fix = await proposeFix({
      changes: [
        {
          id: lesson.id,
          model: "Lesson",
          setScreens: {
            screens: [
              ...steps.map(({ id }) => ({ id })),
              { content, kind: "alphabet" },
              { kind: "reading", sentence: "acorn" },
            ],
            sentences: [
              { id: sentence.id },
              {
                distractors: [],
                explanation: "Acorn means bolota.",
                key: "acorn",
                otherSentenceOrders: [],
                otherTranslationOrders: [],
                romanization: " Našao sam žir ",
                sentence: "Нашао сам жир.",
                translation: "Achei uma bolota.",
                translationDistractors: [],
              },
            ],
            version: 1,
          },
        },
      ],
      reason: "Add the alphabet card and the example sentence.",
    });

    const pending = await listPendingFixMedia(fix.id);

    expect(pending).toMatchObject([{ model: "Sentence" }, { model: "AlphabetCard" }]);

    mockClipVoice();

    await Promise.all(
      pending
        .filter((need) => need.kind === "clip")
        .map((need) => recordFixClip({ fixId: fix.id, need })),
    );

    const { key } = await signInApprover();

    await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    await expect(
      db.query.steps.findFirst({ where: { kind: "alphabet", lessonId: lesson.id, version: 2 } }),
    ).resolves.toMatchObject({
      content: { audioText: "A", audioUrl: expect.stringContaining("blob.test") },
    });

    await expect(
      db.query.lessonSentences.findFirst({
        where: { lessonId: lesson.id, sentence: { sentence: "Нашао сам жир." } },
        with: { sentence: true },
      }),
    ).resolves.toMatchObject({
      ordersOwedAt: null,
      sentence: { audioUrl: expect.stringContaining("blob.test"), romanization: "Našao sam žir" },
    });
  });

  it("applies fixes that declare the same new sentence, the later ones linking the row the first created", async () => {
    const first = await skilledLanguageLesson();
    const second = await skilledLanguageLesson({ sentenceText: "Where is it?", wordText: "where" });
    const organizationId = first.sentence.organizationId;

    await Promise.all([
      db
        .update(tables.sentences)
        .set({ organizationId })
        .where(eq(tables.sentences.id, second.sentence.id)),
      db.update(tables.words).set({ organizationId }).where(eq(tables.words.id, second.word.id)),
    ]);

    const declare = ({ lesson, sentence, steps }: typeof first) => ({
      changes: [
        {
          id: lesson.id,
          model: "Lesson",
          setScreens: {
            screens: [...steps.map(({ id }) => ({ id })), { kind: "reading", sentence: "thanks" }],
            sentences: [
              { id: sentence.id },
              {
                distractors: [],
                explanation: "Thanks agradece.",
                key: "thanks",
                otherSentenceOrders: [],
                otherTranslationOrders: [],
                sentence: "Thanks a lot.",
                translation: "Muito obrigado.",
                translationDistractors: [],
              },
            ],
            version: 1,
          },
        },
      ],
      reason: "Add a closing line.",
    });

    await signInProposer();
    const fixes = [await proposeFix(declare(first)), await proposeFix(declare(second))];

    mockClipVoice();

    await Promise.all(
      fixes.map(async (fix) => {
        const [need] = await listPendingFixMedia(fix.id);

        if (need?.kind !== "clip") {
          throw new Error("Expected a pending clip");
        }

        await recordFixClip({ fixId: fix.id, need });
      }),
    );

    const { key } = await signInApprover();

    for (const fix of fixes) {
      // oxlint-disable-next-line no-await-in-loop -- the first approval creates the shared row
      await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
        fix: { status: "applied" },
      });
    }

    const rows = await db.query.lessonSentences.findMany({
      where: { sentence: { sentence: "Thanks a lot." } },
      with: { sentence: true },
    });

    expect(rows).toHaveLength(2);
    expect(new Set(rows.map(({ sentenceId }) => sentenceId)).size).toBe(1);
    expect(rows[0]?.sentence.audioUrl).toContain("blob.test");

    const undo = await revertInAdmin({ fixId: fixes[1]?.id ?? "", reason: "Remove the line" });

    if (undo.status !== "proposed") {
      throw new Error(JSON.stringify(undo));
    }

    await expect(approve({ fixId: undo.fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    await expect(
      db.$count(
        tables.lessonSentences,
        matching.lessonSentences({ sentence: { sentence: "Thanks a lot." } }),
      ),
    ).resolves.toBe(1);
  });

  it("counts vocabulary declarations and new media but leaves reused recordings free", async () => {
    const { lesson, steps, word } = await languageLessonFixture();

    const shared = foundRow(
      await db
        .insert(tables.words)
        .values({
          audioUrl: "https://audio.test/apple.mp3",
          organizationId: word.organizationId,
          targetLanguage: word.targetLanguage,
          word: "apple",
        })
        .returning(),
    );

    await signInProposer();

    const input = {
      changes: [
        {
          id: lesson.id,
          model: "Lesson",
          setScreens: {
            ideas: Array.from({ length: 7 }, (_, index) => ({
              label: `Fruit ${String(index + 1)}`,
              text: `Practice fruit word number ${String(index + 1)}.`,
            })),
            screens: [
              ...steps.map(({ id }) => ({ id })),
              { kind: "vocabulary", word: "new" },
              {
                content: intro,
                kind: "explanation",
                picture: { alt: "An apple", prompt: "An apple on a plate" },
              },
            ],
            version: 1,
            words: [
              { id: word.id },
              { distractors: [], key: "new", translation: "maçã", word: shared.word },
            ],
          },
        },
      ],
      reason: "Add a vocabulary word and a picture.",
    };

    const reused = await proposeContentFix(input, { check: true });

    expect(reused).toMatchObject({ fixes: [{ media: { length: 8 } }], status: "checked" });

    await db.update(tables.words).set({ audioUrl: null }).where(eq(tables.words.id, shared.id));

    await expect(proposeContentFix(input, { check: true })).resolves.toMatchObject({
      message: expect.stringContaining("10 review units"),
      status: "invalid",
    });
  });

  it("refuses a declared word or sentence whose romanization repeats its Latin text", async () => {
    const { lesson, sentence, steps, word } = await languageLessonFixture();
    const key = crypto.randomUUID();
    await signInProposer();

    const result = await proposeContentFix(
      {
        changes: [
          {
            id: lesson.id,
            model: "Lesson",
            setScreens: {
              screens: [
                ...steps.map(({ id }) => ({ id })),
                { kind: "vocabulary", word: "jam" },
                { kind: "reading", sentence: "jam" },
              ],
              sentences: [
                { id: sentence.id },
                {
                  distractors: [],
                  explanation: "Da li pita.",
                  key: "jam",
                  otherSentenceOrders: [],
                  otherTranslationOrders: [],
                  romanization: `Da li imate džem? ${key}`,
                  sentence: `Da li imate džem? ${key}`,
                  translation: "Tem geleia?",
                  translationDistractors: [],
                },
              ],
              version: 1,
              words: [
                { id: word.id },
                {
                  distractors: [],
                  key: "jam",
                  romanization: `džem${key}`,
                  translation: "geleia",
                  word: `džem${key}`,
                },
              ],
            },
          },
        ],
        reason: "Add jam.",
      },
      { check: true },
    );

    expect(result).toMatchObject({ status: "invalid" });

    const message = "message" in result ? result.message : "";

    expect(message).toContain("words[1].romanization");
    expect(message).toContain("sentences[1].romanization");
  });

  it("refuses a hand-written spoken answer or blank hint whose romanization repeats Latin text", async () => {
    const { lesson, steps } = await languageLessonFixture();
    await signInProposer();

    const result = await proposeContentFix(
      {
        changes: [
          {
            id: lesson.id,
            model: "Lesson",
            setScreens: {
              screens: [
                ...steps.map(({ id }) => ({ id })),
                {
                  content: {
                    language: "sr",
                    prompt: "Say good afternoon.",
                    romanization: "Dobar dan",
                    targetText: "Dobar dan",
                  },
                  kind: "spokenAnswer",
                },
                {
                  content: {
                    answers: ["dan"],
                    distractors: ["noć"],
                    feedback: "Dan means day.",
                    question: "Complete the greeting.",
                    romanizations: { "Dobar dan": "Dobar dan" },
                    template: "Dobar [BLANK]",
                  },
                  kind: "fillBlank",
                },
              ],
              version: 1,
            },
          },
        ],
        reason: "Add speaking and a blank.",
      },
      { check: true },
    );

    expect(result).toMatchObject({ status: "invalid" });

    const message = "message" in result ? result.message : "";

    expect(message.match(/takes null/gu)).toHaveLength(2);
  });
});
