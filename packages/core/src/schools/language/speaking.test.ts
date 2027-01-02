import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { transcribeSpeech } from "@zoonk/ai/tasks/language/transcribe-speech";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { recordAiExits } from "../_test-utils/record-ai-exits";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { setSettings } from "../_test-utils/set-settings";
import { ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { sayAiChoice } from "../ai/family-no";
import { toLessonContent } from "../work/given-lesson";
import { loadToPlay } from "../work/load-to-play";
import { answerGivenLesson, finishLesson, startLesson } from "../work/play-lesson";
import { seeGivenLesson } from "../work/see-lesson";
import { toJson } from "../work/to-json";
import { dismissSpokenLine, sendSpokenLine } from "./say-line";

vi.mock("@zoonk/ai/tasks/language/transcribe-speech", { spy: true });

const VOICE = new URL("../../library/language/_test-utils/a-second.webm", import.meta.url);

let world: SchoolWorld;
let lessonId: string;
let stepId: string;

const hears = (text: string) =>
  vi
    .mocked(transcribeSpeech)
    .mockResolvedValueOnce({ data: { text } } as Awaited<ReturnType<typeof transcribeSpeech>>);

const asStudent = <T>(run: () => Promise<T>) => world.as("student", run);

const familySays = (mayUse: boolean) =>
  ready(
    world.as("mother", () => changeSchool(sayAiChoice, { mayUse, personId: world.home.personId })),
  );

/** A line of a language lesson their teacher gave, begun. */
async function begin() {
  const { classId, classSubjectId } = world.home;
  const loaded = await loadToPlay({ lessonId, version: 1 });
  const content = loaded && toJson(toLessonContent(loaded.lesson));

  const assignment = await world.within((client) =>
    client
      .insert(tables.assignments)
      .values({
        classId,
        classSubjectId,
        content: content ?? {},
        givenById: world.staffId("mathTeacher"),
        kind: "lesson",
        lessonId,
        lessonVersion: 1,
      })
      .returning()
      .then(foundRow),
  );

  const given = { assignmentId: assignment.id, lessonId, version: 1 };
  const { run } = await ready(asStudent(() => changeSchool(startLesson, given)));
  const see = async () => (await ready(asStudent(() => askSchool(seeGivenLesson, given)))).given;

  return {
    finish: () =>
      asStudent(() => changeSchool(finishLesson, { lessonId, version: 1, workId: run.runId })),
    see,
    workId: run.runId,
  };
}

const say = async (workId: string, attemptId = randomUUID()) => {
  const bytes = new Uint8Array(await readFile(VOICE));

  return asStudent(() =>
    sendSpokenLine.run(
      { attemptId, durationMs: 1200, stepId, workId },
      { files: [{ bytes, name: "line", type: "audio/webm" }] },
    ),
  );
};

describe("a line said aloud in a lesson at school", () => {
  const exits = recordAiExits();

  beforeAll(async () => {
    world = await makeSchoolWorld();

    const { lesson, steps } = await playableLessonFixture({
      lesson: { stage: "youngTeens", targetLanguage: "en" },
      steps: ["spokenAnswer", "summary"],
    });

    lessonId = lesson.id;
    stepId = foundRow(steps).id;
  });

  beforeEach(async () => {
    vi.mocked(transcribeSpeech).mockReset();

    await db
      .update(tables.schools)
      .set({ place: "US-TX" })
      .where(eq(tables.schools.id, world.home.schoolId));

    await setSettings(world.home.schoolId, { ai: {}, aiTools: {} });
    await familySays(true);
  });

  it("is heard and checked before the school turns anything on", async () => {
    const { see, workId } = await begin();

    await expect(see()).resolves.toMatchObject({ isAiOn: false, isHeard: true });

    hears("the electron is a cloud");

    await expect(say(workId)).resolves.toMatchObject({
      data: { isCorrect: true, transcript: "the electron is a cloud" },
      status: "ready",
    });
  });

  it("stays in the lesson when the family said no, and nothing they say goes anywhere", async () => {
    await familySays(false);

    const { finish, see, workId } = await begin();
    const shown = await see();

    expect(shown).toMatchObject({ isHeard: false });
    expect(shown?.lesson.steps.map(({ kind }) => kind)).toContain("spokenAnswer");

    // What an app that hasn't read the no yet sends.
    await expect(say(workId)).resolves.toStrictEqual({ reason: "unheard", status: "refused" });
    expect(transcribeSpeech).not.toHaveBeenCalled();
    expect(exits).toStrictEqual([]);

    const said = { answer: { kind: "said" as const }, attemptId: randomUUID(), durationMs: 4000 };

    await ready(asStudent(() => changeSchool(answerGivenLesson, { ...said, stepId, workId })));

    // Whoever left halfway comes back to what's next, with this one done and neither right nor wrong.
    await expect(see()).resolves.toMatchObject({
      run: { answers: [{ answer: { kind: "said" }, result: { checked: false }, stepId }] },
    });

    await expect(finish()).resolves.toMatchObject({
      data: { finished: { right: 0, waiting: 0, wrong: 0 } },
    });
  });

  it("is done and counts for nothing once they say it was heard wrong, whenever they come back", async () => {
    const { see, workId } = await begin();
    const attemptId = randomUUID();
    hears("the elephant is loud");

    await expect(say(workId, attemptId)).resolves.toMatchObject({ data: { isCorrect: false } });

    await ready(asStudent(() => changeSchool(dismissSpokenLine, { attemptId, workId })));

    await expect(see()).resolves.toMatchObject({
      run: { answers: [{ result: { checked: false, disputed: true }, stepId }] },
    });
  });

  it("counts neither way when nobody answered, and isn't asked again", async () => {
    const { workId } = await begin();
    vi.mocked(transcribeSpeech).mockRejectedValueOnce(new Error("down"));

    await expect(say(workId)).resolves.toStrictEqual({ reason: "unheard", status: "refused" });
  });

  it("isn't heard once the school turns it off", async () => {
    await setSettings(world.home.schoolId, { aiTools: { readAloud: false } });
    const { see } = await begin();

    await expect(see()).resolves.toMatchObject({ isHeard: false });
  });

  it("is heard at any time where the country only keeps AI that writes beside a teacher", async () => {
    await db
      .update(tables.schools)
      .set({ place: "BR" })
      .where(eq(tables.schools.id, world.home.schoolId));

    const { see } = await begin();

    await expect(see()).resolves.toMatchObject({ isAiOn: false, isHeard: true });
  });
});
