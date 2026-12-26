import { randomUUID } from "node:crypto";
import { matchLessonIcons } from "@zoonk/ai/tasks/icons/icon-match";
import { tagLesson } from "@zoonk/ai/tasks/lesson-marks/lesson-marks";
import { db, eq, foundRow, sql, tables } from "@zoonk/db";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import {
  languageLessonFixture,
  lessonIconFixture,
  playableLessonFixture,
} from "@zoonk/testing/fixtures/playable-lessons";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { taskResult } from "@zoonk/testing/task-result";
import { describe, expect, it, vi } from "vitest";
import { publishStagedLessonVersion } from "../lessons/_utils/save-lesson-content";
import { readSavedLessonMap } from "../lessons/lesson-map";
import { linkLessonIcons, pickLessonIcons } from "./lesson-icons";
import { readLessonMarking, tagLessonMarks } from "./tag-lesson-marks";

const ideas = [
  { label: "A cloud", text: "The electron spreads around the nucleus as a cloud." },
  { label: "Reading it", text: "The darker the cloud, the likelier the electron is there." },
];

function uniqueName(base: string) {
  return `${base} ${randomUUID().replaceAll(/[\d-]/gu, "").slice(0, 8)}`;
}

function need(name: string, searchWords: string[] = []) {
  return { name, searchWords };
}

function taggedAs({ cloud, nucleus }: { cloud: string; nucleus: string }) {
  vi.mocked(tagLesson).mockImplementation(async ({ screens }) => ({
    ...taskResult({
      ideas: [
        { about: "What the electron does", icon: need(cloud) },
        { about: "How to read the cloud", icon: need(nucleus) },
      ],
      screens: screens.map((screen) => ({
        example: null,
        icon: screen.kind === "explanation" ? need(cloud) : null,
        ideaIndex: screen.kind === "workedExample" ? 1 : 0,
        underline: screen.kind === "explanation" ? "a map of where it might be" : null,
      })),
    }),
    output: {} as never,
  }));
}

async function readMarks(lessonId: string) {
  const [steps, lesson] = await Promise.all([
    db.query.steps.findMany({
      columns: { kind: true, marks: true },
      orderBy: { position: "asc" },
      where: { lessonId },
    }),
    db.query.lessons
      .findFirst({ columns: { summary: true }, where: { id: lessonId } })
      .then(foundRow),
  ]);

  return { ideas: readSavedLessonMap(lesson.summary)?.ideas ?? [], steps };
}

