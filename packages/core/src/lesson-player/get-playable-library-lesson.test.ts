import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import {
  activityContentFixtures,
  engineModeFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { brandSiteFixture, companyCourseFixture } from "@zoonk/testing/fixtures/brands";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import {
  languageLessonFixture,
  markedPlayableLessonFixture,
  playableLessonFixture,
} from "@zoonk/testing/fixtures/playable-lessons";
import {
  TEACHING_LESSON_STEPS,
  playableStepContent,
} from "@zoonk/testing/fixtures/playable-step-contents";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { wordFixture } from "@zoonk/testing/fixtures/words";
import { beforeEach, describe, expect, it } from "vitest";
import { mockGuestSession, mockSession } from "../_test-utils/mock-session";
import { MAX_SENTENCE_ORDERS_ATTEMPTS } from "../library/language/sentence-orders-constants";
import { getPublicLibraryLesson } from "../library/lessons/get-public-library-lesson";
import { readSavedStepMarks } from "../library/marks/step-marks";
import { PPTX_CONTENT_TYPE } from "../library/sources/source-limits";
import { parseStepContent } from "../library/steps/contract/step-contract";
import { setupPlayableLesson, stepOfKind } from "./_test-utils/playable-lesson-setup";
import { checkLessonStep } from "./check-lesson-step";
import { completeLibraryLesson } from "./complete-library-lesson";
import { getPlayableLibraryLesson } from "./get-playable-library-lesson";
import { startLibraryLesson } from "./start-library-lesson";

const FIVE_OPTION_CHECK = {
  ...playableStepContent.check,
  options: [
    ...playableStepContent.check.options,
    {
      id: "speed",
      isCorrect: false,
      reason: "It shows chances, not speed.",
      text: "How fast it moves",
    },
    { id: "charge", isCorrect: false, reason: "It shows chances, not charge.", text: "Its charge" },
  ],
};

const STORED_CHECK_ORDER = FIVE_OPTION_CHECK.options.map((option) => option.id);

async function shownCheckOrder(lessonId: string) {
  const result = await getPlayableLibraryLesson({ lessonId });
  const steps = result?.status === "ready" ? result.lesson.steps : [];
  const check = steps.find((step) => step.kind === "check");
  return check?.kind === "check" ? check.content.options.map((option) => option.id) : [];
}

/** Plays the lesson through, tapping the check's right option by its id, and finishes it. */
async function sitThrough({ checkId, lessonId }: { checkId: string; lessonId: string }) {
  const started = await startLibraryLesson({ input: { timeZone: "UTC" }, lessonId });
  const runId = started.status === "started" ? started.run.runId : "";

  const checked = await checkLessonStep({
    input: {
      answer: { kind: "check", optionId: "likely" },
      durationMs: 5000,
      runId,
      timeZone: "UTC",
    },
    stepId: checkId,
  });

  const completed = await completeLibraryLesson({ input: { runId, timeZone: "UTC" }, lessonId });
  return { checked, completed };
}

function exploring(template: "formulaModel" | "processOrder", fields: unknown) {
  return {
    content: { ...playableStepContent.explanation, explore: { fields, template } },
    kind: "explanation" as const,
  };
}

describe(getPlayableLibraryLesson, () => {
  beforeEach(() => {
    mockSession(randomUUID());
  });

  it("serves legacy chart numbers without their unconfirmed source", async () => {
    const visual = {
      axisStart: null,
      categories: ["Norte", "Sul"],
      categoryLabel: "Region",
      chart: "bar",
      kind: "chart",
      series: [{ name: "Literacy rate", values: [90, 95] }],
      source: "IBGE, Censo Demográfico 2022",
      title: "Literacy by region",
      unit: "%",
      valueLabel: "Literacy rate",
    };

    const { lesson } = await setupPlayableLesson({
      steps: [{ content: { ...playableStepContent.explanation, visual }, kind: "explanation" }],
    });

    const result = await getPlayableLibraryLesson({ lessonId: lesson.id });

    expect(result).toMatchObject({
      lesson: { steps: [{ content: { visual: { ...visual, source: null, sourceUrl: null } } }] },
      status: "ready",
    });
  });

  it("keeps the same reading tiles across lesson reads when more than four distractors are stored", async () => {
    const { lesson, sentence } = await languageLessonFixture();
    const distractors = ["are", "many", "cost", "pay", "house", "flat"];

    await db
      .update(tables.lessonSentences)
      .set({ distractors })
      .where(matching.lessonSentences({ lessonId: lesson.id, sentenceId: sentence.id }));

    async function readTiles() {
      const result = await getPlayableLibraryLesson({ lessonId: lesson.id });

      const reading =
        result?.status === "ready" && result.lesson.steps.find((step) => step.kind === "reading");

      if (!reading || !("exercise" in reading)) {
        throw new Error("Expected a reading step");
      }

      return reading.exercise.wordBankOptions.map((option) => option.word);
    }

    const first = await readTiles();

    expect(first.filter((word) => distractors.includes(word)).toSorted()).toStrictEqual([
      "are",
      "cost",
      "many",
      "pay",
    ]);

    await expect(readTiles()).resolves.toStrictEqual(first);
  });

  it.each([
    {
      choices: ["About 100", "About a million", "About a billion", "About 10,000"],
      order: [0, 3, 1, 2],
    },
    { choices: ["Very few", "Many", "None", "Some"], order: [0, 1, 2, 3] },
  ])("keeps the public guess order for $choices in the player", async ({ choices, order }) => {
    const content = {
      options: choices.map((text, index) => ({ id: String(index), isCorrect: index === 1, text })),
      question: "How many meters are in 1,000 kilometers?",
      reveal: "A kilometer is 1,000 meters.",
      variant: "guess",
    };

    const { lesson } = await setupPlayableLesson({
      guest: true,
      steps: [{ content, kind: "hook" }, "summary"],
    });

    const lessonId = lesson.id;
    const page = await getPublicLibraryLesson({ lessonId });
    const player = await getPlayableLibraryLesson({ lessonId });
    const step = player?.status === "ready" ? player.lesson.steps[0] : null;

    const ordered = order.flatMap((index) => content.options[index] ?? []);

    expect(page?.firstScreen).toMatchObject({
      kind: "choice",
      options: ordered.map(({ id, text }) => ({ id, text })),
    });

    expect(step).toMatchObject({ content: { options: ordered } });
  });

  it("keeps the public check's prices and their option ids in place through a replay", async () => {
    const prices = ["$20.12", "$20.10", "$20.11"];

    const options = playableStepContent.check.options.map((option, index) => ({
      ...option,
      text: prices[index],
    }));

    const { lesson, steps } = await setupPlayableLesson({
      steps: [{ content: { ...playableStepContent.check, options }, kind: "check" }, "summary"],
    });

    const lessonId = lesson.id;
    const page = await getPublicLibraryLesson({ lessonId });
    const screen = page?.firstScreen;
    const shown = screen?.kind === "choice" ? screen.options : [];

    expect(shown.map((option) => option.text)).toStrictEqual(["$20.10", "$20.11", "$20.12"]);

    const ids = shown.map((option) => option.id);

    await expect(shownCheckOrder(lessonId)).resolves.toStrictEqual(ids);

    const { checked } = await sitThrough({ checkId: stepOfKind(steps, "check").id, lessonId });

    expect(checked).toMatchObject({ result: { isCorrect: true } });
    await expect(shownCheckOrder(lessonId)).resolves.toStrictEqual(ids);
  });

  it("lays a check's options out in one order for a sitting, a new one once the lesson is finished, and grades the option tapped", async () => {
    const { lesson, steps } = await setupPlayableLesson({
      steps: ["explanation", { content: FIVE_OPTION_CHECK, kind: "check" }, "summary"],
    });

    const checkId = stepOfKind(steps, "check").id;
    const first = await shownCheckOrder(lesson.id);

    expect(first).not.toStrictEqual(STORED_CHECK_ORDER);
    expect(first.toSorted()).toStrictEqual(STORED_CHECK_ORDER.toSorted());
    await expect(shownCheckOrder(lesson.id)).resolves.toStrictEqual(first);

    const sittings = [];

    for (const _ of [1, 2]) {
      // oxlint-disable-next-line no-await-in-loop -- One sitting finishes before the next starts.
      const { checked, completed } = await sitThrough({ checkId, lessonId: lesson.id });

      expect(checked).toMatchObject({ result: { isCorrect: true }, status: "checked" });
      expect(completed).toMatchObject({ completion: { correctCount: 1 }, status: "completed" });

      // oxlint-disable-next-line no-await-in-loop -- Read once this sitting has finished.
      sittings.push(await shownCheckOrder(lesson.id));
    }

    for (const order of sittings) {
      expect(order).not.toStrictEqual(STORED_CHECK_ORDER);
      expect(order.toSorted()).toStrictEqual(STORED_CHECK_ORDER.toSorted());
    }

    expect(sittings.some((order) => order.join(",") !== first.join(","))).toBe(true);
  });

  it("lays out an activity's choice check for the sitting", async () => {
    const { notationPlayer } = activityContentFixtures;
    const { options } = FIVE_OPTION_CHECK;
    const content = { ...notationPlayer, check: { ...notationPlayer.check, options } };

    const { lesson } = await setupPlayableLesson({
      steps: [{ content, kind: "activity" }, "summary"],
    });

    const readOrder = async () => {
      const result = await getPlayableLibraryLesson({ lessonId: lesson.id });
      const step = result?.status === "ready" ? result.lesson.steps[0] : null;
      const check = step?.kind === "activity" ? step.content.check : null;
      return check?.kind === "choice" ? check.options.map((option) => option.id) : [];
    };

    const shown = await readOrder();

    expect(shown.toSorted()).toStrictEqual(STORED_CHECK_ORDER.toSorted());
    expect(shown).not.toStrictEqual(STORED_CHECK_ORDER);
    await expect(readOrder()).resolves.toStrictEqual(shown);
  });

  it("serves every screen in order with its parsed content and image", async () => {
    const image = await mediaAssetFixture({ height: 1024, width: 1536 });

    const { lesson } = await playableLessonFixture({
      steps: [
        "hook",
        {
          content: {
            ...playableStepContent.explanation,
            image: { alt: "A fuzzy blue cloud around a red nucleus", prompt: "Electron cloud" },
          },
          kind: "explanation",
          mediaAssetId: image.id,
        },
        "check",
        "typedAnswer",
        "summary",
        "multipleChoice",
      ],
    });

    const result = await getPlayableLibraryLesson({ lessonId: lesson.id });

    expect(result?.status).toBe("ready");

    const playable = result?.status === "ready" ? result.lesson : null;

    expect(playable?.steps.map((step) => step.kind)).toStrictEqual([
      "hook",
      "explanation",
      "check",
      "typedAnswer",
      "summary",
      "multipleChoice",
    ]);

    expect(playable?.steps[1]).toMatchObject({
      content: { title: "A cloud, not a little ball" },
      image: {
        alt: "A fuzzy blue cloud around a red nucleus",
        height: 1024,
        id: image.id,
        url: image.url,
        width: 1536,
      },
    });

    expect(playable?.steps[5]).toMatchObject({ exercise: { kind: "multipleChoice" } });
    expect(JSON.stringify(result)).not.toContain("test/fixture-model");
  });

  it("sends a written lesson's screens only with a session, a guest's included", async () => {
    const { lesson } = await playableLessonFixture({ steps: TEACHING_LESSON_STEPS });

    mockSession(null);
    const visitor = await getPlayableLibraryLesson({ lessonId: lesson.id });

    expect(visitor).toStrictEqual({
      lesson: {
        description: lesson.description,
        id: lesson.id,
        language: lesson.language,
        title: lesson.title,
      },
      status: "sessionRequired",
    });

    expect(JSON.stringify(visitor)).not.toContain('"steps"');

    mockGuestSession(randomUUID());
    const guest = await getPlayableLibraryLesson({ lessonId: lesson.id });

    expect(guest?.status === "ready" ? guest.lesson.steps.length : 0).toBe(
      TEACHING_LESSON_STEPS.length,
    );
  });

  it("serves the lesson map, saved labels and shape included, and none for a lesson that ends on its own summary", async () => {
    const steps = TEACHING_LESSON_STEPS.filter((kind) => kind !== "summary");

    const nested = {
      ideas: [
        { label: "Organism", text: "An organism is one living thing." },
        { label: "Population", text: "A population is one species in one place." },
      ],
      shape: "nested",
    };

    const [saved, labeled, endsOnSummary, unwritten] = await Promise.all([
      playableLessonFixture({
        lesson: {
          summary: {
            ideas: [{ text: "Electrons live in clouds." }, { text: "Clouds are fuzzy." }],
          },
        },
        steps,
      }),
      playableLessonFixture({ lesson: { summary: nested }, steps }),
      playableLessonFixture({ lesson: { summary: { ideas: [{ text: "A recap." }] } } }),
      playableLessonFixture({ steps }),
    ]);

    const maps = await Promise.all(
      [saved, labeled, endsOnSummary, unwritten].map(async (fixture) => {
        const result = await getPlayableLibraryLesson({ lessonId: fixture.lesson.id });
        return result?.status === "ready" ? result.lesson.summary : "not ready";
      }),
    );

    const untagged = { about: null, icon: null };

    expect(maps).toStrictEqual([
      {
        ideas: [
          { ...untagged, text: "Electrons live in clouds." },
          { ...untagged, text: "Clouds are fuzzy." },
        ],
        shape: "hub",
      },
      { ...nested, ideas: nested.ideas.map((idea) => ({ ...idea, ...untagged })) },
      null,
      null,
    ]);
  });

  it("sends a question or a guess without its idea, which would name its answer, though tagging stored one", async () => {
    const { lesson } = await markedPlayableLessonFixture();
    const result = await getPlayableLibraryLesson({ lessonId: lesson.id });
    const steps = result?.status === "ready" ? result.lesson.steps : [];
    const questions = steps.filter((step) => step.kind === "hook" || step.kind === "check");

    const stored = await db.query.steps.findMany({
      columns: { marks: true },
      orderBy: { position: "asc" },
      where: { kind: { in: ["hook", "check"] }, lessonId: lesson.id },
    });

    expect(stored.map((step) => readSavedStepMarks(step.marks)?.ideaIndex)).toStrictEqual([0, 1]);

    expect(
      questions.map((step) => ("marks" in step ? step.marks?.ideaIndex : "none")),
    ).toStrictEqual([null, null]);
  });

  it("offers a worked solution for a setup but keeps a private board closed after the last hint", async () => {
    const { categorize, play } = activityContentFixtures;

    const { lesson } = await playableLessonFixture({
      steps: [categorize, play, engineModeFixtures.formulaModel.repotting].map((content) => ({
        content,
        kind: "activity" as const,
      })),
    });

    const result = await getPlayableLibraryLesson({ lessonId: lesson.id });
    const steps = result?.status === "ready" ? result.lesson.steps : [];

    expect(steps.map((step) => step.kind === "activity" && step.offersSolution)).toStrictEqual([
      false,
      false,
      true,
    ]);
  });

  it("sends each numeric activity's answer as it's written, so every app writes it alike", async () => {
    const { lesson } = await playableLessonFixture({
      steps: [
        { content: engineModeFixtures.formulaModel.calculator, kind: "activity" },
        { content: activityContentFixtures.categorize, kind: "activity" },
      ],
    });

    const result = await getPlayableLibraryLesson({ lessonId: lesson.id });
    const steps = result?.status === "ready" ? result.lesson.steps : [];

    expect(
      steps.map((step) => (step.kind === "activity" ? step.roundedAnswer : undefined)),
    ).toStrictEqual([{ places: 0, value: 252 }, null]);
  });

  it("sends an explanation's explore with its solved end state only when its template checks the end state", async () => {
    const { formulaModel, processOrder } = activityContentFixtures;

    const { lesson } = await playableLessonFixture({
      steps: [
        exploring("processOrder", processOrder.fields),
        exploring("formulaModel", formulaModel.fields),
        "explanation",
      ],
    });

    const result = await getPlayableLibraryLesson({ lessonId: lesson.id });
    const steps = result?.status === "ready" ? result.lesson.steps : [];

    expect(
      steps.map((step) => (step.kind === "explanation" ? step.exploreExpected : undefined)),
    ).toStrictEqual([
      {
        answer: { ids: ["absorb", "split", "store", "calvin", "starch"], kind: "order" },
        kind: "interaction",
      },
      undefined,
      undefined,
    ]);
  });

  it("serves language screens with the pair's translation, note, sound tip and word banks", async () => {
    const { lesson, sentence, word } = await languageLessonFixture();

    await db
      .update(tables.lessonSentences)
      .set({
        otherSentenceOrders: ["The rent is how much?"],
        otherTranslationOrders: ["O aluguel é quanto?"],
      })
      .where(matching.lessonSentences({ lessonId: lesson.id, sentenceId: sentence.id }));

    const result = await getPlayableLibraryLesson({ lessonId: lesson.id });
    const steps = result?.status === "ready" ? result.lesson.steps : [];

    expect(steps.map((step) => step.kind)).toStrictEqual([
      "vocabulary",
      "translation",
      "reading",
      "listening",
      "spokenAnswer",
    ]);

    expect(steps[0]).toMatchObject({
      exercise: {
        word: { id: word.id, pronunciation: "rént", translation: "aluguel", word: "rent" },
      },
      wordHints: {
        note: "Não confunda com renda, que é income.",
        pronunciationTip: "O r do começo é suave, não como em rato.",
      },
    });

    const translation = steps[1];

    expect(
      translation && "exercise" in translation
        ? translation.exercise.translationOptions.map((option) => option.word).toSorted()
        : [],
    ).toStrictEqual(["bill", "deposit", "rent"]);

    expect(steps[2]).toMatchObject({
      exercise: {
        sentence: {
          otherSentenceOrders: [["The", "rent", "is", "how", "much?"]],
          otherTranslationOrders: [["O", "aluguel", "é", "quanto?"]],
          sentence: "How much is the rent?",
          translation: "Quanto é o aluguel?",
        },
      },
      wordHints: null,
    });

    const said = steps[4];

    expect(said).toMatchObject({
      kind: "spokenAnswer",
      listening: {
        kind: "listening",
        sentence: {
          otherSentenceOrders: [["The", "rent", "is", "how", "much?"]],
          otherTranslationOrders: [["O", "aluguel", "é", "quanto?"]],
          sentence: "How much is the rent?",
          translation: "Quanto é o aluguel?",
        },
      },
    });
  });

  it.each([
    { hidden: true, inView: false, level: "beginner" },
    { hidden: false, inView: true, level: "beginner" },
    { hidden: true, inView: undefined, level: "intermediate" },
    { hidden: false, inView: undefined, level: "beginner" },
  ] as const)(
    "keeps the line in view as its lesson decided, or when it's long for the level: %o",
    async ({ hidden, inView, level }) => {
      const { lesson, steps } = await languageLessonFixture();
      const spoken = foundRow(steps.find((step) => step.kind === "spokenAnswer"));

      await Promise.all([
        db.update(tables.lessons).set({ level }).where(eq(tables.lessons.id, lesson.id)),
        db
          .update(tables.steps)
          .set({ content: { ...parseStepContent("spokenAnswer", spoken.content), inView } })
          .where(eq(tables.steps.id, spoken.id)),
      ]);

      const result = await getPlayableLibraryLesson({ lessonId: lesson.id });
      const said = result?.status === "ready" ? result.lesson.steps.at(-1) : undefined;

      expect(said?.kind).toBe("spokenAnswer");

      const tiles =
        said?.kind === "spokenAnswer" ? said.fromMemory?.tiles.map((tile) => tile.word) : null;

      expect(tiles?.filter((word) => word === "How" || word === "rent?").toSorted()).toStrictEqual(
        hidden ? ["How", "rent?"] : undefined,
      );
    },
  );

  it("shows a line the lesson never showed before asking the learner to say it", async () => {
    const { lesson } = await languageLessonFixture();

    await db
      .delete(tables.steps)
      .where(matching.steps({ kind: { ne: "spokenAnswer" }, lessonId: lesson.id }));

    const result = await getPlayableLibraryLesson({ lessonId: lesson.id });
    const [step] = result?.status === "ready" ? result.lesson.steps : [];

    expect(step?.kind).toBe("spokenAnswer");
    expect(step).not.toHaveProperty("fromMemory");
  });

  it.each([
    { attempts: 0, expected: false, ordersOwedAt: null },
    { attempts: MAX_SENTENCE_ORDERS_ATTEMPTS - 1, expected: true, ordersOwedAt: new Date() },
    { attempts: MAX_SENTENCE_ORDERS_ATTEMPTS, expected: false, ordersOwedAt: new Date() },
  ])(
    "serves pending orders only while attempts remain (%s)",
    async ({ attempts, expected, ordersOwedAt }) => {
      const { lesson, sentence } = await languageLessonFixture();

      await db
        .update(tables.lessonSentences)
        .set({ ordersOwedAt })
        .where(matching.lessonSentences({ lessonId: lesson.id, sentenceId: sentence.id }));

      await db
        .update(tables.lessons)
        .set({ sentenceOrdersAttempts: attempts })
        .where(eq(tables.lessons.id, lesson.id));

      const result = await getPlayableLibraryLesson({ lessonId: lesson.id });
      const steps = result?.status === "ready" ? result.lesson.steps : [];

      expect(steps.find((step) => step.kind === "reading")).toMatchObject({
        exercise: { sentence: { ordersPending: expected } },
      });

      expect(steps.find((step) => step.kind === "listening")).toMatchObject({
        exercise: { sentence: { ordersPending: expected } },
      });

      expect(steps.find((step) => step.kind === "spokenAnswer")).toMatchObject({
        listening: { sentence: { ordersPending: expected } },
      });
    },
  );

  it("plays a sentence word that only another lesson saved and voiced", async () => {
    const word = randomUUID();

    const { lesson, sentence } = await languageLessonFixture({
      sentenceText: `How much is ${word}?`,
    });

    const voiced = await wordFixture({
      audioUrl: `https://audio.zoonk.test/${word}.mp3`,
      organizationId: sentence.organizationId,
      targetLanguage: "en",
      word: word.toUpperCase(),
    });

    const result = await getPlayableLibraryLesson({ lessonId: lesson.id });
    const steps = result?.status === "ready" ? result.lesson.steps : [];
    const reading = steps.find((step) => step.kind === "reading");
    const tiles = reading && "exercise" in reading ? reading.exercise.wordBankOptions : [];

    expect(tiles.find((tile) => tile.word === `${word}?`)?.audioUrl).toBe(voiced.audioUrl);
  });

  it("leaves out screens that show their own answer, such as an English word for English readers defined by itself", async () => {
    const [ownLanguage, silent] = await Promise.all([
      languageLessonFixture({
        language: "en",
        sentenceAudioUrl: "https://audio.zoonk.test/en-rent.mp3",
        sentenceTranslation: "How much is the rent?",
        wordTranslation: "rent",
      }),
      languageLessonFixture({
        language: "en",
        sentenceTranslation: "How much is the rent?",
        wordTranslation: "money you pay each month to live somewhere",
      }),
    ]);

    await db
      .update(tables.steps)
      .set({
        content: {
          cue: "Ask about the monthly price.",
          partner: "Landlord",
          thread: [{ speaker: "them", text: "What would you like to know?" }],
        },
        kind: "reply",
      })
      .where(matching.steps({ kind: "reading", lessonId: silent.lesson.id }));

    const [heard, unheard] = await Promise.all([
      getPlayableLibraryLesson({ lessonId: ownLanguage.lesson.id }),
      getPlayableLibraryLesson({ lessonId: silent.lesson.id }),
    ]);

    expect(heard?.status === "ready" && heard.lesson.steps.map((step) => step.kind)).toStrictEqual([
      "listening",
      "spokenAnswer",
    ]);

    expect(
      unheard?.status === "ready" && unheard.lesson.steps.map((step) => step.kind),
    ).toStrictEqual(["vocabulary", "translation", "reply", "spokenAnswer"]);

    const reply =
      unheard?.status === "ready" && unheard.lesson.steps.find((step) => step.kind === "reply");

    expect(reply).toMatchObject({
      exercise: {
        sentence: { readsItself: true },
        wordBankOptions: expect.arrayContaining([
          expect.objectContaining({ word: "rent?" }),
          expect.objectContaining({ word: "many" }),
        ]),
      },
    });

    expect(unheard?.status === "ready" && unheard.lesson.steps.at(-1)).toMatchObject({
      kind: "spokenAnswer",
      listening: null,
    });
  });

  it("drops screens it can't serve instead of failing the lesson", async () => {
    const { lesson } = await playableLessonFixture({
      steps: [
        "explanation",
        { content: { text: "" }, kind: "explanation" },
        { content: {}, kind: "check" },
        "check",
      ],
    });

    await db
      .insert(tables.steps)
      .values({
        content: {},
        kind: "vocabulary",
        lessonId: lesson.id,
        model: "test",
        position: 10,
        promptVersion: "test",
        runId: randomUUID(),
      });

    const result = await getPlayableLibraryLesson({ lessonId: lesson.id });

    expect(
      result?.status === "ready" && result.lesson.steps.map((step) => step.kind),
    ).toStrictEqual(["explanation", "check"]);
  });

  it("cites a public document with the date it was checked, the learner's material by its slide, and says what isn't in it", async () => {
    const owner = await userFixture();
    const checkedAt = new Date("2026-09-12T10:00:00.000Z");
    const url = "https://www.planalto.gov.br/ccivil_03/leis/l8112cons.htm";

    const [{ lesson, steps }, law, slides] = await Promise.all([
      playableLessonFixture({
        lesson: { ownerId: owner.id, visibility: "private" },
        steps: ["explanation", "check", "explanation"],
      }),
      sourceFixture({ fetchedAt: checkedAt, publisher: "Planalto", title: "Law 8,112", url }),
      sourceFixture({
        kind: "upload",
        mimeType: PPTX_CONTENT_TYPE,
        ownerId: owner.id,
        title: "Class 2",
        url: null,
        visibility: "private",
      }),
    ]);

    await Promise.all([
      db
        .update(tables.steps)
        .set({ sourceId: law.id })
        .where(eq(tables.steps.id, foundRow(steps[0]).id)),
      db
        .update(tables.steps)
        .set({ sourceId: slides.id, sourcePage: 4 })
        .where(eq(tables.steps.id, foundRow(steps[1]).id)),
    ]);

    mockSession(owner.id);
    const result = await getPlayableLibraryLesson({ lessonId: lesson.id });

    expect(
      result?.status === "ready" &&
        result.lesson.steps.map((step) => ("citation" in step ? step.citation : null)),
    ).toStrictEqual([
      { checkedAt, kind: "source", publisher: "Planalto", title: "Law 8,112", url },
      { kind: "material", page: 4, title: "Class 2", unit: "slide" },
      { kind: "notInMaterial" },
    ]);
  });

  it("leaves uncited screens alone in a lesson that doesn't come from the learner's material", async () => {
    const [user, { lesson }] = await Promise.all([
      userFixture(),
      playableLessonFixture({ steps: ["explanation", "check"] }),
    ]);

    mockSession(user.id);
    const result = await getPlayableLibraryLesson({ lessonId: lesson.id });

    expect(
      result?.status === "ready" &&
        result.lesson.steps.map((step) => ("citation" in step ? step.citation : null)),
    ).toStrictEqual([null, null]);
  });

  it("returns the outline of a lesson whose content isn't written yet, to visitors too", async () => {
    const lesson = await libraryLessonFixture({ title: "Why colors exist" });

    mockSession(null);

    await expect(getPlayableLibraryLesson({ lessonId: lesson.id })).resolves.toStrictEqual({
      lesson: {
        description: lesson.description,
        id: lesson.id,
        language: "en",
        title: "Why colors exist",
      },
      status: "notGenerated",
    });
  });

  it("shows a private lesson only to its owner", async () => {
    const [owner, other] = await Promise.all([userFixture(), userFixture()]);

    const { lesson } = await playableLessonFixture({
      lesson: { ownerId: owner.id, visibility: "private" },
      steps: TEACHING_LESSON_STEPS,
    });

    mockSession(other.id);

    await expect(getPlayableLibraryLesson({ lessonId: lesson.id })).resolves.toBeNull();

    mockSession(owner.id);
    const result = await getPlayableLibraryLesson({ lessonId: lesson.id });

    expect(result?.status).toBe("ready");
  });

  it("shows a company's lesson only to its team until its academy is live", async () => {
    const [{ answer, organization, owner }, stranger] = await Promise.all([
      brandSiteFixture({ site: { state: "draft" } }),
      userFixture(),
    ]);

    const lessonId = answer.lessons[0]?.lesson.id ?? "";

    await db
      .update(tables.courses)
      .set({ isPublished: false })
      .where(eq(tables.courses.id, answer.course.id));

    // One we wrote about its product, which people study whatever the company does with its page.
    const ours = await companyCourseFixture({ lessons: 1, organizationId: organization.id });
    const ourLessonId = ours.lessons[0]?.lesson.id ?? "";

    mockSession(stranger.id);

    await expect(getPlayableLibraryLesson({ lessonId })).resolves.toBeNull();

    await expect(getPlayableLibraryLesson({ lessonId: ourLessonId })).resolves.toMatchObject({
      status: "ready",
    });

    mockSession(owner.id);

    await expect(getPlayableLibraryLesson({ lessonId })).resolves.toMatchObject({
      status: "ready",
    });

    await db
      .update(tables.brandSites)
      .set({ state: "ready" })
      .where(eq(tables.brandSites.organizationId, organization.id));

    mockSession(stranger.id);

    await expect(getPlayableLibraryLesson({ lessonId })).resolves.toMatchObject({
      status: "ready",
    });
  });

  it("returns null for ids that aren't lessons", async () => {
    await expect(getPlayableLibraryLesson({ lessonId: "not-a-uuid" })).resolves.toBeNull();
    await expect(getPlayableLibraryLesson({ lessonId: randomUUID() })).resolves.toBeNull();
  });
});
