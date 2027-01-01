import { put } from "@vercel/blob";
import { checkClipReading } from "@zoonk/ai/tasks/audio/check-clip-reading";
import { voiceClipWithModel } from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import { transcribeSpeech } from "@zoonk/ai/tasks/language/transcribe-speech";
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
import { storedAt } from "../../../../../packages/core/src/_test-utils/blob-uploads";
import { voicedClip } from "../../../../../packages/core/src/audio/_test-utils/clip-voice";
import { STORED, serveStoredFiles } from "../_test-utils/stored-files";
import { lessonContentWorkflow } from "./lesson-content-workflow";

vi.mock("@zoonk/ai/tasks/audio/check-clip-reading", () => ({ checkClipReading: vi.fn() }));
vi.mock("@zoonk/ai/tasks/language/transcribe-speech", () => ({ transcribeSpeech: vi.fn() }));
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
    standsAlone: true,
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

const toWords = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

/** What a voice says is what's heard in its clip. `misread` answers what it says instead, for one line. */
function speak(misread: (text: string, voicing: number) => string | null = () => null) {
  const clips = new Map<string, string>();
  const voicings = new Map<string, number>();

  vi.mocked(voiceClipWithModel).mockImplementation(async ({ text }) => {
    const voicing = (voicings.get(text) ?? 0) + 1;
    voicings.set(text, voicing);
    const { clip, status } = voicedClip();
    const audio = new TextEncoder().encode(misread(text, voicing) ?? text);
    return { clip: { ...clip, audio }, status } as never;
  });

  vi.mocked(put).mockImplementation(async (pathname, body) => {
    const url = `${STORED}${crypto.randomUUID()}-${pathname}`;
    clips.set(url, toWords(body as Uint8Array));
    return storedAt({ pathname, url });
  });

  // A stored file is served as its own address.
  vi.mocked(transcribeSpeech).mockImplementation(async ({ audio }) =>
    taskResult({ text: clips.get(toWords(audio)) ?? "" }),
  );

  return { clips, voicings };
}

async function readSteps(lessonId: string) {
  const loaded = await getLoadedPlayableLesson(lessonId);
  return loaded?.result.status === "ready" ? loaded.result.lesson.steps : [];
}

const nothingWrong = taskResult({ problems: [], tried: [], verdicts: [] }) as never;

describe("a lesson for children who don't read yet", () => {
  beforeEach(() => {
    serveStoredFiles();

    vi.mocked(checkClipReading)
      .mockReset()
      .mockResolvedValue(taskResult({ heard: "", reading: "otherWords" }));

    vi.mocked(reviewHeardLesson).mockReset().mockResolvedValue(nothingWrong);
  });

  it("opens with a voice for every line, and nothing asks a child to read", async () => {
    const lessonId = await lessonToHear();
    speak();

    await expect(lessonContentWorkflow({ lessonId })).resolves.toMatchObject({ status: "ready" });

    const steps = await readSteps(lessonId);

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

  it("says a line again when it came out wrong, and keeps the one that's right", async () => {
    const lessonId = await lessonToHear();

    const { clips, voicings } = speak((text, voicing) =>
      text.startsWith("Which one swims") && voicing === 1 ? "Which one sings?" : null,
    );

    await expect(lessonContentWorkflow({ lessonId })).resolves.toMatchObject({ status: "ready" });

    const steps = await readSteps(lessonId);
    const asked = steps.find(({ kind }) => kind === "check");
    const url = asked && "voice" in asked ? asked.voice?.audioUrl : null;

    expect(clips.get(url ?? "")).toMatch(/^Which one swims/u);
    expect(Math.max(...voicings.values())).toBe(2);
  });

  it("keeps a line spelled another way once a closer listen hears it said right", async () => {
    const lessonId = await lessonToHear();
    const { voicings } = speak((text) => (text.startsWith("a duck") ? "uh duck" : null));
    vi.mocked(checkClipReading).mockResolvedValue(taskResult({ heard: "", reading: "right" }));

    await expect(lessonContentWorkflow({ lessonId })).resolves.toMatchObject({ status: "ready" });
    expect(Math.max(...voicings.values())).toBe(1);
  });

  it("isn't written while a line keeps coming out wrong", async () => {
    const lessonId = await lessonToHear();
    speak((text) => (text.startsWith("a chair") ? "a share" : null));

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