describe(tagLessonMarks, () => {
  it("tags the teaching screens and the map once, and asks for each icon once however many marks use it", async () => {
    const [cloud, nucleus] = [uniqueName("electron cloud"), uniqueName("atom")];
    taggedAs({ cloud, nucleus });

    const { lesson } = await playableLessonFixture({
      lesson: { summary: { ideas, shape: "hub" } },
      steps: ["hook", "explanation", "workedExample", "check", "spokenAnswer"],
    });

    const tagged = await tagLessonMarks({ lessonId: lesson.id });

    expect(tagged?.contentScope).toBe("shared");
    expect(tagged?.requests.map((request) => request.need.name)).toStrictEqual([cloud, nucleus]);

    expect(
      vi.mocked(tagLesson).mock.calls[0]?.[0].screens.map((screen) => screen.kind),
    ).toStrictEqual(["guess", "explanation", "workedExample", "question"]);

    const { ideas: saved, steps } = await readMarks(lesson.id);

    expect(steps.map((step) => step.marks)).toStrictEqual([
      {
        example: null,
        iconId: null,
        iconNeed: null,
        iconPending: false,
        ideaIndex: 0,
        underline: null,
      },
      {
        example: null,
        iconId: null,
        iconNeed: need(cloud),
        iconPending: true,
        ideaIndex: 0,
        underline: "a map of where it might be",
      },
      {
        example: null,
        iconId: null,
        iconNeed: null,
        iconPending: false,
        ideaIndex: 1,
        underline: null,
      },
      {
        example: null,
        iconId: null,
        iconNeed: null,
        iconPending: false,
        ideaIndex: 0,
        underline: null,
      },
      null,
    ]);

    expect(saved.map(({ about, iconPending }) => ({ about, iconPending }))).toStrictEqual([
      { about: "What the electron does", iconPending: true },
      { about: "How to read the cloud", iconPending: true },
    ]);

    await expect(tagLessonMarks({ lessonId: lesson.id })).resolves.toStrictEqual(tagged);
    expect(tagLesson).toHaveBeenCalledOnce();
  });

  it("tags a fixed version staged to replace the one learners get, its map included, and links its icons there", async () => {
    const [cloud, nucleus] = [uniqueName("electron cloud"), uniqueName("atom")];
    taggedAs({ cloud, nucleus });
    const map = { ideas, shape: "hub" };

    const [{ lesson }, drawn] = await Promise.all([
      playableLessonFixture({
        lesson: { stagedSummary: map, summary: map },
        steps: ["explanation"],
      }),
      lessonIconFixture({ name: cloud }),
    ]);

    await libraryStepFixture({
      content: playableStepContent.explanation,
      lessonId: lesson.id,
      position: 0,
      staged: true,
      version: 2,
    });

    await tagLessonMarks({ lessonId: lesson.id });

    await expect(readLessonMarking(lesson.id)).resolves.toStrictEqual({
      drawingIcons: false,
      tagged: true,
    });

    await linkLessonIcons({
      lessonId: lesson.id,
      picked: [
        { iconId: drawn.id, name: cloud },
        { iconId: null, name: nucleus },
      ],
    });

    const [steps, stored] = await Promise.all([
      db.query.steps.findMany({ orderBy: { version: "asc" }, where: { lessonId: lesson.id } }),
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
    ]);

    expect(steps.map((step) => step.marks)).toMatchObject([
      null,
      { iconId: drawn.id, iconPending: false },
    ]);

    expect(stored.summary).toStrictEqual(map);

    expect(
      readSavedLessonMap(stored.stagedSummary)?.ideas.map(({ about, iconId }) => ({
        about,
        iconId,
      })),
    ).toStrictEqual([
      { about: "What the electron does", iconId: drawn.id },
      { about: "How to read the cloud", iconId: null },
    ]);
  });

  it("saves a staged map's marks where publishing moved it when the picture wait ran out first", async () => {
    const [cloud, nucleus] = [uniqueName("electron cloud"), uniqueName("atom")];
    taggedAs({ cloud, nucleus });
    const map = { ideas, shape: "hub" };
    const tagged = vi.mocked(tagLesson).getMockImplementation();

    const { lesson } = await playableLessonFixture({
      lesson: { stagedSummary: map, summary: map },
      steps: ["explanation"],
    });

    await libraryStepFixture({
      content: playableStepContent.explanation,
      lessonId: lesson.id,
      position: 0,
      staged: true,
      version: 2,
    });

    vi.mocked(tagLesson).mockImplementation(async (input) => {
      await publishStagedLessonVersion({ lessonId: lesson.id, version: 2 });
      return tagged?.(input) ?? Promise.reject(new Error("No tagging mock"));
    });

    await tagLessonMarks({ lessonId: lesson.id });

    await expect(readMarks(lesson.id)).resolves.toMatchObject({
      ideas: [{ about: "What the electron does" }, { about: "How to read the cloud" }],
    });
  });

  it("leaves a language lesson alone and never writes over a map rewritten meanwhile", async () => {
    const { lesson: language } = await languageLessonFixture();

    await expect(tagLessonMarks({ lessonId: language.id })).resolves.toBeNull();

    const { lesson } = await playableLessonFixture({
      lesson: { summary: { ideas, shape: "hub" } },
      steps: ["explanation"],
    });

    const rewritten = { ideas: [{ text: "A new idea, written while tagging ran." }], shape: "hub" };

    vi.mocked(tagLesson).mockImplementation(async () => {
      await db
        .update(tables.lessons)
        .set({ summary: rewritten })
        .where(eq(tables.lessons.id, lesson.id));

      return {
        ...taskResult({ ideas: [{ about: "Stale", icon: null }], screens: [] }),
        output: {} as never,
      };
    });

    await tagLessonMarks({ lessonId: lesson.id });

    expect(tagLesson).toHaveBeenCalledOnce();
    await expect(readMarks(lesson.id)).resolves.toMatchObject({ ideas: rewritten.ideas });
  });
});

