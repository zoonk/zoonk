import { voiceClipWithModel } from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import {
  type HeardLesson,
  type HeardOption,
  type HeardScreen,
} from "@zoonk/ai/tasks/schools/heard-lesson-schema";
import { reviewHeardLesson } from "@zoonk/ai/tasks/schools/review-heard-lesson";
import { writeHeardLesson } from "@zoonk/ai/tasks/schools/write-heard-lesson";
import { getLoadedPlayableLesson } from "@zoonk/core/lesson-player/get-playable-library-lesson";
import { db, foundRow } from "@zoonk/db";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { taskResult } from "@zoonk/testing/task-result";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { storeBlobUploads } from "../../../../../packages/core/src/_test-utils/blob-uploads";
import { voicedClip } from "../../../../../packages/core/src/audio/_test-utils/clip-voice";
import { serveStoredFiles } from "../_test-utils/stored-files";
import { lessonContentWorkflow } from "./lesson-content-workflow";

vi.mock("@zoonk/ai/tasks/schools/review-heard-lesson", () => ({ reviewHeardLesson: vi.fn() }));
vi.mock("@zoonk/ai/tasks/schools/write-heard-lesson", () => ({ writeHeardLesson: vi.fn() }));

const picture = (thing: string) => ({ alt: thing, counted: null, prompt: `One ${thing}.` });
const about = { parts: [], skill: 1, words: null };

/** With lines no other test voices. */
function makeLesson(tag: string): HeardLesson {
  const see: HeardScreen = {
    ...about,
    kind: "see",
    picture: picture("white duck"),
    says: `This is a duck, ${tag}.`,
  };

  const option = (says: string, isRight: boolean): HeardOption => ({
    feedback: `That's ${says}, ${tag}.`,
    isRight,
    picture: picture(says),
    says: `${says} ${tag}`,
  });

  const pick: HeardScreen = {
    ...about,
    kind: "pick",
    options: [option("a duck", true), option("a chair", false)],
    picture: null,
    says: `Which one swims, ${tag}?`,
  };

  return { screens: [see, see, pick, see, pick] };
}

async function lessonToHear() {
  const tag = crypto.randomUUID().slice(0, 8);
  const [lesson, skill] = await Promise.all([
    libraryLessonFixture({
      contentStatus: "pending",
      language: "en",
      stage: "firstReaders",
      targetLanguage: null,
    }),
    skillFixture(),
  ]);

  await lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id });
  vi.mocked(writeHeardLesson).mockResolvedValue(taskResult(makeLesson(tag)) as never);
  return lesson.id;
}

const readStatus = (id: string) =>
  db.query.lessons
    .findFirst({ columns: { contentStatus: true }, where: { id } })
    .then((row) => foundRow(row).contentStatus);

const nothingWrong = taskResult({ problems: [], tried: [], verdicts: [] }) as never;

describe("a lesson for children who don't read yet", () => {
  beforeEach(() => {
    serveStoredFiles();
    storeBlobUploads();
    vi.mocked(reviewHeardLesson).mockReset().mockResolvedValue(nothingWrong);
  });

  it("opens with a voice for every line, and nothing asks a child to read", async () => {
    const lessonId = await lessonToHear();
    vi.mocked(voiceClipWithModel).mockResolvedValue(voicedClip());

    await expect(lessonContentWorkflow({ lessonId })).resolves.toMatchObject({ status: "ready" });

    const loaded = await getLoadedPlayableLesson(lessonId);
    const steps = loaded?.result.status === "ready" ? loaded.result.lesson.steps : [];

    expect(steps.map(({ kind }) => kind)).toStrictEqual([
      "explanation",
      "explanation",
      "check",
      "explanation",
      "check",
    ]);

    const urls = steps.flatMap((step) => {
      const voice = "voice" in step ? step.voice : undefined;

      return [
        voice?.audioUrl,
        ...Object.values(voice?.options ?? {}).flatMap(({ audioUrl, reasonAudioUrl }) => [
          audioUrl,
          reasonAudioUrl,
        ]),
      ];
    });

    expect(urls).toHaveLength(13);
    expect(urls.every(Boolean)).toBe(true);
  });

  it("isn't written until a voice says it", async () => {
    const lessonId = await lessonToHear();
    vi.mocked(voiceClipWithModel).mockResolvedValue({ reason: "silent", status: "rejected" });

    await expect(lessonContentWorkflow({ lessonId })).rejects.toThrow("has no voice");
    await expect(readStatus(lessonId)).resolves.toBe("failed");
  });

  it("is held back when what would stop a child is still there after its fixes", async () => {
    const lessonId = await lessonToHear();

    vi.mocked(reviewHeardLesson).mockResolvedValue(
      taskResult({
        problems: [{ fix: "", problem: "Two are right.", quote: "a duck", screen: 3, stops: true }],
        tried: [],
        verdicts: [],
      }) as never,
    );

    await expect(lessonContentWorkflow({ lessonId })).resolves.toMatchObject({
      status: "heldBack",
    });
    await expect(readStatus(lessonId)).resolves.not.toBe("completed");
  });
});