describe(pickLessonIcons, () => {
  it("reuses a drawn icon of the same name or the one the reuse check picks, and leaves the rest to draw", async () => {
    const [sameName, similar] = await Promise.all([
      lessonIconFixture({ name: uniqueName("hourglass") }),
      lessonIconFixture({ name: uniqueName("balance scale"), tags: ["justice", "scales"] }),
    ]);

    const fresh = need(uniqueName("rubber stamp"));
    const synonym = need(uniqueName("scales of justice"), ["justice"]);

    const serves = new Map([
      [sameName.name, sameName.id],
      [synonym.name, similar.id],
    ]);

    vi.mocked(matchLessonIcons).mockImplementation(async ({ needs }) =>
      taskResult(needs.map((item) => serves.get(item.need.name) ?? null)),
    );

    const picked = await pickLessonIcons({
      requests: [
        { forIdea: false, need: need(sameName.name), usedFor: "a screen" },
        { forIdea: false, need: fresh, usedFor: "a screen" },
        { forIdea: false, need: synonym, usedFor: "a screen about the courts" },
      ],
    });

    expect(picked).toStrictEqual([
      { iconId: sameName.id, name: sameName.name, need: need(sameName.name) },
      { iconId: null, name: fresh.name, need: fresh },
      { iconId: similar.id, name: synonym.name, need: synonym },
    ]);
  });

  it("draws a word's other meaning under its exact name, and never uses an icon the reuse check turned down", async () => {
    const [compass, ticket, seal] = await Promise.all([
      lessonIconFixture({ name: uniqueName("compass"), tags: ["navigation"] }),
      lessonIconFixture({ name: uniqueName("ticket"), tags: ["admission"] }),
      lessonIconFixture({ name: uniqueName("seal"), tags: ["animal"] }),
    ]);

    const waxSeal = await lessonIconFixture({ name: `wax ${seal.name}`, tags: ["broken"] });

    vi.mocked(matchLessonIcons).mockImplementation(async ({ needs }) =>
      taskResult(needs.map(() => null)),
    );

    const words = [`drawing ${compass.name}`, "geometry"];

    await expect(
      pickLessonIcons({
        requests: [
          { forIdea: true, need: need(compass.name, words), usedFor: "drawing a circle" },
          { forIdea: true, need: need(ticket.name, ["citation"]), usedFor: "a traffic fine" },
          { forIdea: true, need: need(seal.name, [waxSeal.name]), usedFor: "closing a letter" },
        ],
      }),
    ).resolves.toStrictEqual([
      { iconId: null, name: compass.name, need: need(`drawing ${compass.name}`, words) },
    ]);
  });

  it("links a name another lesson is still drawing and skips one that failed, without paying for either", async () => {
    const [drawing, failed] = await Promise.all([
      lessonIconFixture({ name: uniqueName("map"), smallUrl: null, status: "running", url: null }),
      lessonIconFixture({
        name: uniqueName("compass"),
        smallUrl: null,
        status: "failed",
        url: null,
      }),
    ]);

    await expect(
      pickLessonIcons({
        requests: [
          { forIdea: false, need: need(drawing.name), usedFor: "a screen" },
          { forIdea: false, need: need(failed.name), usedFor: "a screen" },
        ],
      }),
    ).resolves.toStrictEqual([
      { iconId: drawing.id, name: drawing.name, need: need(drawing.name) },
    ]);

    expect(matchLessonIcons).not.toHaveBeenCalled();
  });
});

describe(linkLessonIcons, () => {
  it("links each icon, drawn or still drawing, to every screen and idea that asked for it and stops waiting for the others", async () => {
    const [cloud, nucleus] = [uniqueName("electron cloud"), uniqueName("atom")];
    taggedAs({ cloud, nucleus });

    const { lesson } = await playableLessonFixture({
      lesson: { summary: { ideas, shape: "hub" } },
      steps: ["explanation", "explanation"],
    });

    await tagLessonMarks({ lessonId: lesson.id });

    // What the release before this one saved beside each name.
    await db
      .update(tables.steps)
      .set({
        marks: sql`jsonb_set(${tables.steps.marks}, '{iconNeed,description}', '"A soft cloud"')`,
      })
      .where(eq(tables.steps.lessonId, lesson.id));

    const drawing = await lessonIconFixture({
      name: cloud,
      smallUrl: null,
      status: "running",
      url: null,
    });

    await linkLessonIcons({
      lessonId: lesson.id,
      picked: [
        { iconId: drawing.id, name: cloud },
        { iconId: null, name: nucleus },
      ],
    });

    const { ideas: saved, steps } = await readMarks(lesson.id);

    expect(steps.map((step) => step.marks)).toMatchObject([
      { iconId: drawing.id, iconPending: false },
      { iconId: drawing.id, iconPending: false },
    ]);

    expect(saved.map(({ iconId, iconPending }) => ({ iconId, iconPending }))).toStrictEqual([
      { iconId: drawing.id, iconPending: false },
      { iconId: null, iconPending: false },
    ]);
  });
});

describe(readLessonMarking, () => {
  it("waits for tagging and for an icon still being drawn, but not for one stuck past the picture wait", async () => {
    const marks = {
      example: null,
      iconId: null,
      iconPending: false,
      ideaIndex: null,
      underline: null,
    };

    const unfinished = { smallUrl: null, status: "running", url: null } as const;

    const [drawing, stuck] = await Promise.all([
      lessonIconFixture(unfinished),
      lessonIconFixture({ ...unfinished, createdAt: new Date(Date.now() - 10 * 60_000) }),
    ]);

    const lessons = await Promise.all([
      playableLessonFixture({ steps: ["explanation"] }),
      playableLessonFixture({
        steps: [{ kind: "explanation", marks: { ...marks, iconId: drawing.id } }],
      }),
      playableLessonFixture({
        lesson: { summary: { ideas: [{ iconId: stuck.id, text: "Electrons live in clouds." }] } },
        steps: [{ kind: "explanation", marks }],
      }),
    ]);

    await expect(
      Promise.all(lessons.map(({ lesson }) => readLessonMarking(lesson.id))),
    ).resolves.toStrictEqual([
      { drawingIcons: false, tagged: false },
      { drawingIcons: true, tagged: true },
      { drawingIcons: false, tagged: true },
    ]);
  });
});
